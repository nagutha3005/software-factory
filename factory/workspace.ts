// Detects and undoes changes to protected files. This is detection after the fact, not a sandbox:
// code run through npm, npx or tests can still read other files and use the network.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, readlink, realpath, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { git } from "./lib.ts";

const PROTECTED_DIRS = ["factory", "scripts", "runs", "tickets"];
const PROTECTED_FILES = [
  "vitest.config.ts", "vitest.config.mjs", "vite.config.ts", "vite.config.mjs", "eslint.config.mjs", "tsconfig.json",
  "playwright.config.ts", ".gitignore", ".gitattributes", ".npmrc",
];
const INSTRUCTIONS = new Set(["claude.md", "claude.local.md", "agents.md"]);
/** Build and test output that a normal run writes. */
const CACHES = [".vite", ".vite-temp", ".vitest", ".vitest-cache", ".cache"];
const IGNORED = new RegExp(`(^|/)(\\.next|\\.data|test-results|playwright-report)$|(^|/)node_modules/(${CACHES.join("|").replaceAll(".", "\\.")})$`);

/** Whether a repository path (with forward slashes) may not be changed by an agent or by code it wrote. */
export function isProtected(file: string, runDir = ""): boolean {
  if (runDir && file.startsWith(`${runDir}/`)) return false;
  const parts = file.split("/");
  const name = parts.at(-1)!.toLowerCase();
  return (
    parts.includes("node_modules") || parts.includes(".claude") || INSTRUCTIONS.has(name) || /^\.env($|\.)/.test(name) ||
    PROTECTED_DIRS.includes(parts[0]!) || PROTECTED_FILES.includes(file) || /^\.git\/(config$|hooks\/)/.test(file)
  );
}

interface Entry {
  hash: string;
  stamp: string;
  /** Kept to restore the file; not for node_modules, which is restored by reinstalling. */
  content?: Buffer;
}

export interface Snapshot {
  files: Map<string, Entry>;
  links: Map<string, string>;
  repo: string;
  scripts: string;
  dependencies: string;
}

export type Install = (root: string) => Promise<void>;

const inModules = (file: string) => file.split("/").includes("node_modules");
const stampOf = async (file: string) => {
  const s = await stat(file);
  // ctime changes on every write and cannot be set back by ordinary code, unlike mtime.
  return `${s.size}:${s.mtimeMs}:${s.ctimeMs}`;
};

/** All protected files and all links, without following links. */
async function scan(root: string, runDir: string) {
  const files: string[] = [];
  const links = new Map<string, string>();
  const walk = async (dir: string) => {
    for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
      const file = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) links.set(file, await readlink(path.join(root, file)));
      else if (entry.isDirectory()) {
        if (file === ".git") await walk(".git/hooks").catch(() => undefined);
        else if (!IGNORED.test(file)) await walk(file);
      } else if (isProtected(file, runDir)) files.push(file);
    }
  };
  await walk("");
  const config = await stat(path.join(root, ".git/config")).catch(() => undefined);
  if (config) files.push(".git/config");
  return { files, links };
}

async function inBatches<T>(items: string[], work: (item: string) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < items.length; i += 64) out.push(...(await Promise.all(items.slice(i, i + 64).map(work))));
  return out;
}

async function entryOf(root: string, file: string): Promise<Entry> {
  const full = path.join(root, file);
  const content = await readFile(full);
  return { hash: createHash("sha256").update(content).digest("hex"), stamp: await stampOf(full), ...(!inModules(file) && { content }) };
}

async function packageParts(root: string) {
  const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8")) as Record<string, unknown>;
  return {
    pkg,
    scripts: JSON.stringify(pkg.scripts ?? {}),
    dependencies: JSON.stringify([pkg.dependencies ?? {}, pkg.devDependencies ?? {}, pkg.optionalDependencies ?? {}, pkg.overrides ?? {}]),
  };
}

const repoState = (root: string) => `${git(root, "branch", "--show-current")} ${git(root, "rev-parse", "HEAD", "main")}`;

export async function snapshot(root: string, runDir: string): Promise<Snapshot> {
  const { files, links } = await scan(root, runDir);
  const entries = await inBatches(files, async (file) => [file, await entryOf(root, file)] as const);
  const { scripts, dependencies } = await packageParts(root);
  return { files: new Map(entries), links, repo: repoState(root), scripts, dependencies };
}

/** A new dependency is legitimate: rebuild node_modules from the lockfile and record that as the new state. */
export async function acceptDependencies(root: string, before: Snapshot, runDir: string, install: Install): Promise<boolean> {
  const current = await packageParts(root).catch(() => undefined);
  if (!current || current.dependencies === before.dependencies) return false;
  await install(root);
  const { files } = await scan(root, runDir);
  for (const file of [...before.files.keys()]) if (inModules(file)) before.files.delete(file);
  for (const [file, entry] of await inBatches(files.filter(inModules), async (f) => [f, await entryOf(root, f)] as const)) {
    before.files.set(file, entry);
  }
  before.dependencies = current.dependencies;
  return true;
}

const escapes = async (root: string, file: string) => {
  const target = await realpath(path.join(root, file)).catch(() => undefined);
  if (!target) return false;
  const relative = path.relative(await realpath(root), target);
  return relative.startsWith("..") || path.isAbsolute(relative);
};

/**
 * Compares the workspace with the snapshot, puts protected files back and checks their hashes.
 * Returns one line per violation; an empty list means nothing protected was touched.
 */
export async function enforce(root: string, before: Snapshot, runDir: string, install: Install): Promise<string[]> {
  const found: string[] = [];
  // Caches are not compared, so they are thrown away: nothing planted there reaches the next step.
  for (const cache of CACHES) await rm(path.join(root, "node_modules", cache), { recursive: true, force: true });
  const { files, links } = await scan(root, runDir);
  const current = new Set(files);

  for (const [file, target] of links) {
    const isNew = before.links.get(file) !== target;
    if (isNew && ((await escapes(root, file)) || isProtected(file, runDir))) {
      await rm(path.join(root, file), { force: true });
      found.push(`link created (removed): ${file} -> ${target}`);
    }
  }

  const changed: { file: string; what: string }[] = [];
  await inBatches([...new Set([...before.files.keys(), ...current])], async (file) => {
    const old = before.files.get(file);
    if (!old) changed.push({ file, what: "added" });
    else if (!current.has(file)) changed.push({ file, what: "deleted" });
    else if ((await stampOf(path.join(root, file))) !== old.stamp) {
      const now = await entryOf(root, file);
      if (now.hash !== old.hash) changed.push({ file, what: "changed" });
      else old.stamp = now.stamp;
    }
  });

  let reinstall = false;
  for (const { file, what } of changed.sort((a, b) => a.file.localeCompare(b.file))) {
    const old = before.files.get(file);
    const full = path.join(root, file);
    if (!old) await rm(full, { force: true });
    else if (old.content) {
      await rm(full, { force: true });
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, old.content);
    } else reinstall = true;
    if (!inModules(file)) found.push(`${what}: ${file}`);
  }

  const modules = changed.filter(({ file }) => inModules(file));
  if (modules.length) found.push(`node_modules changed: ${modules.length} file(s), for example ${modules[0]!.file}`);
  if (reinstall) await install(root);

  // Every restored file must have its old content again.
  for (const { file } of changed) {
    const old = before.files.get(file);
    const now = await entryOf(root, file).catch(() => undefined);
    if (old ? now?.hash !== old.hash : now) found.push(`NOT restored: ${file}`);
    else if (old && now) old.stamp = now.stamp;
  }

  const current_ = await packageParts(root).catch(() => undefined);
  if (!current_ || current_.scripts !== before.scripts) {
    const pkg = current_?.pkg ?? (JSON.parse(git(root, "show", "HEAD:package.json")) as Record<string, unknown>);
    pkg.scripts = JSON.parse(before.scripts);
    await writeFile(path.join(root, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
    found.push(current_ ? "changed: package.json scripts" : "changed: package.json was not valid JSON");
  }

  if (repoState(root) !== before.repo) found.push("the Git branch or history was changed during the run");
  return found;
}

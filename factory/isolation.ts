// One ticket per run: what may be there before a run, and committing only what belongs to it.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { git } from "./lib.ts";

export interface Entry {
  /** Two-letter code of `git status --porcelain`. */
  code: string;
  file: string;
}

export function status(root: string): Entry[] {
  return git(root, "status", "--porcelain", "-z", "--no-renames", "--untracked-files=all")
    .split("\0")
    .filter(Boolean)
    .map((entry) => ({ code: entry.slice(0, 2), file: entry.slice(3) }));
}

export const hashFile = (file: string) => (existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : "missing");

/** The ticket as a repository path. Only files that really live in tickets/ are accepted. */
export function ticketPathOf(root: string, ticket: string): string {
  const file = path.resolve(root, ticket);
  if (!existsSync(file)) throw new Error(`Ticket not found: ${ticket}`);
  const inside = path.relative(realpathSync.native(path.join(root, "tickets")), realpathSync.native(file));
  if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) throw new Error(`The ticket must be a file in tickets/: ${ticket}`);
  return path.relative(realpathSync.native(root), realpathSync.native(file)).split(path.sep).join("/");
}

/**
 * Refuses to start unless the only local changes are waiting tickets (and edits to the chosen one).
 * Returns the other waiting tickets with their hashes; the run must leave them exactly as they are.
 */
export function preflight(root: string, ticketPath: string): Map<string, string> {
  const entries = status(root);
  const list = (found: Entry[]) => found.map((entry) => `${entry.code} ${entry.file}`).join("\n");

  const staged = entries.filter((entry) => entry.code[0] !== " " && entry.code[0] !== "?");
  if (staged.length) throw new Error(`There are staged changes. Commit or unstage them first:\n${list(staged)}`);

  const waiting = (entry: Entry) => entry.code === "??" && entry.file.startsWith("tickets/");
  const other = entries.filter((entry) => entry.file !== ticketPath && !waiting(entry));
  if (other.length) throw new Error(`Commit or stash these changes first:\n${list(other)}`);

  return new Map(
    entries.filter((entry) => entry.file !== ticketPath && waiting(entry)).map((entry) => [entry.file, hashFile(path.join(root, entry.file))]),
  );
}

const batches = (files: string[]) => Array.from({ length: Math.ceil(files.length / 50) }, (_, i) => files.slice(i * 50, i * 50 + 50));
const names = (output: string) => output.split("\0").filter(Boolean).sort();

/** Stages exactly the listed files and checks that nothing else is staged. */
export function stageOnly(root: string, files: string[]): void {
  // Literal pathspecs: folder names such as app/[locale] are not patterns.
  // A deletion that is already staged is in neither the folder nor the index, and Git rejects its name.
  const indexed = new Set(names(git(root, "ls-files", "-z")));
  const toAdd = files.filter((file) => indexed.has(file) || existsSync(path.join(root, file)));
  for (const batch of batches(toAdd)) git(root, "--literal-pathspecs", "add", "-A", "--", ...batch);
  const staged = names(git(root, "diff", "--cached", "--name-only", "--no-renames", "-z"));
  const unexpected = staged.filter((file) => !files.includes(file));
  if (unexpected.length) throw new Error(`Refusing to commit unexpected staged files: ${unexpected.join(", ")}`);
}

/** Commits the listed files only, then checks the commit holds nothing else. */
export function commitOnly(root: string, files: string[], message: string): void {
  stageOnly(root, files);
  git(root, "commit", "-q", "-m", message);
  const committed = names(git(root, "diff-tree", "--no-commit-id", "--name-only", "--no-renames", "-r", "-z", "HEAD"));
  const unexpected = committed.filter((file) => !files.includes(file));
  if (unexpected.length) throw new Error(`The commit holds unexpected files: ${unexpected.join(", ")}`);
}

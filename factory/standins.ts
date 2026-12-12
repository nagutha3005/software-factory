// Works out which local stand-ins a ticket's changes rely on, from the files themselves.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const DESCRIPTIONS: Record<string, string> = {
  pim: "Product data (PIM): invented products in JSON files.",
  crm: "CRM: leads are saved to a local file. Nothing reaches a real CRM and nobody is notified.",
  erp: "ERP: prices and stock are invented figures in local files.",
  auth: "Login: invented test users checked locally. No real identity provider.",
  docs: "Documents: invented placeholder files.",
};
const MOCK_FOLDERS: Record<string, string> = { pim: "pim", crm: "crm", erp: "erp", auth: "auth", documents: "docs" };

function resolveImport(root: string, from: string, specifier: string): string | undefined {
  if (!specifier.startsWith("@/") && !specifier.startsWith(".")) return undefined;
  const base = specifier.startsWith("@/") ? specifier.slice(2) : path.posix.join(path.posix.dirname(from), specifier);
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((candidate) => {
    const file = path.join(root, candidate);
    return existsSync(file) && statSync(file).isFile();
  });
}

const TYPE_ONLY = /^\s*(?:import|export)\s+type\s[^;]*;/gm;

/** The project files a piece of code imports. */
function imports(root: string, from: string, code: string): string[] {
  return [...code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].flatMap(
    ([, specifier]) => resolveImport(root, from, specifier!) ?? [],
  );
}

const read = (root: string, file: string) => readFileSync(path.join(root, file), "utf8");
/** Type-only imports carry no data, so they do not count here. */
const valueImports = (root: string, file: string) => imports(root, file, read(root, file).replace(TYPE_ONLY, ""));
const serviceName = (file: string) => {
  const name = file.match(/^app\/lib\/services\/([^/]+)\.tsx?$/)?.[1];
  return name === "store" ? undefined : name;
};

/** The stand-ins whose code the given files load, directly or through other files. */
function loadedServices(root: string, files: string[]): Set<string> {
  const found = new Set<string>();
  const seen = new Set<string>();
  const queue = [...files];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file) || !existsSync(path.join(root, file))) continue;
    seen.add(file);
    const service = serviceName(file);
    if (service) found.add(service);
    queue.push(...valueImports(root, file));
  }
  return found;
}

/** Every app file that uses the given file, directly or through other files. */
function usersOf(root: string, target: string): string[] {
  const sources = (readdirSync(path.join(root, "app"), { recursive: true }) as string[])
    .map((file) => `app/${file.replaceAll("\\", "/")}`)
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => ({ file, needs: valueImports(root, file) }));
  const users = new Set<string>();
  const queue = [target];
  for (let next = queue.pop(); next; next = queue.pop()) {
    for (const { file, needs } of sources) {
      if (!users.has(file) && needs.includes(next)) {
        users.add(file);
        queue.push(file);
      }
    }
  }
  return [...users];
}

/**
 * Names of the stand-ins the changes rely on: those the changed app files load, those whose data a changed file
 * receives from a page (a type import plus a user of the file that loads the service), and changed mock data.
 */
export function usedStandIns(root: string, changed: string[]): string[] {
  const appFiles = changed.filter((file) => file.startsWith("app/") && existsSync(path.join(root, file)));
  const used = loadedServices(root, appFiles);

  for (const file of changed) {
    const folder = file.match(/^mocks\/([^/]+)\//)?.[1];
    if (folder) used.add(MOCK_FOLDERS[folder] ?? folder);
  }
  for (const file of appFiles) {
    const typeOnly = read(root, file).match(TYPE_ONLY)?.join("\n") ?? "";
    const types = imports(root, file, typeOnly).flatMap((imported) => serviceName(imported) ?? []);
    if (types.length === 0) continue;
    const loaded = loadedServices(root, usersOf(root, file));
    for (const service of types) if (loaded.has(service)) used.add(service);
  }
  return [...used].sort();
}

export function standInSection(used: string[]): string {
  const body = used.length
    ? used.map((name) => `- ${DESCRIPTIONS[name] ?? `${name}: a local stand-in, not a real system.`}`).join("\n")
    : "- None: the changed code does not read or write product, lead, price, stock, login or document data.";
  return `## Local stand-ins used\n\n${body}`;
}

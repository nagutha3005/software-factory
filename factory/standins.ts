// Works out which local stand-ins a ticket's changes rely on, from the files themselves.
import { existsSync, readFileSync, statSync } from "node:fs";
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

/** Names of the stand-ins reached by the changed app files (through their imports) or changed mock data. */
export function usedStandIns(root: string, changed: string[]): string[] {
  const used = new Set<string>();
  const seen = new Set<string>();
  const queue = changed.filter((file) => file.startsWith("app/"));

  for (const file of changed) {
    const folder = file.match(/^mocks\/([^/]+)\//)?.[1];
    if (folder) used.add(MOCK_FOLDERS[folder] ?? folder);
  }
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file) || !existsSync(path.join(root, file))) continue;
    seen.add(file);
    const service = file.match(/^app\/lib\/services\/([^/]+)\.tsx?$/)?.[1];
    if (service && service !== "store") used.add(service);
    // Type-only imports carry no data, so they do not count.
    const code = readFileSync(path.join(root, file), "utf8").replace(/^\s*(import|export)\s+type\s[^;]*;/gm, "");
    for (const [, specifier] of code.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
      const next = resolveImport(root, file, specifier!);
      if (next) queue.push(next);
    }
  }
  return [...used].sort();
}

export function standInSection(used: string[]): string {
  const body = used.length
    ? used.map((name) => `- ${DESCRIPTIONS[name] ?? `${name}: a local stand-in, not a real system.`}`).join("\n")
    : "- None: the changed code does not read or write product, lead, price, stock, login or document data.";
  return `## Local stand-ins used\n\n${body}`;
}

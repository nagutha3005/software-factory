// Throwaway repositories for the factory tests. They live under .data/ so that tests inside them
// can be executed by this project's Vitest.
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { git, type Agent, type AgentResult } from "@/factory/lib";
import { runTicket, type Options } from "@/factory/run";

const usage = { inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 };
export const answer = (text: string): AgentResult => ({ text, durationMs: 100, costUsd: 0.01, usage, denied: [] });
export const triage = { area: "01", summary: "Add a footer", acceptance_criteria: ["A footer is shown"], feasible: true };

export interface Repo {
  root: string;
  put: (file: string, content: string) => Promise<void>;
  get: (file: string) => Promise<string>;
}

export const OLD_TEST = 'import { expect, it } from "vitest";\nit("old behaviour", () => {\n  expect([1, 2].length).toBe(2);\n});\n';

export const goodTest = (title: string) =>
  `import { expect, it } from "vitest";\nimport { footer } from "../footer";\nit("${title}", () => {\n  expect(footer()).toContain("Example");\n});\n`;

export async function makeRepo(): Promise<Repo> {
  const base = path.join(process.cwd(), ".data", "test-repos");
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, "repo-"));
  const put = async (file: string, content: string) => {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), content);
  };
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "Test");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "core.autocrlf", "false");
  await put("package.json", JSON.stringify({ type: "module", scripts: { verify: "real" } }, null, 2) + "\n");
  await put("vitest.config.mjs", 'export default { test: { include: ["tests/**/*.test.ts"] } };\n');
  await put("vitest.config.ts", "// real\n");
  await put(".gitignore", "node_modules/\n.env\n.env.*\n");
  await put("tests/old.test.ts", OLD_TEST);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  await put("tickets/t.md", "Add a footer.\n");
  return { root, put, get: (file) => readFile(path.join(root, file), "utf8") };
}

/** A stand-in for Claude: answers by stage, and "implements" by writing files. */
export function fakeAgent(implement: () => Promise<unknown>, triageAnswer: object = triage): Agent {
  return async (text, access) => {
    if (access === "implement") {
      await implement();
      return answer("done");
    }
    if (text.includes("triage stage")) return answer(JSON.stringify(triageAnswer));
    return answer("## What was produced\n\nText");
  };
}

export const passingImplement = (repo: Repo, name = "footer") => async () => {
  await repo.put("footer.ts", 'export const footer = () => "Example";\n');
  await repo.put(`tests/${name}.test.ts`, goodTest(`AC1: shows the footer (${name})`));
};

export function runIn(repo: Repo, ticket: string, agent: Agent, extra: Partial<Options> & { verifyOk?: boolean | boolean[] } = {}) {
  const { verifyOk = true, ...options } = extra;
  const results = Array.isArray(verifyOk) ? [...verifyOk] : undefined;
  return runTicket({
    root: repo.root,
    ticket,
    model: "sonnet",
    agent,
    verify: async () => ({ ok: results ? (results.shift() ?? false) : (verifyOk as boolean), log: "log" }),
    ...options,
  });
}

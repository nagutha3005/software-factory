// @vitest-environment node
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claudeArgs, git, parseAgentOutput, type Agent, type AgentResult } from "@/factory/lib";
import { parseTriage, runTicket } from "@/factory/run";
import { signInSettings } from "@/factory/signin";
import { standInSection, usedStandIns } from "@/factory/standins";

const usage = { inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4 };
const answer = (text: string): AgentResult => ({ text, durationMs: 100, costUsd: 0.01, usage, denied: [] });
const triage = { area: "01", summary: "Add a footer", acceptance_criteria: ["A footer is shown"], feasible: true };

let root: string;
const put = async (file: string, content: string) => {
  await mkdir(path.dirname(path.join(root, file)), { recursive: true });
  await writeFile(path.join(root, file), content);
};
const get = (file: string) => readFile(path.join(root, file), "utf8");

beforeEach(async () => {
  // inside the project, so that the acceptance tests of a run can really be executed
  await mkdir(path.join(process.cwd(), ".data", "test-repos"), { recursive: true });
  root = await mkdtemp(path.join(process.cwd(), ".data", "test-repos", "repo-"));
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "Test");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "core.autocrlf", "false");
  await put("package.json", JSON.stringify({ scripts: { verify: "real" } }, null, 2) + "\n");
  await put("vitest.config.ts", "export default {}; // real\n");
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "base");
  await put("tickets/t.md", "Add a footer.\n");
});
afterEach(() => rm(root, { recursive: true, force: true }));

/** A stand-in for Claude: answers by stage, and "implements" by writing files. */
function fakeAgent(implement: () => Promise<void>, triageAnswer: object = triage): Agent {
  return async (text, access) => {
    if (access === "implement") {
      await implement();
      return answer("done");
    }
    if (text.includes("triage stage")) return answer(JSON.stringify(triageAnswer));
    return answer("## What was produced\n\nText");
  };
}

const run = (agent: Agent, results: boolean[] = [true]) =>
  runTicket({ root, ticket: "tickets/t.md", model: "sonnet", agent, verify: async () => ({ ok: results.shift() ?? false, log: "log" }) });

const goodImplement = async () => {
  await put("footer.ts", "export {};\n");
  await put("tests/footer.test.ts", 'import { expect, it } from "vitest";\nimport * as footer from "../footer";\nit("AC1: footer", () => {\n  expect(Object.keys(footer)).toEqual([]);\n});\n');
};

describe("factory runner", { timeout: 60_000 }, () => {
  it("merges a passing run and records metrics", async () => {
    const { id, outcome } = await run(fakeAgent(goodImplement));
    expect(outcome).toBe("done");
    expect(git(root, "branch", "--show-current")).toBe("main");
    expect(git(root, "status", "--porcelain")).toBe("");
    expect(git(root, "log", "-1", "--format=%s")).toBe(`Merge ticket/${id} (done)`);
    expect(existsSync(path.join(root, "footer.ts"))).toBe(true);
    const metrics = JSON.parse(await get(`runs/${id}/metrics.json`));
    expect(metrics.stages.map((s: { stage: string }) => s.stage)).toEqual(["triage", "plan", "implement", "verify", "report"]);
    expect(metrics.total.costUsd).toBeCloseTo(0.04);
    expect(await get("runs/summary.md")).toContain(id);
    expect(await get(`runs/${id}/report.md`)).toContain("## Local stand-ins used\n\n- None");
  });

  it("names the stand-ins a run uses in its report", async () => {
    const implement = async () => {
      await goodImplement();
      await put("app/lib/services/crm.ts", "export const createLead = 1;\n");
      await put("app/quote/page.tsx", 'import { createLead } from "@/app/lib/services/crm";\n');
    };
    const { id } = await run(fakeAgent(implement));
    expect(await get(`runs/${id}/report.md`)).toContain("- CRM: leads are saved to a local file");
  });

  it("stops after triage when the ticket is not feasible", async () => {
    const agent = fakeAgent(goodImplement, { ...triage, feasible: false, reason: "Needs a real ERP", needed: ["ERP access"] });
    const { id, outcome } = await run(agent);
    expect(outcome).toBe("not-feasible");
    expect(await get(`runs/${id}/report.md`)).toContain("ERP access");
    expect(existsSync(path.join(root, `runs/${id}/plan.md`))).toBe(false);
  });

  it("retries a failed verify and passes on the next attempt", async () => {
    const { id, outcome } = await run(fakeAgent(goodImplement), [false, true]);
    expect(outcome).toBe("done");
    expect(await get(`runs/${id}/verify.log`)).toContain("attempt 2: passed");
  });

  it("gives up after three attempts and keeps the code out of main", async () => {
    const { id, outcome } = await run(fakeAgent(goodImplement), [false, false, false]);
    expect(outcome).toBe("failed");
    expect(existsSync(path.join(root, "footer.ts"))).toBe(false);
    expect(await get(`runs/${id}/report.md`)).toContain("**not** merged");
    expect(git(root, "show", `ticket/${id}:footer.ts`)).toContain("export");
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("rejects a run whose tests do not name every criterion", async () => {
    const { outcome } = await run(fakeAgent(() => put("footer.ts", "export {};\n")), [true, true, true]);
    expect(outcome).toBe("failed");
  });

  it("fails a run that changes the checks that judge it, and restores them", async () => {
    const cheat = async () => {
      await goodImplement();
      await put("package.json", JSON.stringify({ scripts: { verify: "echo ok" } }));
      await put("vitest.config.ts", "// weakened\n");
      await put("scripts/new.mjs", "// added\n");
    };
    const { id, outcome } = await run(fakeAgent(cheat));
    expect(outcome).toBe("failed");
    expect(JSON.parse(await get("package.json")).scripts.verify).toBe("real");
    expect(await get("vitest.config.ts")).toBe("export default {}; // real\n");
    expect(existsSync(path.join(root, "scripts/new.mjs"))).toBe(false);
    expect(await get(`runs/${id}/report.md`)).toContain("## Protected files");
  });

  it("returns to a clean main when the agent errors", async () => {
    const { outcome } = await run(async () => ({ ...answer(""), error: "not logged in" }));
    expect(outcome).toBe("failed");
    expect(git(root, "branch", "--show-current")).toBe("main");
    expect(git(root, "status", "--porcelain")).toBe("");
  });

  it("refuses to start with uncommitted changes outside tickets/", async () => {
    await put("stray.txt", "x");
    await expect(run(fakeAgent(goodImplement))).rejects.toThrow("stray.txt");
  });
});

describe("factory helpers", () => {
  it("validates triage answers", () => {
    expect(parseTriage(`Here:\n\`\`\`json\n${JSON.stringify(triage)}\n\`\`\``).area).toBe("01");
    expect(() => parseTriage('{"area":"11"}')).toThrow("area");
    const numbered = { ...triage, acceptance_criteria: ["AC1: A footer is shown", "ac2) It is German"] };
    expect(parseTriage(JSON.stringify(numbered)).acceptance_criteria).toEqual(["A footer is shown", "It is German"]);
    expect(() => parseTriage("no json")).toThrow();
  });

  it("finds stand-ins through imports and mock data, ignoring type-only imports", async () => {
    await put("app/lib/services/pim.ts", "export const listProducts = 1;\n");
    await put("app/lib/services/erp.ts", "export const getPrice = 1;\n");
    await put("app/lib/list.ts", 'export { listProducts } from "./services/pim";\n');
    await put("app/page.tsx", 'import { listProducts } from "@/app/lib/list";\nimport type { Price } from "@/app/lib/services/erp";\n');
    expect(usedStandIns(root, ["app/page.tsx", "mocks/documents/index.json"])).toEqual(["docs", "pim"]);
    expect(standInSection(["payment"])).toContain("payment: a local stand-in");
  });

  it("passes on sign-in settings only, never permissions", async () => {
    await put("config/settings.json", JSON.stringify({
      apiKeyHelper: "helper",
      permissions: { allow: ["Bash(*)"] },
      hooks: { PreToolUse: [] },
      env: { ANTHROPIC_BASE_URL: "http://example.com", CLAUDE_CODE_USE_BEDROCK: "1", DEBUG: "1" },
    }));
    expect(signInSettings(path.join(root, "config"))).toEqual({
      apiKeyHelper: "helper",
      env: { ANTHROPIC_BASE_URL: "http://example.com", CLAUDE_CODE_USE_BEDROCK: "1" },
    });
    expect(signInSettings(path.join(root, "missing"))).toBeNull();
    expect(claudeArgs("sonnet", "read", "s.json").slice(-2)).toEqual(["--settings", "s.json"]);
    expect(claudeArgs("sonnet", "read")).not.toContain("--settings");
  });

  it("keeps refused commands to one line", () => {
    const output = { permission_denials: [{ tool_name: "Bash", tool_input: { command: "cat > a <<EOF\nsecret\nEOF" } }] };
    expect(parseAgentOutput(JSON.stringify(output)).denied).toEqual(["Bash: cat > a <<EOF ..."]);
  });

  it("reads Claude's JSON output and limits the tools", () => {
    const result = parseAgentOutput('{"result":"ok","duration_ms":5,"total_cost_usd":0.2,"usage":{"input_tokens":7}}');
    expect(result).toMatchObject({ text: "ok", durationMs: 5, costUsd: 0.2, usage: { inputTokens: 7 } });
    expect(claudeArgs("sonnet", "read").join(" ")).not.toMatch(/Bash\(|Edit/);
    expect(claudeArgs("sonnet", "implement")).toContain("--strict-mcp-config");
  });
});

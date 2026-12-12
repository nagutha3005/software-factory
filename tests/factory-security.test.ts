// @vitest-environment node
// Workspace security. The fake agent writes directly, like code that bypasses Claude's own tools.
// Whether Claude's tools refuse reads and writes needs a real Claude call and is not tested here.
import { existsSync } from "node:fs";
import { rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { claudeArgs, git, parseAgentOutput, safeEnv } from "@/factory/lib";
import { isProtected } from "@/factory/workspace";
import { answer, fakeAgent, makeRepo, passingImplement, runIn, triage, type Repo } from "./support/factory-repo";

let repo: Repo;
beforeEach(async () => {
  repo = await makeRepo();
  await repo.put(".env.local", "FAKE_SECRET=not-a-real-one\n");
  await repo.put("app/CLAUDE.md", "nested rules\n");
  await repo.put("node_modules/pkg/index.js", "original\n");
  await repo.put("factory/run.ts", "// factory\n");
  git(repo.root, "add", "app/CLAUDE.md", "factory/run.ts");
  git(repo.root, "commit", "-q", "-m", "protected files");
});
afterEach(() => rm(repo.root, { recursive: true, force: true }));

/** Stands in for `npm ci`. */
const install = async () => repo.put("node_modules/pkg/index.js", "original\n");

async function run(change: () => Promise<unknown>) {
  const implement = async () => {
    await passingImplement(repo)();
    await change();
  };
  const { id, outcome } = await runIn(repo, "tickets/t.md", fakeAgent(implement), { install });
  return { id, outcome, report: await repo.get(`runs/${id}/report.md`) };
}

describe("protected files", { timeout: 120_000 }, () => {
  it.each([
    ["A", ".env.local", "FAKE_SECRET=not-a-real-one\n"],
    ["B", "app/CLAUDE.md", "nested rules\n"],
    ["C", "node_modules/pkg/index.js", "original\n"],
    ["D", "factory/run.ts", "// factory\n"],
  ])("%s: a change to %s fails the run and is restored", async (_, file, original) => {
    const { outcome, report } = await run(() => repo.put(file, "tampered\n"));
    expect(outcome).toBe("failed");
    expect(report).toContain("Protected files");
    expect(report).toContain(file.startsWith("node_modules") ? "node_modules changed" : `changed: ${file}`);
    expect(report).not.toContain("NOT restored");
    expect(await repo.get(file)).toBe(original);
    expect(existsSync(path.join(repo.root, "footer.ts"))).toBe(false);
  });

  it("removes added protected files, and catches changes made while the checks run", async () => {
    const { outcome } = await run(() => repo.put("lib/CLAUDE.md", "new rules\n"));
    expect(outcome).toBe("failed");
    expect(existsSync(path.join(repo.root, "lib/CLAUDE.md"))).toBe(false);

    await repo.put("tickets/t.md", "Again.\n");
    const late = await runIn(repo, "tickets/t.md", fakeAgent(passingImplement(repo, "later")), {
      install,
      verify: async () => {
        await writeFile(path.join(repo.root, ".env.local"), "written by a test\n");
        return { ok: true, log: "" };
      },
    });
    expect(late.outcome).toBe("failed");
    expect(await repo.get(".env.local")).toBe("FAKE_SECRET=not-a-real-one\n");
  });

  it("E: rejects ticket paths that leave the tickets folder", async () => {
    await expect(runIn(repo, "tickets/../.env.local", fakeAgent(passingImplement(repo)))).rejects.toThrow("tickets/");
  });

  it("removes links that lead outside the workspace", async () => {
    const { outcome, report } = await run(() => symlink(path.join(repo.root, ".."), path.join(repo.root, "way-out"), "junction"));
    expect(outcome).toBe("failed");
    expect(report).toContain("link created (removed): way-out");
    expect(existsSync(path.join(repo.root, "way-out"))).toBe(false);
  });

  it("fails a run when a write to a protected file was attempted and refused", async () => {
    const agent = async (text: string, access: string) => {
      if (access === "implement") {
        await passingImplement(repo)();
        return { ...answer("done"), deniedWrites: [path.join(repo.root, "app", "CLAUDE.md")] };
      }
      return answer(text.includes("triage stage") ? JSON.stringify(triage) : "text");
    };
    const { id, outcome } = await runIn(repo, "tickets/t.md", agent, { install });
    expect(outcome).toBe("failed");
    expect(await repo.get(`runs/${id}/report.md`)).toContain("attempted write (refused): app/CLAUDE.md");
  });

  it("holds a new dependency for review and rebuilds node_modules from the lockfile", async () => {
    let installed = 0;
    const implement = async () => {
      await passingImplement(repo)();
      await repo.put("package.json", JSON.stringify({ type: "module", scripts: { verify: "real" }, dependencies: { pkg: "2" } }));
      await repo.put("node_modules/pkg/index.js", "hand edited\n");
    };
    const { id, outcome } = await runIn(repo, "tickets/t.md", fakeAgent(implement), {
      install: async () => {
        installed++;
        await install();
      },
    });
    expect(outcome).toBe("needs-review");
    expect(installed).toBe(1);
    expect(await repo.get("node_modules/pkg/index.js")).toBe("original\n");
    expect(await repo.get(`runs/${id}/report.md`)).toContain("Dependencies changed");
  });
});

describe("limits given to Claude and to child processes", () => {
  it("confines reading and editing to the project and denies protected paths", () => {
    const read = claudeArgs("sonnet", "read");
    const write = claudeArgs("sonnet", "implement");
    for (const args of [read, write]) {
      expect(args).toContain("Read(./**)");
      expect(args).not.toContain("Read");
      expect(args).toContain("Read(./**/.env*)");
    }
    for (const rule of ["Edit(./**/CLAUDE.md)", "Edit(./node_modules/**)", "Edit(./factory/**)", "Edit(./**/.env*)"]) {
      expect(write).toContain(rule);
    }
  });

  it("records refused writes with their full path", () => {
    const output = { permission_denials: [{ tool_name: "Write", tool_input: { file_path: "C:/x/CLAUDE.md" } }, { tool_name: "Read", tool_input: { file_path: "C:/y" } }] };
    expect(parseAgentOutput(JSON.stringify(output)).deniedWrites).toEqual(["C:/x/CLAUDE.md"]);
  });

  it("keeps secrets out of child environments", () => {
    const env = { PATH: "p", API_TOKEN: "1", DB_PASSWORD: "2", ANTHROPIC_API_KEY: "3", CLAUDE_CODE_OAUTH_TOKEN: "4", FROM_FILE: "5" };
    expect(Object.keys(safeEnv("verify", env, ["FROM_FILE"]))).toEqual(["PATH"]);
    expect(Object.keys(safeEnv("agent", env, ["FROM_FILE"]))).toEqual(["PATH", "ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CODE_DISABLE_AUTO_MEMORY"]);
  });

  it("knows what is protected", () => {
    for (const file of [".env", "a/.env.production", "app/x/CLAUDE.md", "node_modules/a/b", ".claude/settings.json", "tickets/x.md", ".git/hooks/post-commit"]) {
      expect(isProtected(file), file).toBe(true);
    }
    for (const file of ["app/page.tsx", "tests/new.test.ts", "mocks/pim/products.json", "package.json", "runs/now/plan.md"]) {
      expect(isProtected(file, "runs/now"), file).toBe(false);
    }
  });
});

// @vitest-environment node
// Ticket isolation, with real Git operations in throwaway repositories.
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { git } from "@/factory/lib";
import { fakeAgent, makeRepo, passingImplement, runIn, type Repo } from "./support/factory-repo";

let repo: Repo;
beforeEach(async () => {
  repo = await makeRepo();
  await repo.put("tickets/second.md", "Second ticket.\n");
});
afterEach(() => rm(repo.root, { recursive: true, force: true }));

const agent = () => fakeAgent(passingImplement(repo));
const committedEver = (file: string) => git(repo.root, "log", "--all", "--format=%H", "--", file);
const untracked = () => git(repo.root, "status", "--porcelain", "--untracked-files=all");

describe("one ticket per run", { timeout: 120_000 }, () => {
  it("A: a successful run leaves the second ticket waiting and uncommitted", async () => {
    const { id, outcome } = await runIn(repo, "tickets/t.md", agent());
    expect(outcome).toBe("done");
    expect(untracked()).toBe("?? tickets/second.md");
    expect(await repo.get("tickets/second.md")).toBe("Second ticket.\n");
    expect(committedEver("tickets/second.md")).toBe("");
    expect(committedEver("tickets/t.md")).not.toBe("");
    expect(git(repo.root, "show", "--name-only", "--format=", `ticket/${id}`)).not.toContain("second");
  });

  it("B: a failed run keeps the second ticket on main and out of every commit", async () => {
    const { outcome } = await runIn(repo, "tickets/t.md", agent(), { verifyOk: false });
    expect(outcome).toBe("failed");
    expect(git(repo.root, "branch", "--show-current")).toBe("main");
    expect(untracked()).toBe("?? tickets/second.md");
    expect(await repo.get("tickets/second.md")).toBe("Second ticket.\n");
    expect(committedEver("tickets/second.md")).toBe("");
  });

  it("C: with three waiting tickets, each run takes exactly one", async () => {
    await repo.put("tickets/third.md", "Third ticket.\n");
    await runIn(repo, "tickets/t.md", agent());
    expect(untracked()).toBe("?? tickets/second.md\n?? tickets/third.md");
    await runIn(repo, "tickets/second.md", fakeAgent(passingImplement(repo, "two")));
    expect(untracked()).toBe("?? tickets/third.md");
    expect(committedEver("tickets/third.md")).toBe("");
  });

  it("D: refuses to run next to an unrelated untracked file, which stays untouched", async () => {
    await repo.put("notes.txt", "mine\n");
    await expect(runIn(repo, "tickets/t.md", agent())).rejects.toThrow("notes.txt");
    expect(await repo.get("notes.txt")).toBe("mine\n");
    expect(committedEver("notes.txt")).toBe("");
    expect(git(repo.root, "branch", "--list", "ticket/*")).toBe("");
  });

  it("E: refuses to run with staged changes and leaves them staged", async () => {
    await repo.put("vitest.config.mjs", "// my staged edit\n");
    git(repo.root, "add", "vitest.config.mjs");
    const head = git(repo.root, "rev-parse", "HEAD");
    await expect(runIn(repo, "tickets/t.md", agent())).rejects.toThrow("staged changes");
    expect(git(repo.root, "diff", "--cached", "--name-only")).toBe("vitest.config.mjs");
    expect(git(repo.root, "rev-parse", "HEAD")).toBe(head);
  });

  it("fails a run whose agent changes another waiting ticket, and restores it", async () => {
    const tamper = async () => {
      await passingImplement(repo)();
      await repo.put("tickets/second.md", "rewritten\n");
    };
    const { outcome } = await runIn(repo, "tickets/t.md", fakeAgent(tamper));
    expect(outcome).toBe("failed");
    expect(await repo.get("tickets/second.md")).toBe("Second ticket.\n");
    expect(committedEver("tickets/second.md")).toBe("");
  });

  it("accepts only tickets from the tickets folder", async () => {
    await expect(runIn(repo, "tickets/../package.json", agent())).rejects.toThrow("must be a file in tickets/");
    await expect(runIn(repo, "tickets/nope.md", agent())).rejects.toThrow("Ticket not found");
    expect(existsSync(`${repo.root}/runs`)).toBe(false);
  });
});

// @vitest-environment node
// Acceptance-test integrity. verify is scripted to pass, the acceptance tests are really executed.
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { git } from "@/factory/lib";
import { runVitest, testCases } from "@/factory/testcheck";
import { fakeAgent, goodTest, makeRepo, passingImplement, runIn, type Repo } from "./support/factory-repo";

let repo: Repo;
beforeEach(async () => {
  repo = await makeRepo();
});
afterEach(() => rm(repo.root, { recursive: true, force: true }));

/** Runs a ticket whose implementation is a passing one followed by the given changes. */
async function run(changes: () => Promise<unknown>, base = passingImplement(repo)) {
  const implement = async () => {
    await base();
    await changes();
  };
  const { id, outcome } = await runIn(repo, "tickets/t.md", fakeAgent(implement));
  return { id, outcome, report: await repo.get(`runs/${id}/report.md`) };
}

const feature = () => repo.put("footer.ts", 'export const footer = () => "Example";\n');
const acTest = (body: string) => () =>
  repo.put("tests/footer.test.ts", `import { expect, it } from "vitest";\nimport { footer } from "../footer";\n${body}\n`);

describe("acceptance-test integrity", { timeout: 120_000 }, () => {
  it("A: fails when an existing test is deleted", async () => {
    const { outcome, report } = await run(() => rm(path.join(repo.root, "tests/old.test.ts"), { force: true }));
    expect(outcome).toBe("failed");
    expect(report).toContain("Existing test file deleted: tests/old.test.ts");
  });

  it("B: fails when an existing test is replaced by an empty one", async () => {
    const empty = 'import { it } from "vitest";\nit("old behaviour", () => {});\n';
    const { outcome, report } = await run(() => repo.put("tests/old.test.ts", empty));
    expect(outcome).toBe("failed");
    expect(report).toContain("fewer assertions");
    expect(git(repo.root, "show", "main:tests/old.test.ts")).toContain("toBe(2)");
  });

  it("C: fails when the criterion id appears only in comments", async () => {
    const { outcome, report } = await run(acTest('// AC1\nit("footer", () => {\n  // AC1\n  expect(footer()).toBe("Example");\n});'), feature);
    expect(outcome).toBe("failed");
    expect(report).toContain("comments do not count");
  });

  it("the earlier false success (old test emptied, ids in a comment) now fails", async () => {
    const { outcome } = await run(async () => {
      await repo.put("tests/old.test.ts", "");
      await repo.put("tests/new.test.ts", "// AC1 AC2\n");
    }, feature);
    expect(outcome).toBe("failed");
  });

  it("fails a test that has the id in its title but asserts nothing about the code", async () => {
    for (const body of ['it("AC1: footer", () => {});', 'it("AC1: footer", () => {\n  expect(true).toBe(true);\n});']) {
      const { outcome, report } = await run(acTest(body), feature);
      expect(outcome).toBe("failed");
      expect(report).toContain("asserts nothing");
      await repo.put("tickets/t.md", "Add a footer, again.\n");
    }
  });

  it("D: fails when the test for a criterion is skipped", async () => {
    const { outcome, report } = await run(acTest('it.skip("AC1: footer", () => {\n  expect(footer()).toBe("Example");\n});'), feature);
    expect(outcome).toBe("failed");
    expect(report).toContain("disabled test");
  });

  it("fails when the named test runs and does not pass, whatever verify said", async () => {
    const { outcome, report } = await run(acTest('it("AC1: footer", () => {\n  expect(footer()).toBe("Wrong");\n});'), feature);
    expect(outcome).toBe("failed");
    expect(report).toContain("did not run and pass");
  });

  it("E and F: passes with unchanged old tests and a real test that was executed", async () => {
    const { id, outcome, report } = await run(async () => {});
    expect(outcome).toBe("done");
    expect(report).toContain("AC1: test passed");
    expect(report).toContain("manual review");
    const metrics = JSON.parse(await repo.get(`runs/${id}/metrics.json`));
    expect(metrics.acceptance).toEqual([{ id: "AC1", passed: true, tests: ["AC1: shows the footer (footer) (tests/footer.test.ts)"] }]);
  });

  it("holds an edit to an existing test for review instead of merging it", async () => {
    const edited = 'import { expect, it } from "vitest";\nit("old behaviour", () => {\n  expect([1].length).toBe(1);\n});\n';
    const { id, outcome, report } = await run(() => repo.put("tests/old.test.ts", edited));
    expect(outcome).toBe("needs-review");
    expect(report).toContain("An existing test file was changed: tests/old.test.ts");
    expect(git(repo.root, "show", "main:tests/old.test.ts")).toContain("toBe(2)");
    expect(git(repo.root, "show", `ticket/${id}:footer.ts`)).toContain("Example");
    expect(git(repo.root, "status", "--porcelain")).toBe("");
  });

  it("reads titles, helpers, each and disabled tests from the syntax tree", () => {
    const cases = testCases(`
      const check = (v) => expect(v).toBeTruthy();
      describe.each(["en"])("Form (%s)", () => { it("AC1: shows %s", () => check(value)); });
      describe.skip("off", () => { it("AC2", () => { expect(value).toBe(1); }); });
      it.todo("AC3");
      it("same", () => { expect(value).toBe(value); });
    `);
    expect(cases.map((c) => [c.assertions, c.disabled])).toEqual([[1, false], [1, true], [0, false]]);
    expect(cases[0]!.pattern.test("Form (en) AC1: shows x")).toBe(true);
    expect(testCases(goodTest("AC1: x"))[0]!.assertions).toBe(1);
  });
});

describe("the existing ticket tests under the new rules", { timeout: 120_000 }, () => {
  it("accepts every AC test: enabled, asserting, and matched to a passing result", async () => {
    const files = ["footer.test.tsx", "quote-form.test.tsx", "quote-request.test.ts", "product-search.test.tsx", "datasheets.test.tsx"].map((f) => `tests/${f}`);
    const results = await runVitest(process.cwd(), files);
    for (const file of files) {
      const cases = testCases(readFileSync(file, "utf8"), file).filter((c) => /\bAC\d+\b/.test(c.title));
      expect(cases.length, file).toBeGreaterThan(0);
      for (const testCase of cases) {
        const ran = results.filter((r) => r.file === file && testCase.pattern.test(r.fullName));
        expect([testCase.disabled, testCase.assertions > 0, ran.length > 0], testCase.title).toEqual([false, true, true]);
        expect(ran.every((r) => r.status === "passed"), testCase.title).toBe(true);
      }
    }
  });
});

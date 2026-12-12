// Acceptance-test integrity. Test files are parsed, not text-matched, and the runner executes them itself.
// This shows that a named test with a real-looking assertion ran and passed. It cannot show that the
// test proves the criterion: that always needs a person.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { git, safeEnv } from "./lib.ts";

export interface TestCase {
  /** describe and test titles, joined as Vitest reports them. */
  title: string;
  /** Matches the reported full name, including substituted .each placeholders. */
  pattern: RegExp;
  disabled: boolean;
  only: boolean;
  assertions: number;
  /** Source without comments or formatting. */
  body: string;
}

export interface TestResult {
  file: string;
  fullName: string;
  status: string;
}

export type RunTests = (root: string, files: string[]) => Promise<TestResult[]>;

export interface Assessment {
  /** Reasons to reject the attempt. */
  failures: string[];
  /** Reasons a person has to look before the change is accepted. */
  review: string[];
  criteria: { id: string; passed: boolean; tests: string[] }[];
}

const TEST_FILE = /\.test\.tsx?$/;
const TEST_CALLS = new Set(["it", "test", "describe", "suite", "xit", "xtest", "xdescribe"]);
const DISABLING = new Set(["skip", "todo", "skipIf", "runIf", "fails"]);

/** A value written into the test itself, so asserting on it proves nothing about the code. */
function isConstant(node: ts.Expression): boolean {
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return isConstant(node.expression);
  if (ts.isLiteralExpression(node) || node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === "undefined")) return true;
  if (ts.isPrefixUnaryExpression(node)) return isConstant(node.operand);
  if (ts.isBinaryExpression(node)) return isConstant(node.left) && isConstant(node.right);
  if (ts.isArrayLiteralExpression(node)) return node.elements.every((element) => isConstant(element));
  if (ts.isObjectLiteralExpression(node)) return node.properties.every((p) => ts.isPropertyAssignment(p) && isConstant(p.initializer));
  return false;
}

/** The first name and the property names of a callee such as describe.each(x) or it.skip. */
function calleeChain(node: ts.Expression): { base: string; modifiers: string[] } | undefined {
  const modifiers: string[] = [];
  let current: ts.Expression = node;
  for (;;) {
    if (ts.isIdentifier(current)) return { base: current.text, modifiers };
    if (ts.isPropertyAccessExpression(current)) {
      modifiers.push(current.name.text);
      current = current.expression;
    } else if (ts.isCallExpression(current) || ts.isTaggedTemplateExpression(current)) {
      current = ts.isCallExpression(current) ? current.expression : current.tag;
    } else return undefined;
  }
}

function localFunctions(source: ts.SourceFile): Map<string, ts.Node> {
  const found = new Map<string, ts.Node>();
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) found.set(node.name.text, node.body);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      found.set(node.name.text, node.initializer.body);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Assertions on something other than a constant, following helper functions of the same file. */
function countAssertions(body: ts.Node, functions: Map<string, ts.Node>, seen: Set<ts.Node>): number {
  let count = 0;
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      // expect(value).matcher(expected), with any .not / .resolves / .rejects in between
      if (ts.isPropertyAccessExpression(node.expression)) {
        let target: ts.Expression = node.expression.expression;
        while (ts.isPropertyAccessExpression(target)) target = target.expression;
        if (ts.isCallExpression(target) && calleeChain(target.expression)?.base === "expect") {
          const actual = target.arguments[0];
          const expected = node.arguments[0];
          if (actual && !isConstant(actual) && actual.getText() !== expected?.getText()) count++;
        }
      }
      const chain = calleeChain(node.expression);
      if (chain?.base === "assert" && node.arguments[0] && !isConstant(node.arguments[0])) count++;
      if (ts.isIdentifier(node.expression)) {
        const helper = functions.get(node.expression.text);
        if (helper && !seen.has(helper)) {
          seen.add(helper);
          count += countAssertions(helper, functions, seen);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(body);
  return count;
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const titlePattern = (title: string) => escape(title).replace(/%[sdifjoc#%]|\\\$[\w.]+|\\\$\\\{[^}]*\\\}/g, ".*");

export function testCases(code: string, file = "a.test.tsx"): TestCase[] {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const printer = ts.createPrinter({ removeComments: true });
  const functions = localFunctions(source);
  const cases: TestCase[] = [];

  const visit = (node: ts.Node, titles: string[], disabled: boolean, only: boolean) => {
    const chain = ts.isCallExpression(node) ? calleeChain(node.expression) : undefined;
    const [first, ...rest] = ts.isCallExpression(node) ? node.arguments : [];
    if (ts.isCallExpression(node) && chain && TEST_CALLS.has(chain.base) && first && rest.length) {
      const title = ts.isStringLiteralLike(first) ? first.text : first.getText().replace(/^`|`$/g, "");
      const off = disabled || chain.base.startsWith("x") || chain.modifiers.some((m) => DISABLING.has(m)) ||
        rest.some((arg) => ts.isObjectLiteralExpression(arg) && /\b(skip|todo|fails)\s*:\s*(?!false)/.test(arg.getText()));
      const focused = only || chain.modifiers.includes("only");
      const all = [...titles, title];
      const callback = rest.find((arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg) || ts.isIdentifier(arg));
      if (chain.base.endsWith("describe") || chain.base === "suite") {
        if (callback) ts.forEachChild(callback, (child) => visit(child, all, off, focused));
        return;
      }
      const body = callback && ts.isIdentifier(callback) ? functions.get(callback.text) : callback;
      cases.push({
        title: all.join(" "),
        pattern: new RegExp(`^${all.map(titlePattern).join(" ")}$`, "s"),
        disabled: off || /\.skip\(\)/.test(body?.getText() ?? ""),
        only: focused,
        assertions: body ? countAssertions(body, functions, new Set()) : 0,
        body: printer.printNode(ts.EmitHint.Unspecified, node, source).replace(/\s+/g, " "),
      });
      return;
    }
    ts.forEachChild(node, (child) => visit(child, titles, disabled, only));
  };
  visit(source, [], false, false);
  return cases;
}

const normalise = (text: string) => text.replace(/\r\n/g, "\n").trimEnd();

function filesUnder(root: string, dir: string): string[] {
  if (!existsSync(path.join(root, dir))) return [];
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory() ? filesUnder(root, file) : [file];
  });
}

/** Runs the given test files with Vitest and returns one result per executed test. */
export const runVitest: RunTests = async (root, files) => {
  const real = realpathSync.native(root);
  let dir = real;
  while (!existsSync(path.join(dir, "node_modules", "vitest", "vitest.mjs")) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  const output = mkdtempSync(path.join(tmpdir(), "factory-results-"));
  try {
    const report = path.join(output, "results.json");
    spawnSync(process.execPath, [path.join(dir, "node_modules", "vitest", "vitest.mjs"), "run", "--reporter=json", `--outputFile=${report}`, ...files], {
      cwd: real,
      env: { ...safeEnv("verify"), NO_COLOR: "1", FORCE_COLOR: "0" },
      timeout: 5 * 60_000,
    });
    if (!existsSync(report)) return [];
    const json = JSON.parse(readFileSync(report, "utf8")) as {
      testResults: { name: string; assertionResults: { fullName: string; status: string }[] }[];
    };
    return json.testResults.flatMap((suite) =>
      suite.assertionResults.map((result) => ({
        file: path.relative(real, realpathSync.native(suite.name)).split(path.sep).join("/"),
        fullName: result.fullName.trim(),
        status: result.status,
      })),
    );
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
};

export async function assessTests(root: string, base: string, criteria: number, run: RunTests = runVitest): Promise<Assessment> {
  const failures: string[] = [];
  const review: string[] = [];
  const read = (file: string) => normalise(readFileSync(path.join(root, file), "utf8"));
  const baseline = new Map(
    git(root, "ls-tree", "-r", "-z", "--name-only", base, "--", "tests").split("\0").filter(Boolean)
      .map((file) => [file, normalise(git(root, "show", `${base}:${file}`))]),
  );

  // 1. Existing tests may not disappear or lose strength; any other edit to them needs a person.
  for (const [file, before] of baseline) {
    if (!existsSync(path.join(root, file))) {
      failures.push(`Existing test file deleted: ${file}`);
      continue;
    }
    const after = read(file);
    if (after === before) continue;
    if (TEST_FILE.test(file)) {
      const remaining = testCases(after, file);
      for (const old of testCases(before, file)) {
        const index = remaining.findIndex((candidate) => candidate.title === old.title);
        const [now] = index < 0 ? [] : remaining.splice(index, 1);
        if (!now) failures.push(`Existing test removed or renamed: "${old.title}" (${file})`);
        else if (now.disabled && !old.disabled) failures.push(`Existing test disabled: "${old.title}" (${file})`);
        else if (now.assertions < old.assertions) failures.push(`Existing test has fewer assertions: "${old.title}" (${file})`);
      }
    }
    review.push(`An existing test file was changed: ${file}`);
  }

  // 2. Only tests that are new or changed in this run can cover its criteria.
  const added: (TestCase & { file: string })[] = [];
  for (const file of filesUnder(root, "tests").filter((name) => TEST_FILE.test(name))) {
    const before = baseline.get(file);
    if (before === read(file)) continue;
    const old = new Set((before === undefined ? [] : testCases(before, file)).map((test) => test.body));
    for (const test of testCases(read(file), file)) {
      if (test.only) failures.push(`"${test.title}" uses .only, which hides other tests (${file})`);
      if (!old.has(test.body)) added.push({ ...test, file });
    }
  }

  const wanted = Array.from({ length: criteria }, (_, i) => {
    const id = `AC${i + 1}`;
    return { id, tests: added.filter((test) => new RegExp(`\\b${id}\\b`).test(test.title)) };
  });
  const files = [...new Set(wanted.flatMap((c) => c.tests.map((test) => test.file)))];
  const results = files.length ? await run(root, files) : [];

  // 3. Every criterion needs an enabled test with a real assertion that ran and passed.
  const checked = wanted.map(({ id, tests }) => {
    const passed = tests.filter((test) => {
      const ran = results.filter((r) => r.file === test.file && test.pattern.test(r.fullName));
      return !test.disabled && test.assertions > 0 && ran.length > 0 && ran.every((r) => r.status === "passed");
    });
    const disabled = tests.filter((test) => test.disabled);
    if (!tests.length) failures.push(`${id}: no new test under tests/ has it in its title (comments do not count)`);
    else if (disabled.length) failures.push(`${id}: covered by a disabled test: "${disabled[0]!.title}"`);
    else if (tests.every((test) => test.assertions === 0)) failures.push(`${id}: its test asserts nothing about the code`);
    else if (!passed.length) failures.push(`${id}: its test did not run and pass`);
    return { id, passed: passed.length > 0 && !disabled.length, tests: passed.map((test) => `${test.title} (${test.file})`) };
  });
  return { failures, review, criteria: checked };
}

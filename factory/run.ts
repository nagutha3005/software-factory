// Factory runner: npm run factory -- tickets/<file>.md
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { commitOnly, hashFile, preflight, stageOnly, status, ticketPathOf } from "./isolation.ts";
import { claudeAgent, git, npmVerify, type Access, type Agent, type AgentResult, type Usage } from "./lib.ts";
import { standInSection, usedStandIns } from "./standins.ts";
import { assessTests, runVitest, type Assessment, type RunTests } from "./testcheck.ts";

const MAX_ATTEMPTS = 3;
const PROMPTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "prompts");

/** Files that decide whether a run passes. The implement agent's changes to them are undone. */
const PROTECTED = [
  "factory", "scripts", "runs", ".claude", "CLAUDE.md", ".gitignore", ".gitattributes",
  "vitest.config.ts", "eslint.config.mjs", "tsconfig.json", "playwright.config.ts",
];

export interface Triage {
  area: string;
  summary: string;
  acceptance_criteria: string[];
  feasible: boolean;
  mocks_needed: string[];
  reason: string;
  needed: string[];
}

export type Outcome = "done" | "needs-review" | "not-feasible" | "failed";

export interface Options {
  root: string;
  ticket: string;
  model: string;
  agent: Agent;
  verify: (root: string) => Promise<{ ok: boolean; log: string }>;
  /** Executes test files and reports each test. Vitest by default. */
  runTests?: RunTests;
  now?: Date;
  say?: (message: string) => void;
}

interface Stage {
  stage: string;
  attempt: number;
  durationMs: number;
  costUsd: number;
  usage?: Usage;
}

export function parseTriage(text: string): Triage {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("no JSON object in the answer");
  const t = JSON.parse(match[0]) as Partial<Triage>;
  const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
  if (!/^(0[1-9]|10)$/.test(t.area ?? "")) throw new Error('"area" must be a string from "01" to "10"');
  if (typeof t.summary !== "string" || !t.summary) throw new Error('"summary" is missing');
  if (typeof t.feasible !== "boolean") throw new Error('"feasible" must be true or false');
  if (!strings(t.acceptance_criteria)) throw new Error('"acceptance_criteria" must be a list of strings');
  if (t.feasible && t.acceptance_criteria.length === 0) throw new Error("a feasible ticket needs acceptance criteria");
  return {
    area: t.area!,
    summary: t.summary,
    // The runner numbers the criteria itself, so drop any numbering the answer brought along.
    acceptance_criteria: t.acceptance_criteria.map((text) => text.replace(/^\s*AC\s*\d+\s*[:.)-]\s*/i, "")),
    feasible: t.feasible,
    mocks_needed: strings(t.mocks_needed) ? t.mocks_needed : [],
    reason: typeof t.reason === "string" ? t.reason : "",
    needed: strings(t.needed) ? t.needed : [],
  };
}

async function prompt(name: string, values: Record<string, string>): Promise<string> {
  const template = await readFile(path.join(PROMPTS, `${name}.md`), "utf8");
  return template.replace(/\{\{(\w+)\}\}/g, (all, key: string) => values[key] ?? all);
}

const lines = (text: string) => text.split("\n").filter(Boolean);
const bullets = (items: string[]) => (items.length ? items.map((item) => `- ${item}`).join("\n") : "- none");

function slugOf(file: string): string {
  return path.basename(file, path.extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "ticket";
}

/** Undoes changes to protected files and to the npm scripts. Returns what was undone. */
async function restoreProtected(root: string, base: string, runDir: string): Promise<string[]> {
  const changed = [
    ...lines(git(root, "diff", "--name-only", "--no-renames", base, "--", ...PROTECTED)),
    ...lines(git(root, "ls-files", "--others", "--exclude-standard", "--", ...PROTECTED)),
  ].filter((file) => !file.startsWith(`${runDir}/`));
  const known = new Set(lines(git(root, "ls-tree", "-r", "--name-only", base)));
  const undone = new Set(changed);
  for (const file of undone) {
    if (known.has(file)) git(root, "checkout", base, "--", file);
    else {
      git(root, "rm", "--cached", "--ignore-unmatch", "-q", "--", file);
      await rm(path.join(root, file), { force: true });
    }
  }

  const pkgFile = path.join(root, "package.json");
  const before = (JSON.parse(git(root, "show", `${base}:package.json`)) as { scripts?: unknown }).scripts;
  let pkg: { scripts?: unknown };
  try {
    pkg = JSON.parse(await readFile(pkgFile, "utf8"));
  } catch {
    git(root, "checkout", base, "--", "package.json");
    return [...undone, "package.json (was not valid JSON)"];
  }
  if (JSON.stringify(pkg.scripts) !== JSON.stringify(before)) {
    pkg.scripts = before;
    await writeFile(pkgFile, JSON.stringify(pkg, null, 2) + "\n");
    undone.add("package.json scripts");
  }
  return [...undone];
}

export async function runTicket(options: Options): Promise<{ id: string; outcome: Outcome }> {
  const { root, agent, verify, model, say = () => undefined } = options;
  const ticketPath = ticketPathOf(root, options.ticket);
  const ticketFile = path.join(root, ticketPath);
  const ticket = (await readFile(ticketFile, "utf8")).trim();
  if (!ticket) throw new Error(`${options.ticket} is empty`);

  if (git(root, "branch", "--show-current") !== "main") throw new Error("Start from the main branch");
  const waiting = preflight(root, ticketPath); // other tickets, which this run must not touch
  git(root, "var", "GIT_AUTHOR_IDENT"); // fails early if git has no user name and email

  const stamp = (options.now ?? new Date()).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const id = `${stamp}-${slugOf(ticketFile)}`;
  const branch = `ticket/${id}`;
  const runDir = `runs/${id}`;
  const base = git(root, "rev-parse", "HEAD");
  git(root, "switch", "-q", "-c", branch);
  await mkdir(path.join(root, runDir), { recursive: true });

  const stages: Stage[] = [];
  const denied = new Set<string>();
  const undone = new Set<string>();
  const save = (name: string, content: string) => writeFile(path.join(root, runDir, name), content.trimEnd() + "\n", "utf8");
  await save("ticket.md", ticket);

  /** Everything this run may commit: its changes, without the other waiting tickets. */
  const ownFiles = () => status(root).map((entry) => entry.file).filter((file) => !waiting.has(file));

  /** Puts changed waiting tickets back and reports them. */
  const restoreWaiting = async () => {
    const changed = [...waiting].filter(([file, hash]) => hashFile(path.join(root, file)) !== hash).map(([file]) => file);
    for (const file of changed) await writeFile(path.join(root, file), originals.get(file)!);
    return changed;
  };
  const originals = new Map(await Promise.all([...waiting.keys()].map(async (file) => [file, await readFile(path.join(root, file))] as const)));

  async function call(stage: string, attempt: number, text: string, access: Access): Promise<AgentResult> {
    say(`${stage}${attempt > 1 ? ` (attempt ${attempt})` : ""} ...`);
    const result = await agent(text, access);
    stages.push({ stage, attempt, durationMs: result.durationMs, costUsd: result.costUsd, usage: result.usage });
    for (const command of result.denied) denied.add(command);
    if (result.error) throw new Error(`${stage} stage failed: ${result.error}`);
    return result;
  }

  let triage: Triage | undefined;
  let outcome: Outcome = "failed";
  let attempts = 0;
  let assessment: Assessment | undefined;

  try {
    // 1. triage (one retry if the answer is not usable JSON)
    const triagePrompt = await prompt("triage", { TICKET: ticket });
    let rejected = "";
    for (let attempt = 1; !triage; attempt++) {
      const answer = await call("triage", attempt, triagePrompt + (rejected && `\n\nYour last answer was rejected: ${rejected}`), "read");
      try {
        triage = parseTriage(answer.text);
      } catch (error) {
        rejected = (error as Error).message;
        if (attempt === 2) throw new Error(`triage gave no usable JSON: ${rejected}`);
      }
    }
    await save("triage.json", JSON.stringify(triage, null, 2));

    // 2. not feasible: explain and stop
    if (!triage.feasible) {
      outcome = "not-feasible";
      await save("report.md", [
        `# ${triage.summary}`,
        `**Outcome: not feasible** (area ${triage.area}). Nothing was built.`,
        `## Why\n\n${triage.reason || "No reason given."}`,
        `## What is needed\n\n${bullets(triage.needed)}`,
        "## Local stand-ins\n\nProduct data, CRM, ERP, login and documents in this project are local stand-ins with invented data. No real system is connected.",
      ].join("\n\n"));
    } else {
      const criteria = triage.acceptance_criteria.map((text, i) => `AC${i + 1}: ${text}`).join("\n");

      // 3. plan
      const plan = (await call("plan", 1, await prompt("plan", { TICKET: ticket, CRITERIA: criteria }), "read")).text;
      await save("plan.md", plan);

      // 4 + 5. implement, then verify (run by the runner), feeding errors back
      const log: string[] = [];
      let feedback = "This is the first attempt.";
      let failure = "";
      while (attempts < MAX_ATTEMPTS && outcome === "failed") {
        attempts++;
        await call("implement", attempts, await prompt("implement", { TICKET: ticket, CRITERIA: criteria, PLAN: plan, FEEDBACK: feedback }), "implement");
        const touched = await restoreWaiting();
        if (touched.length) throw new Error(`The agent changed other waiting tickets (restored): ${touched.join(", ")}`);
        const reverted = await restoreProtected(root, base, runDir);
        for (const file of reverted) undone.add(file);

        say(`verify (attempt ${attempts}) ...`);
        const started = Date.now();
        const checked = await verify(root);
        assessment = await assessTests(root, base, triage.acceptance_criteria.length, options.runTests ?? runVitest);
        stages.push({ stage: "verify", attempt: attempts, durationMs: Date.now() - started, costUsd: 0 });

        const problems = [...(checked.ok ? [] : ["`npm run verify` failed."]), ...assessment.failures];
        log.push(`=== attempt ${attempts}: ${problems.join(" ") || "passed"}`, checked.log);
        await save("verify.log", log.join("\n"));

        if (!problems.length) outcome = assessment.review.length ? "needs-review" : "done";
        else {
          failure = problems.join(" ");
          feedback = [
            `Attempt ${attempts} was rejected: ${failure}`,
            reverted.length ? `Your changes to these protected files were undone: ${reverted.join(", ")}` : "",
            "Your earlier changes are still in the working tree. Fix the problem.",
            "End of the verify log:",
            "```",
            checked.log.slice(-8000),
            "```",
          ].filter(Boolean).join("\n");
        }
      }

      // 6. report: the facts come from the runner, the description from the agent
      stageOnly(root, ownFiles());
      const changes = git(root, "diff", "--cached", "--name-status", base, "--", ".", `:(exclude)${runDir}`);
      const passed = `\`npm run verify\` passed on attempt ${attempts} of ${MAX_ATTEMPTS}, run by the runner.`;
      const results = {
        done: passed,
        "needs-review": `${passed} The change needs a person, so it was **not** merged. It is on branch \`${branch}\`; to accept it: \`git merge --no-ff ${branch}\`.`,
        failed: `**Failed after ${attempts} attempts.** ${failure} The code is on branch \`${branch}\` and was **not** merged.`,
        "not-feasible": "",
      }[outcome];
      const acceptance = (assessment?.criteria ?? []).map((criterion) =>
        criterion.passed
          ? `${criterion.id}: test passed; whether it proves the criterion needs manual review. ${criterion.tests.join("; ")}`
          : `${criterion.id}: **not verified**`);
      let story: string;
      try {
        const values = { TICKET: ticket, CRITERIA: criteria, PLAN: plan, RESULTS: results, CHANGES: changes || "(none)" };
        story = (await call("report", 1, await prompt("report", values), "read")).text;
      } catch (error) {
        story = `## What was produced\n\nNo description: ${(error as Error).message}`;
      }
      await save("report.md", [
        `# ${triage.summary}`,
        `**Outcome: ${outcome}** (area ${triage.area})`,
        story,
        standInSection(usedStandIns(root, lines(git(root, "diff", "--cached", "--name-only", "--no-renames", base)))),
        `## Acceptance criteria\n\n${bullets(criteria.split("\n"))}`,
        assessment?.review.length ? `## Needs review\n\n${bullets(assessment.review)}` : "",
        `## Acceptance verification\n\n${bullets(acceptance)}`,
        `## How it was checked\n\n${results}\nFull log: [verify.log](verify.log). Browser tests are not part of verify.`,
        `## Changed files\n\n\`\`\`\n${changes || "(none)"}\n\`\`\``,
        undone.size ? `## Changes the runner undid\n\n${bullets([...undone])}` : "",
        denied.size ? `## Commands the agent was refused\n\n${bullets([...denied])}` : "",
      ].filter(Boolean).join("\n\n"));
    }
  } catch (error) {
    outcome = "failed";
    await save("report.md", `# Run ${id} stopped\n\n**Outcome: failed.** ${(error as Error).message}\n\nAny partial work is on branch \`${branch}\`; nothing was merged.`);
  }

  // metrics and summary
  const sum = (pick: (s: Stage) => number) => stages.reduce((total, s) => total + pick(s), 0);
  const total = {
    durationMs: sum((s) => s.durationMs),
    costUsd: sum((s) => s.costUsd),
    usage: {
      inputTokens: sum((s) => s.usage?.inputTokens ?? 0),
      outputTokens: sum((s) => s.usage?.outputTokens ?? 0),
      cacheReadTokens: sum((s) => s.usage?.cacheReadTokens ?? 0),
      cacheWriteTokens: sum((s) => s.usage?.cacheWriteTokens ?? 0),
    },
  };
  const time = `${(total.durationMs / 1000).toFixed(1)}s`;
  await save("metrics.json", JSON.stringify({ id, ticket: ticketPath, model, outcome, attempts, acceptance: assessment?.criteria ?? [], stages, total }, null, 2));
  const summary = path.join(root, "runs/summary.md");
  if (!existsSync(summary)) {
    await writeFile(summary, "# Runs\n\n| Run | Ticket | Area | Outcome | Attempts | Time | Cost (USD) |\n|---|---|---|---|---|---|---|\n");
  }
  await appendFile(summary, `| [${id}](${id}/report.md) | ${ticketPath} | ${triage?.area ?? "?"} | ${outcome} | ${attempts} | ${time} | ${total.costUsd.toFixed(4)} |\n`);

  // git: commit on the ticket branch; merge unless the run failed
  const title = `ticket ${id}: ${(triage?.summary ?? "run failed").replace(/\s+/g, " ").slice(0, 80)}`;
  await restoreWaiting();
  commitOnly(root, ownFiles(), `${title} (${outcome})`);
  git(root, "switch", "-q", "main");
  if (outcome === "failed" || outcome === "needs-review") {
    git(root, "checkout", branch, "--", runDir, "runs/summary.md", ticketPath);
    commitOnly(root, ownFiles(), `${title} (${outcome}, code kept on ${branch})`);
  } else {
    git(root, "merge", "-q", "--no-ff", "-m", `Merge ${branch} (${outcome})`, branch);
  }

  say(`${outcome}: ${runDir}/report.md (${time}, $${total.costUsd.toFixed(4)})`);
  return { id, outcome };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const ticket = process.argv[2];
  if (!ticket) throw new Error("Usage: npm run factory -- tickets/<file>.md");
  if (!existsSync(path.join(root, "node_modules"))) throw new Error("Run `npm install` first");
  const model = process.env.FACTORY_MODEL || "sonnet";
  const { outcome } = await runTicket({
    root,
    ticket: path.resolve(ticket),
    model,
    agent: claudeAgent(root, model),
    verify: npmVerify,
    say: (message) => console.log(`[factory] ${message}`),
  });
  process.exitCode = outcome === "failed" ? 1 : outcome === "needs-review" ? 2 : 0;
}

// Run only when started directly, not when a test imports this file.
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  main().catch((error: Error) => {
    console.error(`[factory] ${error.message}`);
    process.exitCode = 1;
  });
}

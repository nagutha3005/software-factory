// Process, git and Claude Code helpers for the factory runner.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { claudeConfigDir, signInSettings } from "./signin.ts";

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export interface AgentResult {
  text: string;
  durationMs: number;
  costUsd: number;
  usage: Usage;
  denied: string[];
  /** Full paths of edits and writes that were refused. */
  deniedWrites?: string[];
  error?: string;
}

export type Access = "read" | "implement";
export type Agent = (prompt: string, access: Access) => Promise<AgentResult>;

// Reading and editing are confined to the project (cwd); Read rules cover Grep and Glob as well.
const NO_READ = ["Read(./.env*)", "Read(./**/.env*)"];
const NO_EDIT = [
  ".env*", "**/.env*", "CLAUDE.md", "**/CLAUDE.md", "AGENTS.md", "**/AGENTS.md", ".claude/**", "node_modules/**", "**/node_modules/**",
  "factory/**", "scripts/**", "runs/**", "tickets/**", "vitest.config.ts", "eslint.config.mjs", "tsconfig.json", "playwright.config.ts",
  ".gitignore", ".gitattributes", ".npmrc", ".git/**",
].map((target) => `Edit(./${target})`);

const TOOLS: Record<Access, { available: string; allowed: string[]; denied: string[] }> = {
  read: { available: "Read,Glob,Grep", allowed: ["Read(./**)"], denied: NO_READ },
  implement: {
    available: "Read,Glob,Grep,Edit,Write,Bash",
    // Edit rules cover Write too.
    allowed: ["Read(./**)", "Edit(./**)", "Bash(npm *)", "Bash(npx *)", "Bash(git status*)", "Bash(git diff*)", "Bash(git log*)"],
    denied: [...NO_READ, ...NO_EDIT, "Bash(npm publish*)"],
  },
};

export function claudeArgs(model: string, access: Access, settingsFile?: string): string[] {
  const { available, allowed, denied } = TOOLS[access];
  return [
    "-p",
    "--output-format", "json",
    "--model", model,
    "--tools", available,
    "--allowedTools", ...allowed,
    "--disallowedTools", ...denied,
    "--permission-mode", "dontAsk",
    "--strict-mcp-config",
    "--setting-sources", "project",
    "--no-session-persistence",
    ...(settingsFile ? ["--settings", settingsFile] : []),
  ];
}

/** First line only, so a refused script does not flood the report. */
function shorten(text: string): string {
  const first = text.split("\n")[0]!;
  return first.length > 150 || first !== text ? `${first.slice(0, 150)} ...` : first;
}

export function parseAgentOutput(stdout: string): AgentResult {
  const json = JSON.parse(stdout.trim()) as {
    result?: string;
    is_error?: boolean;
    subtype?: string;
    duration_ms?: number;
    total_cost_usd?: number;
    usage?: Record<string, number>;
    permission_denials?: { tool_name?: string; tool_input?: { command?: string; file_path?: string } }[];
  };
  const usage = json.usage ?? {};
  return {
    text: json.result ?? "",
    durationMs: json.duration_ms ?? 0,
    costUsd: json.total_cost_usd ?? 0,
    usage: {
      inputTokens: usage.input_tokens ?? 0,
      outputTokens: usage.output_tokens ?? 0,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    },
    denied: (json.permission_denials ?? []).map(
      (d) => shorten(`${d.tool_name ?? "tool"}: ${d.tool_input?.command ?? d.tool_input?.file_path ?? ""}`),
    ),
    deniedWrites: (json.permission_denials ?? [])
      .filter((d) => d.tool_name === "Edit" || d.tool_name === "Write")
      .map((d) => d.tool_input?.file_path ?? ""),
    ...(json.is_error && { error: json.result || json.subtype || "agent error" }),
  };
}

const SECRET = /KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH/i;
const SIGN_IN = /^(ANTHROPIC_|CLAUDE|AWS_|GOOGLE_|CLOUD_ML_|VERTEX_)/i;

/** Variable names set in the project's .env files; their values are not passed on. */
function dotenvNames(root: string): string[] {
  return [".env", ".env.local"].flatMap((file) => {
    try {
      return [...readFileSync(path.join(root, file), "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map((m) => m[1]!);
    } catch {
      return [];
    }
  }).filter((name) => name !== "DATA_DIR" && name !== "FACTORY_MODEL");
}

/**
 * Environment for a child process without secrets. Claude keeps the variables it signs in with;
 * checks and tests, which run code written by an agent, do not get those either.
 */
export function safeEnv(purpose: "agent" | "verify", env: Record<string, string | undefined> = process.env, fromFiles: string[] = []): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(([name]) => {
    if (fromFiles.includes(name)) return false;
    if (SIGN_IN.test(name)) return purpose === "agent";
    return !SECRET.test(name);
  });
  return { ...Object.fromEntries(kept), ...(purpose === "agent" && { CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" }) } as NodeJS.ProcessEnv;
}

/** Rebuilds node_modules from the lockfile. */
export async function npmCi(root: string): Promise<void> {
  const run = await shell("npm ci --no-audit --no-fund", root, "", 10 * 60_000, safeEnv("verify", process.env, dotenvNames(root)));
  if (run.code !== 0) throw new Error(`npm ci failed: ${(run.stderr || run.stdout).slice(-1500)}`);
}

/** Runs a shell command line, feeding `input` to stdin and killing the whole process tree on timeout. */
function shell(command: string, cwd: string, input: string, timeoutMs: number, env: NodeJS.ProcessEnv = process.env) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
    const windows = process.platform === "win32";
    const child = spawn(command, { cwd, env, shell: true, detached: !windows });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (windows) spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
      else process.kill(-child.pid!, "SIGKILL");
    }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
    child.stdin.on("error", () => undefined);
    child.stdin.end(input);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) stderr += `\nTimed out after ${timeoutMs / 1000}s`;
      resolve({ code: timedOut ? 1 : (code ?? 1), stdout, stderr });
    });
  });
}

/** One headless Claude Code call. The prompt goes through stdin, so its length and quoting do not matter. */
export function claudeAgent(root: string, model: string, configDir = claudeConfigDir()): Agent {
  if (!/^[\w.[\]-]+$/.test(model)) throw new Error(`Invalid FACTORY_MODEL: ${model}`);
  return async (prompt, access) => {
    // The sign-in entries go into a private temporary file, outside the project, removed after the call.
    const signIn = signInSettings(configDir);
    const temp = signIn ? mkdtempSync(path.join(tmpdir(), "factory-signin-")) : undefined;
    const settingsFile = temp && path.join(temp, "settings.json");
    if (settingsFile) writeFileSync(settingsFile, JSON.stringify(signIn), { mode: 0o600 });
    const command = ["claude", ...claudeArgs(model, access, settingsFile).map((arg) => `"${arg}"`)].join(" ");
    const started = Date.now();
    const run = await shell(command, root, prompt, 20 * 60_000, safeEnv("agent", process.env, dotenvNames(root))).finally(() => {
      if (temp) rmSync(temp, { recursive: true, force: true });
    });
    try {
      return parseAgentOutput(run.stdout);
    } catch {
      return {
        text: "",
        durationMs: Date.now() - started,
        costUsd: 0,
        usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
        denied: [],
        error: `claude exited with ${run.code}: ${(run.stderr || run.stdout).slice(-2000)}`,
      };
    }
  };
}

export async function npmVerify(root: string): Promise<{ ok: boolean; log: string }> {
  const env = { ...safeEnv("verify", process.env, dotenvNames(root)), NO_COLOR: "1", FORCE_COLOR: "0" };
  const run = await shell("npm run verify", root, "", 15 * 60_000, env);
  return { ok: run.code === 0, log: `${run.stdout}\n${run.stderr}`.trim() };
}

export function git(root: string, ...args: string[]): string {
  const run = spawnSync("git", ["-c", "core.quotepath=false", ...args], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr || run.stdout}`);
  return run.stdout.replace(/\n$/, "");
}

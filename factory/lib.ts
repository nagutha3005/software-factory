// Process, git and Claude Code helpers for the factory runner.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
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
  error?: string;
}

export type Access = "read" | "implement";
export type Agent = (prompt: string, access: Access) => Promise<AgentResult>;

const TOOLS: Record<Access, { available: string; allowed: string[] }> = {
  read: { available: "Read,Glob,Grep", allowed: ["Read", "Glob", "Grep"] },
  implement: {
    available: "Read,Glob,Grep,Edit,Write,Bash",
    // Edit(./**) covers Write too and keeps file changes inside the project.
    allowed: ["Read", "Glob", "Grep", "Edit(./**)", "Bash(npm *)", "Bash(npx *)", "Bash(git status*)", "Bash(git diff*)", "Bash(git log*)"],
  },
};

export function claudeArgs(model: string, access: Access, settingsFile?: string): string[] {
  const { available, allowed } = TOOLS[access];
  return [
    "-p",
    "--output-format", "json",
    "--model", model,
    "--tools", available,
    "--allowedTools", ...allowed,
    ...(access === "implement" ? ["--disallowedTools", "Bash(npm publish*)"] : []),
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
    ...(json.is_error && { error: json.result || json.subtype || "agent error" }),
  };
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
    const run = await shell(command, root, prompt, 20 * 60_000).finally(() => {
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
  const env = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" };
  const run = await shell("npm run verify", root, "", 15 * 60_000, env);
  return { ok: run.code === 0, log: `${run.stdout}\n${run.stderr}`.trim() };
}

export function git(root: string, ...args: string[]): string {
  const run = spawnSync("git", ["-c", "core.quotepath=false", ...args], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr || run.stdout}`);
  return run.stdout.replace(/\n$/, "");
}

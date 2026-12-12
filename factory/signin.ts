// The factory ignores personal Claude Code settings so that they cannot widen the agent's access.
// Some users sign in through those settings, so only the sign-in entries are passed on.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

const KEYS = ["apiKeyHelper", "awsAuthRefresh", "awsCredentialExport", "forceLoginMethod", "forceLoginOrgUUID"];
const ENV = /^(ANTHROPIC_|CLAUDE_CODE_USE_|CLAUDE_CODE_SKIP_|CLAUDE_CODE_OAUTH_|AWS_|GOOGLE_|CLOUD_ML_|VERTEX_|HTTPS?_PROXY$|NO_PROXY$|NODE_EXTRA_CA_CERTS$)/i;

export const claudeConfigDir = () => process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), ".claude");

/** The sign-in entries of the user's settings.json, or null if there are none. Permissions are never copied. */
export function signInSettings(configDir: string): Record<string, unknown> | null {
  let settings: Record<string, unknown>;
  try {
    settings = JSON.parse(readFileSync(path.join(configDir, "settings.json"), "utf8").replace(/^﻿/, ""));
  } catch {
    return null; // no file, or not readable: Claude Code's normal login applies
  }
  if (!settings || typeof settings !== "object") return null;
  const picked: Record<string, unknown> = {};
  for (const key of KEYS) if (settings[key] !== undefined) picked[key] = settings[key];
  const env = Object.entries((settings.env ?? {}) as Record<string, unknown>).filter(([name]) => ENV.test(name));
  if (env.length) picked.env = Object.fromEntries(env);
  return Object.keys(picked).length ? picked : null;
}

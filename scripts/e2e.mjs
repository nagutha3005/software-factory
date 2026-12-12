import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "@playwright/test";

if (!existsSync(chromium.executablePath())) {
  console.log("e2e SKIPPED: Playwright browser not installed (run: npx playwright install chromium)");
  process.exit(0);
}

const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
const result = spawnSync(process.execPath, [cli, "test"], { stdio: "inherit" });
process.exit(result.status ?? 1);

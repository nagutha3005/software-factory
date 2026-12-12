// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dashboard, markdown } from "@/factory/dashboard";

let root: string;
let server: ReturnType<typeof dashboard>;
let port: number;

const call = (url: string, options: { method?: string; host?: string } = {}) =>
  new Promise<{ status: number; body: string }>((resolve, reject) => {
    const headers = options.host ? { host: options.host } : {};
    request({ host: "127.0.0.1", port, path: url, method: options.method ?? "GET", headers }, (response) => {
      let body = "";
      response.setEncoding("utf8").on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve({ status: response.statusCode!, body }));
    }).on("error", reject).end();
  });

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "factory-dash-"));
  const dir = path.join(root, "runs", "20260101-000000-demo");
  await mkdir(dir, { recursive: true });
  const stages = [{ stage: "triage", attempt: 1, durationMs: 4000, costUsd: 0.01 }];
  await writeFile(path.join(dir, "metrics.json"), JSON.stringify({ outcome: "done", attempts: 1, stages, total: { durationMs: 75_000, costUsd: 0.5 } }));
  await writeFile(path.join(dir, "triage.json"), JSON.stringify({ area: "07", summary: "Demo <script>x</script>" }));
  await writeFile(path.join(dir, "report.md"), "## What was produced\n\n- A **page**\n");
  await writeFile(path.join(dir, "ticket.md"), "Add a page.\n");
  server = dashboard(root).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(async () => {
  server.close();
  await rm(root, { recursive: true, force: true });
});

describe("results viewer", () => {
  it("lists runs with area, time and cost, escaping their text", async () => {
    const { status, body } = await call("/");
    expect(status).toBe(200);
    expect(body).toContain("07 Documents");
    expect(body).toContain("1 min 15 s");
    expect(body).toContain("$0.50");
    expect(body).toContain("Demo &lt;script&gt;");
    expect(body).not.toContain("<script>");
  });

  it("shows one run with its ticket and report", async () => {
    const { body } = await call("/run/20260101-000000-demo");
    expect(body).toContain("Add a page.");
    expect(body).toContain("<li>A <strong>page</strong></li>");
  });

  it("serves only known runs, to local readers", async () => {
    expect((await call("/run/..%2F..%2Fpackage.json")).status).toBe(404);
    expect((await call("/", { method: "POST" })).status).toBe(405);
    expect((await call("/", { host: "example.com" })).status).toBe(403);
  });

  it("renders tables and code, and drops unknown links", () => {
    const html = markdown("| A | B |\n|---|---|\n| `x<y` | [go](javascript:alert) |\n\n```\n<b>\n```");
    expect(html).toContain("<th>A</th>");
    expect(html).toContain("<code>x&lt;y</code>");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("<pre>&lt;b&gt;</pre>");
  });
});

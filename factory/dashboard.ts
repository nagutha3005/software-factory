// Read-only results viewer: npm run dashboard. Shows what is in runs/ and changes nothing.
// Reports and logs are written by agents, so everything is HTML-escaped and no scripts are served.
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AREAS = [
  "Website & pages", "Content", "Product data", "Search & AI assistant", "Leads & CRM",
  "Customer login", "Documents", "Prices & stock", "Webshop", "Operations & security",
];

export interface Run {
  id: string;
  ticket: string;
  area: string;
  summary: string;
  outcome: string;
  attempts: number;
  durationMs: number;
  costUsd: number;
  tokens: number;
  stages: { stage: string; attempt: number; durationMs: number; costUsd: number }[];
}

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Inline Markdown: code, bold and links. Only the link to the test log is kept as a link. */
function inline(text: string): string {
  return escapeHtml(text)
    .split(/(`[^`]*`)/)
    .map((part) =>
      part.length > 1 && part.startsWith("`")
        ? `<code>${part.slice(1, -1)}</code>`
        : part
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, label: string, target: string) =>
              target === "verify.log" ? `<a href="#log">${label}</a>` : label),
    )
    .join("");
}

/** The subset of Markdown that reports and plans use: headings, lists, tables, code blocks, paragraphs. */
export function markdown(source: string): string {
  const lines = source.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((cell) => inline(cell.trim()));
  const special = /^\s*(```|#{1,6}\s|\||[-*]\s|\d+\.\s)/;

  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    const collect = (matches: RegExp) => {
      const found: string[] = [];
      while (i < lines.length && matches.test(lines[i]!)) found.push(lines[i++]!);
      return found;
    };
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]!); i++) code.push(lines[i]!);
      i++;
      out.push(`<pre>${escapeHtml(code.join("\n"))}</pre>`);
    } else if (heading) {
      const level = Math.min(heading[1]!.length + 1, 6);
      out.push(`<h${level}>${inline(heading[2]!)}</h${level}>`);
      i++;
    } else if (/^\s*\|/.test(line)) {
      const [head, ...rest] = collect(/^\s*\|/).filter((row) => !/^\s*\|[\s:|-]+$/.test(row));
      const row = (value: string, tag: string) => `<tr>${cells(value).map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
      out.push(`<table>${head ? row(head, "th") : ""}${rest.map((r) => row(r, "td")).join("")}</table>`);
    } else if (/^\s*([-*]|\d+\.)\s/.test(line)) {
      const tag = /^\s*\d/.test(line) ? "ol" : "ul";
      const items = collect(/^\s*([-*]|\d+\.)\s/).map((item) => `<li>${inline(item.replace(/^\s*([-*]|\d+\.)\s+/, ""))}</li>`);
      out.push(`<${tag}>${items.join("")}</${tag}>`);
    } else if (!line.trim()) {
      i++;
    } else {
      const paragraph = [lines[i++]!];
      while (i < lines.length && lines[i]!.trim() && !special.test(lines[i]!)) paragraph.push(lines[i++]!);
      out.push(`<p>${inline(paragraph.join(" "))}</p>`);
    }
  }
  return out.join("\n");
}

const read = (file: string) => readFile(file, "utf8").catch(() => "");
const json = async (file: string): Promise<Record<string, unknown>> => {
  try {
    return JSON.parse(await read(file));
  } catch {
    return {};
  }
};

/** All runs, newest first. A run that stopped early may lack some files. */
export async function loadRuns(root: string): Promise<Run[]> {
  const entries = await readdir(path.join(root, "runs"), { withFileTypes: true }).catch(() => []);
  const ids = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort().reverse();
  return Promise.all(
    ids.map(async (id) => {
      const dir = path.join(root, "runs", id);
      const metrics = await json(path.join(dir, "metrics.json"));
      const triage = await json(path.join(dir, "triage.json"));
      const total = (metrics.total ?? {}) as { durationMs?: number; costUsd?: number; usage?: Record<string, number> };
      return {
        id,
        ticket: String(metrics.ticket ?? ""),
        area: String(triage.area ?? ""),
        summary: String(triage.summary ?? id),
        outcome: String(metrics.outcome ?? "running"),
        attempts: Number(metrics.attempts ?? 0),
        durationMs: total.durationMs ?? 0,
        costUsd: total.costUsd ?? 0,
        tokens: Object.values(total.usage ?? {}).reduce((sum, n) => sum + n, 0),
        stages: Array.isArray(metrics.stages) ? (metrics.stages as Run["stages"]) : [],
      };
    }),
  );
}

const time = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
const money = (usd: number) => `$${usd.toFixed(2)}`;
const area = (code: string) => (AREAS[Number(code) - 1] ? `${code} ${AREAS[Number(code) - 1]}` : "—");
const badge = (outcome: string) => `<span class="badge ${escapeHtml(outcome)}">${escapeHtml(outcome.replace("-", " "))}</span>`;

const STYLE = `
:root{color-scheme:light dark;--bg:#f5f6f8;--card:#fff;--ink:#1c2330;--muted:#647084;--line:#dde1e8;--link:#0b57b0}
@media(prefers-color-scheme:dark){:root{--bg:#11151c;--card:#1a202b;--ink:#e7ebf2;--muted:#98a3b6;--line:#2c3443;--link:#7fb2ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,"Segoe UI",sans-serif}
main{max-width:1000px;margin:0 auto;padding:32px 20px 64px}a{color:var(--link)}h1{font-size:26px;line-height:1.25;margin:0 0 6px}
.muted{color:var(--muted)}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px 22px;margin-top:16px;overflow-x:auto}
.stats{display:flex;flex-wrap:wrap;gap:12px;margin-top:16px}.stats .card{margin:0;flex:1 1 150px}.stats b{display:block;font-size:22px;white-space:nowrap}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:13px}td.n{text-align:right;white-space:nowrap}
.badge{display:inline-block;border-radius:99px;padding:2px 10px;font-size:13px;font-weight:600;white-space:nowrap;background:#8884;}
.badge.done{background:#1a7f3b;color:#fff}.badge.failed{background:#c0362c;color:#fff}.badge.not-feasible{background:#9a6700;color:#fff}
pre{overflow-x:auto;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:12px;font-size:13px}
code{background:var(--bg);border-radius:4px;padding:1px 5px;font-size:.9em}details summary{cursor:pointer;font-weight:600}
`;

const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;

export function listPage(runs: Run[]): string {
  const sum = (pick: (run: Run) => number) => runs.reduce((total, run) => total + pick(run), 0);
  const stat = (value: string | number, label: string) => `<div class="card"><b>${value}</b><span class="muted">${label}</span></div>`;
  const rows = runs.map(
    (run) => `<tr><td><a href="/run/${encodeURIComponent(run.id)}">${escapeHtml(run.summary)}</a><br><span class="muted">${escapeHtml(run.ticket || run.id)}</span></td>
<td>${escapeHtml(area(run.area))}</td><td>${badge(run.outcome)}</td><td class="n">${run.attempts}</td><td class="n">${time(run.durationMs)}</td><td class="n">${money(run.costUsd)}</td></tr>`,
  );
  return page("Software factory results", `<h1>Software factory results</h1>
<p class="muted">Every ticket run in <code>runs/</code>, newest first. Reload to see new runs.</p>
<div class="stats">${stat(runs.length, "runs")}${stat(runs.filter((r) => r.outcome === "done").length, "done")}${stat(runs.filter((r) => r.outcome === "not-feasible").length, "not feasible")}${stat(runs.filter((r) => r.outcome === "failed").length, "failed")}${stat(time(sum((r) => r.durationMs)), "total time")}${stat(money(sum((r) => r.costUsd)), "total cost")}</div>
<div class="card">${runs.length ? `<table><tr><th>Ticket</th><th>Area</th><th>Outcome</th><th>Attempts</th><th>Time</th><th>Cost</th></tr>${rows.join("")}</table>` : "No runs yet. Start one with <code>npm run factory -- tickets/&lt;name&gt;.md</code>."}</div>`);
}

export async function runPage(root: string, run: Run): Promise<string> {
  const dir = path.join(root, "runs", run.id);
  const file = (name: string) => read(path.join(dir, name));
  const [ticket, report, plan, log] = await Promise.all([file("ticket.md"), file("report.md"), file("plan.md"), file("verify.log")]);
  const fold = (title: string, body: string, id = "") => (body ? `<div class="card"><details${id && ` id="${id}"`}><summary>${title}</summary>${body}</details></div>` : "");
  const stages = run.stages
    .map((s) => `<tr><td>${escapeHtml(s.stage)}${s.attempt > 1 ? ` (attempt ${s.attempt})` : ""}</td><td class="n">${time(s.durationMs)}</td><td class="n">${s.costUsd ? money(s.costUsd) : "—"}</td></tr>`)
    .join("");
  return page(run.summary, `<p><a href="/">← All runs</a></p><h1>${escapeHtml(run.summary)}</h1>
<p>${badge(run.outcome)} <span class="muted">${escapeHtml(area(run.area))} · ${time(run.durationMs)} · ${money(run.costUsd)} · ${run.tokens.toLocaleString("en")} tokens · ${escapeHtml(run.id)}</span></p>
<div class="card"><strong>Ticket</strong><pre>${escapeHtml(ticket)}</pre></div>
<div class="card">${markdown(report.replace(/^# .*\r?\n/, "") || "No report yet.")}</div>
${fold("Time and cost per stage", stages && `<table><tr><th>Stage</th><th>Time</th><th>Cost</th></tr>${stages}</table>`)}
${fold("Plan", plan && markdown(plan))}
${fold("Test log (verify)", log && `<pre>${escapeHtml(log)}</pre>`, "log")}`);
}

export function dashboard(root: string) {
  return createServer(async (request, response) => {
    const send = (status: number, html: string) => {
      response.writeHead(status, {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      response.end(html);
    };
    // Only answer to local names, so a web page elsewhere cannot read the results through DNS tricks.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? "")) return send(403, page("Forbidden", "Local access only."));
    if (request.method !== "GET") return send(405, page("Not allowed", "This viewer is read-only."));
    try {
      const url = (request.url ?? "/").split("?")[0]!;
      const runs = await loadRuns(root);
      if (url === "/") return send(200, listPage(runs));
      const run = runs.find((candidate) => url === `/run/${encodeURIComponent(candidate.id)}`);
      return run ? send(200, await runPage(root, run)) : send(404, page("Not found", '<p>No such page. <a href="/">All runs</a></p>'));
    } catch (error) {
      console.error(error);
      return send(500, page("Error", "Could not read the run files; see the terminal."));
    }
  });
}

// Run only when started directly, not when a test imports this file.
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const port = Number(process.env.DASHBOARD_PORT) || 4000;
  dashboard(root)
    .on("error", (error: NodeJS.ErrnoException) => {
      console.error(error.code === "EADDRINUSE" ? `Port ${port} is in use. Set DASHBOARD_PORT to another one.` : error.message);
      process.exitCode = 1;
    })
    .listen(port, "127.0.0.1", () => console.log(`Results viewer: http://localhost:${port}`));
}

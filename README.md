# Software factory

A ticket goes in as plain text. Out comes a tested change to a demo industrial power-supply website, or a clear
explanation of why it cannot be done and what would be needed.

Everything outside the website is a local stand-in with invented data. Nothing is sent to real systems.

## Setup

You need:

- Node.js 22.18 or newer
- Git, with `user.name` and `user.email` set
- [Claude Code](https://claude.com/claude-code), installed and logged in with your own account

```bash
git clone https://github.com/nagutha3005/software-factory.git
cd software-factory
npm install
npm run verify
```

To look at the website: `npm run dev`, then open http://localhost:3000.

## Run a ticket

1. Write the ticket as plain text in `tickets/<name>.md`.
2. On the `main` branch, with everything else committed, run:

```bash
npm run factory -- tickets/<name>.md
```

3. Read `runs/<id>/report.md`. `runs/summary.md` lists all runs.

| File in `runs/<id>/` | Contents |
|---|---|
| `triage.json` | Area (01–10), summary, acceptance criteria, feasibility |
| `plan.md` | Implementation plan |
| `verify.log` | Output of every verify attempt |
| `report.md` | What was produced, how it was checked, what is open, assumptions |
| `metrics.json` | Time, cost and tokens per stage and in total |

The model is `sonnet`. To change it, put `FACTORY_MODEL=<model>` in `.env.local` (see `.env.example`).
Runs use your Claude usage.

## See the results in a browser

```bash
npm run dashboard
```

Then open http://localhost:4000. It lists every run with its outcome, time and cost, and shows each report,
ticket, plan and test log. It is read-only and reachable only from your own computer.

## Pipeline

```mermaid
flowchart TD
    T[Ticket] --> TR[Triage: area, criteria, feasible?]
    TR -->|not feasible| NF[Report: why and what is needed]
    TR -->|feasible| P[Plan]
    P --> I[Implement and write tests]
    I --> V{Runner: npm run verify<br>and criteria named in tests}
    V -->|fails, fewer than 3 attempts| I
    V -->|passes| R[Report]
    V -->|fails 3 times| F[Report: failed, code stays on its branch]
    R --> M[Merge into main]
    NF --> M
    F --> REC[Only report and metrics reach main]
```

Each stage is a separate headless `claude -p` call. Verification is run by the runner, not by an agent.

## Key decisions

- **The runner judges, not the agent.** It runs the checks itself and undoes agent changes to the factory,
  the npm scripts and the lint, type and test settings.
- **Least access per stage.** Only the implement stage can edit files or run commands. No connectors (MCP)
  are loaded.
- **Failures stay out of `main`.**

All decisions, assumptions and limits: [DECISIONS.md](DECISIONS.md).

**Safety:** this is not a sandbox. The implement stage can run `npm` and `npx`, and code started that way has
your user account's rights. Run untrusted tickets in a virtual machine or container.

## Results

Runs of our own tickets with the `sonnet` model. Cost is what Claude Code reported. Each report says how the
result was checked and what is open; [runs/summary.md](runs/summary.md) lists every run.

| Ticket | Area | Outcome | Attempts | Time | Cost (USD) | Notes |
|---|---|---|---|---|---|---|
| [000-smoke](tickets/000-smoke.md) ([report](runs/20261212-065021-000-smoke/report.md)) | 01 | done | 1 | 97 s | 0.18 | Footer. An earlier run also passed, but tried a refused shell command; the factory was fixed |
| [001-not-feasible](tickets/001-not-feasible.md) ([report](runs/20261212-070011-001-not-feasible/report.md)) | 05 | not feasible | 0 | 9 s | 0.03 | Refused: real email to real customers. Offers a local preview instead |
| [002-product-search](tickets/002-product-search.md) ([report](runs/20261212-071311-002-product-search/report.md)) | 04 | done | 1 | 157 s | 0.42 | Search with voltage and power filters |
| [003-quote-request](tickets/003-quote-request.md) ([report](runs/20261212-071554-003-quote-request/report.md)) | 05 | done | 1 | 202 s | 0.54 | Quote form with consent and routing. Routing table is invented and needs confirming |
| [004-datasheet-downloads](tickets/004-datasheet-downloads.md) ([report](runs/20261212-071922-004-datasheet-downloads/report.md)) | 07 | done | 1 | 208 s | 0.54 | Datasheet downloads with stable links |

## Scripts

| Command | Does |
|---|---|
| `npm run dev` / `build` / `start` | Run or build the website |
| `npm run lint` / `typecheck` / `test` | Single checks |
| `npm run verify` | Lint, typecheck, tests and build |
| `npm run test:e2e` | Browser test; skipped unless Playwright's Chromium is installed (`npx playwright install chromium`) |
| `npm run factory -- <ticket>` | Run a ticket |
| `npm run dashboard` | Read-only results viewer for `runs/` |

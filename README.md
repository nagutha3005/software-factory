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

To be filled in after the ticket runs.

| Ticket | Area | Outcome | Attempts | Time | Cost (USD) | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |

## Scripts

| Command | Does |
|---|---|
| `npm run dev` / `build` / `start` | Run or build the website |
| `npm run lint` / `typecheck` / `test` | Single checks |
| `npm run verify` | Lint, typecheck, tests and build |
| `npm run test:e2e` | Browser test; skipped unless Playwright's Chromium is installed (`npx playwright install chromium`) |
| `npm run factory -- <ticket>` | Run a ticket |

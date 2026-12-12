# Software factory

A ticket goes in as plain text. Out comes a tested change to a demo industrial power-supply website, or a clear
explanation of why it cannot be done and what would be needed.

Everything outside the website is a local stand-in with invented data. No real system is configured or connected.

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
2. On the `main` branch, run the command below. Everything must be committed, except other tickets waiting in
   `tickets/`: each run takes exactly one ticket and leaves the others alone.

```bash
npm run factory -- tickets/<name>.md
```

3. Read `runs/<id>/report.md`. `runs/summary.md` lists all runs.

| Outcome | Meaning | Exit code |
|---|---|---|
| done | Checks passed; merged into `main` | 0 |
| needs-review | Checks passed, but an existing test or a dependency changed. Not merged; the report gives the command to accept it | 2 |
| not-feasible | Nothing built; the report says why | 0 |
| failed | Not merged; the code stays on `ticket/<id>` | 1 |

If a run is interrupted, the repository stays on the `ticket/<id>` branch: commit or discard the changes there,
then `git switch main`.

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
    I --> V{Runner: npm run verify<br>and criteria tests executed}
    V -->|fails, fewer than 3 attempts| I
    V -->|passes| R[Report]
    V -->|passes, existing test<br>or dependency changed| H[Report: needs review]
    H --> REC
    V -->|fails 3 times| F[Report: failed, code stays on its branch]
    R --> M[Merge into main]
    NF --> M
    F --> REC[Only report and metrics reach main]
```

Each stage is a separate headless `claude -p` call. Verification is run by the runner, not by an agent.

## Key decisions

- **The runner judges, not the agent.** It runs the checks and the acceptance tests itself. Removing or weakening
  an existing test fails the run.
- **Protected files are checked after every step.** A change to the factory, settings, `.env` files, instruction
  files or `node_modules/` fails the run and is undone.
- **Least access per stage.** Only the implement stage can edit files or run commands. No connectors (MCP)
  are loaded.
- **Failures stay out of `main`.**

All decisions, assumptions and limits: [DECISIONS.md](DECISIONS.md).

**Safety:** this is not a sandbox. Claude's own tools are limited to the project, but `npm`, `npx` and the tests an
agent writes run with your account's rights: they can read other files, use the network and push with Git. Changes
to protected files are detected afterwards, not prevented. Run untrusted tickets in a virtual machine or container.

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
| [005-discontinued-label](tickets/005-discontinued-label.md) ([report](runs/20261212-093624-005-discontinued-label/report.md)) | 03 | done | 1 | 176 s | 0.23 | "Discontinued" label in the list and on the product page |
| [006-stock](tickets/006-stock.md) ([report](runs/20261212-113205-006-stock/report.md)) | 08 | done | 1 | 301 s | 0.45 | Stock status and delivery time per variant, no quantities |
| [007-about](tickets/007-about.md) ([report](runs/20261212-115651-007-about/report.md)) | 01 | done | 1 | 217 s | 0.25 | "About us" page and menu link. Company text needs approval |

### Tickets 005 to 007

Three tickets from different areas, run one at a time in this repository. For all three, the runner's
`npm run verify` passed on the first attempt. Afterwards the pages were also opened in a browser (headless
screenshots, desktop width).

| Ticket | Produced | How it was checked | Open |
|---|---|---|---|
| 005 | Label in English and German on discontinued products | One test per criterion (4); screenshots of the list and a product page | No label on the downloads page. No link to the successor product. The report wrongly says no stand-in is used: the label relies on the product data (PIM) stand-in. The detection was fixed after this run |
| 006 | "Availability" section on each product page, from the price and stock (ERP) stand-in | One test per criterion (6), including that the quantity never reaches the page; screenshots in both languages | Confirm that items in stock should show the same delivery time field as items out of stock. Calendar or working days is not said |
| 007 | `/en/about`, `/de/about` and a menu link | One test per criterion (4); screenshots in both languages | Company text is a placeholder to approve. The language switch leads to the home page, not the other About page. Narrow screens not checked |

Not covered for any of them: the Playwright browser test and phone-size layouts.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` / `build` / `start` | Run or build the website |
| `npm run lint` / `typecheck` / `test` | Single checks |
| `npm run verify` | Lint, typecheck, tests and build |
| `npm run test:e2e` | Browser test; skipped unless Playwright's Chromium is installed (`npx playwright install chromium`) |
| `npm run factory -- <ticket>` | Run a ticket |
| `npm run dashboard` | Read-only results viewer for `runs/` |

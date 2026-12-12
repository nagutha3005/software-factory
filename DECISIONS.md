# Decisions and assumptions

## Decisions

| Decision | Reason |
|---|---|
| Next.js App Router, TypeScript strict, Vitest | Common stack that agents know well, with fast automated checks |
| Locale in the URL (`/en`, `/de`), text in one typed file | No i18n library; a missing German text is a type error |
| JSON mocks behind async services | A real system can replace a service without changing pages |
| Writes go to `.data/`, not `mocks/` | Running the app or tests leaves the repository clean |
| Runner in plain TypeScript, run directly by Node | No extra package; needs Node 22.18+ |
| One headless `claude -p` call per stage | Each stage gets only the context and tools it needs, and is measured separately |
| Prompt sent on standard input | Avoids command-length and quoting problems on Windows |
| `--permission-mode dontAsk`, explicit tool list | Anything not allowed is refused without a question (Claude Code still permits some harmless read-only commands) |
| `--strict-mcp-config` | No connectors, so a run cannot reach mail, chat or other accounts |
| `--setting-sources project` | A user's personal permission rules cannot widen the agent's access |
| Only sign-in entries of personal settings are passed on (`factory/signin.ts`) | Users who sign in with an API key helper, a model provider or a proxy still can; permissions and hooks are not copied |
| The runner adds "Local stand-ins used" to reports from the changed files | Fake systems are always named, without relying on the agent |
| Results viewer is a small separate server in `factory/`, read-only and local | Ticket changes to the website cannot break it; no extra package. Tickets are still started on the command line |
| Agent gets read-only git; the runner branches, commits and merges | Predictable history, and nothing is pushed |
| The runner runs `npm run verify` | A pass does not depend on what the agent says |
| `verify` also runs a production build | Catches errors that lint, typecheck and tests miss, at the cost of some time |
| Agent changes to the factory, npm scripts and check settings are undone | Stops a run from passing by weakening its own checks |
| Every criterion must be named (`AC1`, …) in a new test line | A cheap mechanical coverage check. It does not prove that the test is a good one |
| At most 3 implement attempts, each given the previous error log | Bounds time and cost |
| Failed runs are not merged | `main` stays working; the code is kept on `ticket/<id>` for inspection |
| Run records in `runs/` are committed | Results stay reviewable alongside the code they describe |

## Assumptions

- The ten areas are numbered in the order given: 01 pages, 02 content, 03 product data, 04 search / AI assistant,
  05 leads / CRM, 06 customer login, 07 documents, 08 prices / stock, 09 webshop, 10 ops / security.
- A ticket is "not feasible" only if it needs a real system, real data or credentials, a paid service, or sending
  something outside. If a stand-in can honestly show the behaviour, it is built.
- A ticket that needs an AI assistant gets a local stand-in, since paid services are excluded.
- One ticket runs at a time, started from `main`.
- All products, people and companies in the data are invented.

## Known limits

- **Not a sandbox.** `npm` and `npx` can run any code with the user's rights, including network access.
- Browser (Playwright) tests are not part of `verify`.
- Cost is what Claude Code reports; on a subscription it is an estimate, not a charge.
- Only leads and stock can be written through the services; the others are read-only.
- Time limits: 20 minutes per agent call and 15 minutes per verify.

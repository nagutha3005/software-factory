# Rules for working in this repository

A demo website of an industrial power-supply maker. Tickets change it. All outside systems are fake.

## Stack

Next.js 16 (App Router), React 19, TypeScript strict, ESLint, Vitest with Testing Library, Playwright (optional).
This Next.js version may differ from what you know: check `node_modules/next/dist/docs/` before using an
unfamiliar API.

## Layout

| Path | Contents |
|---|---|
| `app/[locale]/` | Pages, under `/en` and `/de` |
| `app/components/` | React components |
| `app/lib/i18n.ts` | Locales and all user-interface text |
| `app/lib/services/` | Local stand-ins: `pim` (products), `crm` (leads), `erp` (prices, stock), `auth`, `docs` |
| `mocks/` | Invented seed data behind the services (see `mocks/README.md`) |
| `tests/` | Vitest tests |
| `factory/`, `scripts/`, `runs/` | The factory itself and its records. Do not change them for a ticket. |

## Rules

1. **Mocks only.** Get data through `app/lib/services/`. Never call a real or paid service, never send anything
   outside (no email, webhooks or analytics), and load no external scripts, fonts or images.
   A system with no stand-in yet gets one in `app/lib/services/<name>.ts`, headed "LOCAL STAND-IN – replace
   with real system".
2. **No real data.** No real people, customers or credentials. Use `example.com` addresses.
3. **Stay within the ticket.** No unrelated refactoring, upgrades or features. Add a dependency only if the
   ticket cannot reasonably be done without it, and say so.
4. **Always add tests** in new files under `tests/`, one or more for every acceptance criterion, titled
   `AC1: ...`, `AC2: ...`, each asserting on the code. Do not delete, skip or weaken existing tests.
5. **Both languages.** Every user-facing text exists in English and German. Interface text goes in `i18n.ts`.
6. **Services are server-side.** Never import them into a `"use client"` component; only their types.
7. **Writes go to `.data/`** through `app/lib/services/store.ts`. Never edit `mocks/` from running code.
   Changing seed data for a ticket is fine; keep `tests/services.test.ts` integrity checks passing.
8. **Security.** Validate input on the server, escape output, check `access` before showing customer
   documents, and never expose password hashes.

## Checking

`npm run verify` runs lint, typecheck, tests and a production build. It must pass.

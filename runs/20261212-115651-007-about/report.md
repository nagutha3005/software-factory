# Add an English and German "About us" page with a short company text and link it in the top menu.

**Outcome: done** (area 01)

## What was produced

- **New "About us" page** at `/en/about` and `/de/about`. It shows the heading "About us" or "Über uns" with a short company text below it.
- **Top menu link** in both languages, placed after "Downloads" and before "Request a quote".
- **Company text now on the page:**
  - English: "Puls Group makes industrial power supplies for demanding environments. Our range includes DIN rail units for single-phase and three-phase mains."
  - German: "Die Puls Group stellt industrielle Stromversorgungen für anspruchsvolle Umgebungen her. Unser Sortiment umfasst Hutschienengeräte für einphasige und dreiphasige Netze."
- **Tests:** `tests/about.test.tsx` has one test for each of AC1 to AC4.
- **Check result:** `npm run verify` (lint, typecheck, tests and production build) passed on the first of 3 attempts.

The page is in `app/[locale]/about/page.tsx`. The menu entry is in `app/components/Header.tsx` and the texts are in `app/lib/i18n.ts`. The ticket is filed as `tickets/007-about.md`.

## What is open

- **Please approve or replace the company text.** The ticket did not supply any, so this wording is a placeholder. Please check the German version too.
- **No visual check is recorded.** I have not seen the page or the wider menu in a browser, including on a narrow screen.
- **Language switching leads to the home page.** Choosing "DE" or "EN" on the About page opens that language's home page, not the other About page. The header already worked this way, and this ticket did not change it.

## Assumptions

- A short, general text is enough. It leaves out facts such as founding year, headcount and locations.
- "Top menu" means the header's main navigation. No About link was added to the footer or the home page as part of this ticket.
- The position of the menu link was our choice, as the ticket did not specify one.
- "About us" / "Über uns" serves as both the menu label and the page heading.

## Local stand-ins used

- None: the changed code does not read or write product, lead, price, stock, login or document data.

## Acceptance criteria

- AC1: The About page rendered for locale 'en' (route /en/about) shows the heading "About us" and a short, non-empty company text in English.
- AC2: The About page rendered for locale 'de' (route /de/about) shows the heading "Über uns" and a short, non-empty company text in German that differs from the English text.
- AC3: The header's main navigation for locale 'en' contains a link labelled "About us" with href /en/about.
- AC4: The header's main navigation for locale 'de' contains a link labelled "Über uns" with href /de/about.

## Acceptance verification

- AC1: test passed; whether it proves the criterion needs manual review. About us AC1: shows the English heading and company text (tests/about.test.tsx)
- AC2: test passed; whether it proves the criterion needs manual review. About us AC2: shows the German heading and company text (tests/about.test.tsx)
- AC3: test passed; whether it proves the criterion needs manual review. About us AC3: links the English page in the main navigation (tests/about.test.tsx)
- AC4: test passed; whether it proves the criterion needs manual review. About us AC4: links the German page in the main navigation (tests/about.test.tsx)

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
A	app/[locale]/about/page.tsx
M	app/components/Header.tsx
M	app/lib/i18n.ts
A	tests/about.test.tsx
A	tickets/007-about.md
```

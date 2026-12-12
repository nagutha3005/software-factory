# Add a shared footer showing the company name "Example Power Supplies" to every page, in English and German.

**Outcome: done** (area 01)

## What was produced

Pages under `/en` and `/de` now have a footer showing "Example Power Supplies".

- **Footer:** the new `app/components/Footer.tsx` takes the name from the existing `siteName` text in `app/lib/i18n.ts`, which is the same in English and German.
- **Placement:** `app/[locale]/layout.tsx` renders the footer after the main content.
- **Styling:** `app/globals.css` adds a thin divider line and some spacing above the footer.
- **Tests:** `tests/footer.test.tsx` covers AC1, AC2 and AC3, with AC3 checked for both languages.

According to the runner, `npm run verify` passed on attempt 1 of 3, and every criterion is named in a new test.

## What is open

- **Appearance:** I did not view the footer in a browser. The AC3 test checks the layout's structure (footer after main content, correct language) without displaying a full page.
- **Error pages:** addresses that match no page, such as an unknown language or a mistyped path, will likely show Next.js's built-in "not found" page without the footer. I did not check this in a running site. If "every page" should include these, that needs a follow-up ticket.

## Assumptions

- "Every page" means the site's own pages under `/en` and `/de`, not the built-in error pages.
- The footer contains only the company name, with no links, copyright symbol or year. The header already shows the same name, so it appears at both the top and bottom of each page.
- The company name is not translated.
- The divider line and spacing are considered part of adding a footer.

## Acceptance criteria

- AC1: A Footer component rendered with locale "en" shows a footer element (contentinfo landmark) containing the text "Example Power Supplies".
- AC2: A Footer component rendered with locale "de" shows a footer element (contentinfo landmark) containing the text "Example Power Supplies".
- AC3: The locale layout (app/[locale]/layout.tsx), which wraps every page, renders the Footer after the main content for both "en" and "de".

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner. Every criterion is named in a new test.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
M	app/[locale]/layout.tsx
A	app/components/Footer.tsx
M	app/globals.css
A	tests/footer.test.tsx
```

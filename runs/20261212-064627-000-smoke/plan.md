# Plan: footer on every page

## Files

| File | Change |
|---|---|
| `app/components/Footer.tsx` (new) | Server component modelled on `Header`: `Footer({ locale }: { locale: Locale })` returns `<footer>{getDictionary(locale).siteName}</footer>`. |
| `app/[locale]/layout.tsx` | Import `Footer` and render `<Footer locale={locale} />` directly after `<main>{children}</main>`, inside `<body>`. |
| `app/globals.css` | Add one rule to match the header, e.g. `footer { border-top: 1px solid #ccc; margin-top: 2rem; padding-top: 0.75rem; }`. |
| `tests/footer.test.tsx` (new) | The tests below. Existing tests stay unchanged. |

## Approach

- Reuse the existing `siteName` key in `app/lib/i18n.ts`. It already holds "Example Power Supplies" for both `en` and `de`, so `i18n.ts` needs no change.
- Keep the footer a direct child of `<body>`, outside `<main>`, so it has the `contentinfo` landmark role.
- The locale layout wraps every page, so no page file needs changing.
- No services, mock data or new dependencies are needed.

## Tests

The header also shows the company name, so each assertion checks the text inside the footer, not anywhere on the page. Call `cleanup` after each test, as `tests/components.test.tsx` does.

- **AC1:** `AC1: ...` renders `<Footer locale="en" />`. It checks that `getByRole("contentinfo")` is a `FOOTER` element and that its text contains "Example Power Supplies". It also checks that the text contains `getDictionary("en").siteName`.
- **AC2:** `AC2: ...` does the same for `locale="de"`.
- **AC3:** `AC3: ...` runs for both `en` and `de`:
  1. Call `await LocaleLayout({ children: <p>page content</p>, params: Promise.resolve({ locale }) })`.
  2. Turn the result into a string with `renderToStaticMarkup` from `react-dom/server`. This avoids mounting `<html>` inside a test container.
  3. Parse the string with `DOMParser`.
  4. Check that `<html lang>` matches the locale and that `body > main + footer` exists.
  5. Check that the footer contains "Example Power Supplies".

Finish with `npm run verify`, which must pass.

## Assumptions

- "Every page" means every page under `/en` and `/de`, which are all the pages found in `app/`.
- The company name is the same in both languages.
- The footer shows only the name, with no copyright line, year or links.
- The small CSS rule is presentation only and can be dropped if no styling is wanted.
- The test for AC1 cannot tell a dictionary lookup from a hard-coded string, because both give the same text. The "taken from the i18n dictionary" requirement is met by the implementation using `siteName` and can be confirmed in code review.

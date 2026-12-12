# Plan: add a footer with the company name to every page

## Files

| File | Change |
|---|---|
| `app/components/Footer.tsx` | **New.** A server-compatible component, built like `Header.tsx`. |
| `app/[locale]/layout.tsx` | Import `Footer` and render `<Footer locale={locale} />` right after `<main>`. |
| `app/globals.css` | Add one `footer` rule that mirrors the header's divider: `footer { border-top: 1px solid #ccc; margin-top: 2rem; padding-top: 0.75rem; }` |
| `tests/footer.test.tsx` | **New.** Tests for AC1–AC3. |

## Approach

```tsx
import { getDictionary, type Locale } from "@/app/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  return <footer>{getDictionary(locale).siteName}</footer>;
}
```

- **Text:** reuse the existing `siteName` key. It is already "Example Power Supplies" in both `en` and `de`, so `i18n.ts` doesn't change.
- **Landmark:** place `<footer>` as a direct child of `<body>`, outside `<main>`, so it is exposed as `contentinfo`.
- **Coverage:** every current page is under `app/[locale]/`, so changing the layout covers all of them.

No services, mock data or new dependencies are needed.

## Tests (`tests/footer.test.tsx`)

Call `cleanup` after each test, as `tests/components.test.tsx` does.

- **`AC1: ...`**: render `<Footer locale="en" />` and check that `screen.getByRole("contentinfo")` is a `FOOTER` element whose text contains "Example Power Supplies".
- **`AC2: ...`**: the same check with `locale="de"`.
- **`AC3: ...`**, for both `en` and `de`:
  - Await `LocaleLayout({ children, params: Promise.resolve({ locale }) })` and inspect the returned element tree without mounting it, because `<html>` and `<body>` can't be mounted inside the test container.
  - Find the `body` element's children. Check that `Footer` comes after `main` and receives the same `locale`.

Finish by running `npm run verify`, which must pass.

## Assumptions

- "Every page" means all pages under `/en` and `/de`. Next.js's built-in not-found page for invalid locales is not included.
- The footer shows only the company name, with no links, copyright symbol or year.
- The company name is the same in both languages.
- The small CSS rule counts as part of adding a footer.

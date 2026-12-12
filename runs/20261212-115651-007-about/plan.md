# Plan: "About us" page and top menu link (ticket 007)

## Files

| File | Change |
|---|---|
| `app/lib/i18n.ts` | Add two keys to `en`, and the same two to `de`: `aboutUs` and `aboutText` |
| `app/[locale]/about/page.tsx` | New page |
| `app/components/Header.tsx` | Add one entry to the `NavLinks` list |
| `tests/about.test.tsx` | New tests |

## Approach

1. **Text (`i18n.ts`)**: `aboutUs` serves as both the page heading and the menu label.

   | Key | English | German |
   |---|---|---|
   | `aboutUs` | About us | Über uns |
   | `aboutText` | Puls Group makes industrial power supplies for demanding environments. Our range includes DIN rail units for single-phase and three-phase mains. | Die Puls Group stellt industrielle Stromversorgungen für anspruchsvolle Umgebungen her. Unser Sortiment umfasst Hutschienengeräte für einphasige und dreiphasige Netze. |

2. **Page (`app/[locale]/about/page.tsx`)**: follow the pattern of the Downloads page.
   - Await `params`, and call `notFound()` if `isLocale(locale)` is false.
   - Render `<PageHero title={t.aboutUs} />`, then `<div className="wrap page-body"><p>{t.aboutText}</p></div>`.
   - The page needs no services, mock data, new CSS or `force-dynamic`. The locale layout already generates both locales.
   - Check `node_modules/next/dist/docs/` only if an unfamiliar Next.js API turns out to be needed.

3. **Menu (`Header.tsx`)**: add `{ href: `/${locale}/about`, label: t.aboutUs }` after Downloads and before "Request a quote". `NavLinks` already marks the current page with `aria-current`.

## Tests (`tests/about.test.tsx`)

Render the page with `render(await AboutPage({ params: Promise.resolve({ locale }) }))`, as `tests/home-page.test.tsx` does. Render the header with `<Header locale={locale} />`. Call `cleanup` after each test.

- **AC1:** for `en`, the level-1 heading is exactly "About us", and the English company text is non-empty and shown on the page.
- **AC2:** for `de`, the level-1 heading is exactly "Über uns", and the German company text is non-empty, shown on the page and different from the English `aboutText`.
- **AC3:** within the navigation named "Main", the link "About us" has href `/en/about`.
- **AC4:** within the navigation named "Hauptnavigation", the link "Über uns" has href `/de/about`.

Then run `npm run verify` (lint, typecheck, tests, production build). The build also confirms that the `/en/about` and `/de/about` routes exist.

## Assumptions

- The ticket gives no company text, so the wording above is a placeholder based on what the site already says. It adds no invented facts such as a founding year, headcount or locations.
- The menu link goes before "Request a quote"; the ticket does not specify a position.
- "Top menu" means the header's main navigation. The footer, home page and language switcher stay as they are.

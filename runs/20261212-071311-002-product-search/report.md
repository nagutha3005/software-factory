# Add text search to the product list, with filters for output voltage and output power.

**Outcome: done** (area 04)

## What was produced

The product list at `/en/products` and `/de/products` now has a search form with a search term, an output voltage dropdown, minimum and maximum power in watts, and a search button. `npm run verify` (lint, typecheck, tests and production build) passed on the first of three attempts, and every criterion is named in a new test.

| Criterion | Result |
|---|---|
| AC1: search term | Matches the product name or the summary in the page's language, ignoring case and surrounding spaces. An empty term shows all products. |
| AC2: voltage filter | The choices come from the product data, currently DC 12 V, 24 V and 48 V. |
| AC3: power range | Minimum and maximum include the boundary values. An empty field sets no limit. |
| AC4: combined filters | A product must match every filter. If none does, "No products found." or "Keine Produkte gefunden." appears. |
| AC5: two languages | The new labels and messages are in English and German. |
| AC6: values in the URL | The server reads and checks them. Valid values stay in the form, and unknown voltages or non-numeric power values are ignored. |

Changes:
- **New:** `app/components/ProductSearch.tsx` (the form), `app/lib/productSearch.ts` (checking and filtering) and `tests/product-search.test.tsx`.
- **Changed:** the products page, `ProductList.tsx`, `i18n.ts` and `globals.css`.
- **Ticket file:** `tickets/002-product-search.md` was added.

No new files under `app/` run in the browser as client code; the form is a standard one that reloads the page with the values in the URL.

## What is open

- **Browser check:** I saw no evidence that the form was tried in a real browser. The tests render the page and check the form, but do not submit it, and they do not check the layout. Please try it once under `/en/products` and `/de/products`.
- **Browser validation messages:** the power fields are number fields, so the browser may block input such as a negative number and show its own message. That message follows the browser's language, which may differ from the page's language.

## Assumptions

- Results update when the form is submitted, not while you type.
- Discontinued and phase-out products remain searchable, as they were already listed.
- The whole search term is matched as one piece of text. There is no word splitting, fuzzy matching or umlaut transliteration (for example, "ae" does not find "ä").
- In the URL, negative numbers, comma decimals and exponent or hex notation are ignored.
- If the minimum is greater than the maximum, the values are not swapped, so no products are found.
- If a value appears twice in the URL, the first one counts.
- Voltage values such as "DC 24 V" look the same in both languages.
- A reset link, pagination and keeping the search when switching language were left out. The language switcher goes to the home page.

## Local stand-ins used

- Product data (PIM): invented products in JSON files.

## Acceptance criteria

- AC1: A search term entered on the product list returns only products whose name or summary in the current locale contains it, ignoring case and surrounding spaces; an empty term returns all products.
- AC2: The output voltage filter offers each distinct output voltage in the PIM data (currently DC 12 V, 24 V and 48 V), and selecting one returns only products with that voltage.
- AC3: A minimum and/or maximum output power in watts returns only products within that range, including the boundary values; an empty bound applies no limit.
- AC4: Search term, voltage and power filters combine so that only products matching all of them are shown, and a localized "no products found" message appears when none match.
- AC5: The search and filter labels, controls and messages are shown in English under /en and in German under /de.
- AC6: Search and filter values are read from the URL query and validated on the server: the controls keep the selected values, and unknown voltages or non-numeric power values are ignored without an error.

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner. Every criterion is named in a new test.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
M	app/[locale]/products/page.tsx
M	app/components/ProductList.tsx
A	app/components/ProductSearch.tsx
M	app/globals.css
M	app/lib/i18n.ts
A	app/lib/productSearch.ts
A	tests/product-search.test.tsx
A	tickets/002-product-search.md
```

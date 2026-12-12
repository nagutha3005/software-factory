# Show an English/German "discontinued" label on discontinued products in the product list and on the product page.

**Outcome: done** (area 03)

## What was produced

Discontinued products now carry a label reading **"Discontinued"** on English pages and **"Abgekündigt"** on German pages. Active and phase-out products have no label.

- **Product list:** the label sits next to the product name, outside the link (`app/components/ProductList.tsx`).
- **Product page:** the label sits directly below the product name (`app/components/ProductDetail.tsx`).
- **Text and style:** both wordings are in `app/lib/i18n.ts`, and `app/globals.css` adds a red bordered badge style.
- **Tests:** `tests/discontinued-label.test.tsx` has one test for each of AC1 to AC4.
- **Ticket record:** `tickets/005-discontinued-label.md` was also added.

In the current demo data, one product is marked discontinued: **EX 100.24**.

`npm run verify` (lint, typecheck, tests and production build) passed on the first of 3 attempts.

## What is open

- **Appearance:** I have not viewed the pages in a browser. The tests check that the text is there, not how the badge looks.
- **Downloads page:** it also shows product names, and this change adds no label there. If you want it there too, that would be a small follow-up.
- **Successor product:** the data names EX 120.24 as the successor to EX 100.24, but the label does not mention or link to it. The ticket did not ask for this.

## Assumptions

- "No longer sold" means products with the lifecycle status "discontinued". Phase-out products count as still sold.
- "Abgekündigt" is the German term you want.
- Discontinued products should stay listed and searchable, with only the label added.
- "The product list and the product page" does not include the downloads page.

## Local stand-ins used

- None: the changed code does not read or write product, lead, price, stock, login or document data.

## Acceptance criteria

- AC1: ProductList shows a "discontinued" label inside the list item of each product whose lifecycle is "discontinued".
- AC2: ProductDetail shows the "discontinued" label for a product whose lifecycle is "discontinued".
- AC3: Neither ProductList nor ProductDetail shows the label for products whose lifecycle is "active" or "phaseout".
- AC4: With locale "de", both ProductList and ProductDetail show the German label text from i18n.ts instead of the English one.

## Acceptance verification

- AC1: test passed; whether it proves the criterion needs manual review. discontinued label AC1: ProductList labels each discontinued product inside its list item (tests/discontinued-label.test.tsx)
- AC2: test passed; whether it proves the criterion needs manual review. discontinued label AC2: ProductDetail labels a discontinued product (tests/discontinued-label.test.tsx)
- AC3: test passed; whether it proves the criterion needs manual review. discontinued label AC3: active and phaseout products have no label (tests/discontinued-label.test.tsx)
- AC4: test passed; whether it proves the criterion needs manual review. discontinued label AC4: ProductList and ProductDetail show the German label (tests/discontinued-label.test.tsx)

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
M	app/components/ProductDetail.tsx
M	app/components/ProductList.tsx
M	app/globals.css
M	app/lib/i18n.ts
A	tests/discontinued-label.test.tsx
A	tickets/005-discontinued-label.md
```

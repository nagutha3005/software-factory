# Show in-stock status and delivery time in days for each variant on the product page, in English and German, without showing quantities.

**Outcome: done** (area 08)

## What was produced

Each product page, in English and German, now has an **Availability** ("Verfügbarkeit") section. For every variant it shows:

- the variant name and SKU ("Artikelnummer" in German)
- "In stock" / "Auf Lager" or "Out of stock" / "Nicht auf Lager"
- the delivery time in days, when the stock system (a local stand-in) has one above 0

The exact stock quantity is not shown, and it is not passed to the component that draws the page.

**Changes:**
- `app/lib/availability.ts` (new) turns stock records into in-stock status and delivery days.
- `app/components/ProductDetail.tsx` shows the new section.
- `app/[locale]/products/[slug]/page.tsx` loads the data.
- `app/lib/i18n.ts` holds the English and German texts.
- `app/globals.css` adds spacing below the section.
- `tests/variant-availability.test.tsx` (new) has one test for each of AC1 to AC6.
- `tickets/006-stock.md` was also added.

Product pages are now built on each request rather than once in advance, so stock changes appear on the next page load.

`npm run verify` passed on the first of 3 attempts. The log shows 124 tests passing in 17 files, and the product page listed as dynamic.

## What is open

- **Delivery time for in-stock items:** in-stock variants show the same lead time field as out-of-stock ones. If items in stock ship faster than that figure says, the page will overstate their delivery time. Please confirm this is what you want.
- **Visual check:** I did not view the page in a browser, so the layout has not been checked by eye.
- **One-day wording:** there is separate text for "1 day" / "1 Tag", but the new tests do not specifically check it.

## Assumptions

- A variant with a lead time of 0 shows no delivery time, even if it is in stock.
- A variant with no stock record shows as out of stock with no delivery time.
- The text says "days" / "Tage" without saying whether they are calendar or working days.
- Discontinued products still list their variants under the same rules.
- Availability appears only on the product page, not in the product list or search.

## Local stand-ins used

- ERP: prices and stock are invented figures in local files.
- Product data (PIM): invented products in JSON files.

## Acceptance criteria

- AC1: The product page lists every variant of the product with its label in the page's language and its SKU, each with its own availability status.
- AC2: A variant with ERP quantity above 0 is shown as in stock, and a variant with quantity 0 is shown as out of stock.
- AC3: Each variant with a leadTimeDays value above 0 shows that number as its delivery time in days, including out-of-stock variants such as EX-960-24.
- AC4: A variant with quantity 0 and leadTimeDays 0 (such as the discontinued EX-100-24) is shown as out of stock with no delivery time, never as '0 days'.
- AC5: The exact stock quantity does not appear in the rendered product page or in the availability data passed to the component that renders it.
- AC6: The availability heading or labels, the in-stock and out-of-stock statuses and the delivery time in days appear in English on /en and in German on /de, with the interface text taken from app/lib/i18n.ts.

## Acceptance verification

- AC1: test passed; whether it proves the criterion needs manual review. variant availability AC1: lists every variant with its localised label, SKU and own status (tests/variant-availability.test.tsx)
- AC2: test passed; whether it proves the criterion needs manual review. variant availability AC2: shows in stock above quantity 0 and out of stock at 0 (tests/variant-availability.test.tsx)
- AC3: test passed; whether it proves the criterion needs manual review. variant availability AC3: shows each lead time above 0 as the delivery time, also when out of stock (tests/variant-availability.test.tsx)
- AC4: test passed; whether it proves the criterion needs manual review. variant availability AC4: shows no delivery time for a variant without stock and lead time (tests/variant-availability.test.tsx)
- AC5: test passed; whether it proves the criterion needs manual review. variant availability AC5: keeps the stock quantity out of the page and the component data (tests/variant-availability.test.tsx)
- AC6: test passed; whether it proves the criterion needs manual review. variant availability AC6: shows the availability texts in the language of the page (tests/variant-availability.test.tsx)

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
M	app/[locale]/products/[slug]/page.tsx
M	app/components/ProductDetail.tsx
M	app/globals.css
A	app/lib/availability.ts
M	app/lib/i18n.ts
A	tests/variant-availability.test.tsx
A	tickets/006-stock.md
```

## Commands the agent was refused

- Bash: git grep -n -A12 -E "^\.card|^\.specs|^\.badge|^\.page-body" -- app/globals.css

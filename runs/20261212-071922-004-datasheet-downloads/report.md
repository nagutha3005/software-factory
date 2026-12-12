# Add an English and German datasheet download page with one stable link per product and language that always serves the latest datasheet version.

**Outcome: done** (area 07)

## What was produced

- **Download page** at `/en/downloads` and `/de/downloads`, with a "Downloads" link added to the header navigation. It lists each product that has a public datasheet, with links only for the datasheet languages that exist. In the current demo data, all listed products have English and German datasheets.
- **Stable links** of the form `/datasheets/{product}/{language}`, for example `/datasheets/ex-120-24/en`. Each request picks the highest version number and downloads it as a text file named like `ex-120-24-datasheet-en.txt`. The response tells browsers not to store it.
- **Only public datasheets** are listed or served. Manuals and customer-only documents are excluded. An unknown product, an unsupported language or a missing datasheet gives a "404 not found".
- **Version numbers:** documents now have a `version` field, and every existing entry in `mocks/documents/index.json` is set to 1.
- **Tests:** there are new tests for AC1 to AC6 in `tests/datasheets.test.tsx`, and the data check in `tests/services.test.ts` now also checks version numbers and duplicates.

`npm run verify` (lint, typecheck, tests and production build) passed on the first of 3 attempts.

## What is open

- **Real documents:** the document system is still a local stand-in, and the datasheets are invented `.txt` files, not PDFs. Connecting the real system is still to be done.
- **Publishing a new version:** there is no upload screen. You add the text file to `mocks/documents/files/` and an entry to `mocks/documents/index.json` with a new unique `id` and a higher `version`.
- **Trying an update yourself:** the demo data contains only version 1, so you will not see a link change content unless you add a newer version. The tests simulate this.
- **Browser check:** the new tests render the page and call the download code directly. I have not seen the page or a download tried in a running browser.

## Assumptions

- Versions are whole numbers (1, 2, 10), not dotted numbers such as "1.10".
- The datasheet languages are the site's two languages, English and German.
- The download page and datasheets need no sign-in.
- The stored text file is what gets downloaded; no PDF is generated.
- The links have no `/en` or `/de` prefix, because the datasheet language is already at the end of the link.
- The header navigation link was not in your acceptance criteria. It was added so that visitors can find the page.

## Local stand-ins used

- Documents: invented placeholder files.
- Product data (PIM): invented products in JSON files.

## Acceptance criteria

- AC1: The download page under /en and /de lists every product that has a public datasheet, showing the product name and links to its available datasheet languages, with all interface text in the page's language.
- AC2: Each datasheet link URL is built only from the product slug and language, with no version number, document id or file name, so it stays the same when a new version is added.
- AC3: Requesting a stable link returns the text of the highest-version datasheet for that product and language as a file download. Versions are compared numerically, and the order of entries in the document index does not matter.
- AC4: After a newer datasheet version is added to the document data, the same unchanged URL returns the new version's content.
- AC5: A request for an unknown product, an unsupported language or a product without a datasheet in that language returns 404.
- AC6: Only documents of type datasheet with access "public" are listed or served, so manuals and customer-only documents are never returned, even if they have a higher version.

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner. Every criterion is named in a new test.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
A	app/[locale]/downloads/page.tsx
M	app/components/Header.tsx
A	app/datasheets/[slug]/[language]/route.ts
M	app/lib/i18n.ts
M	app/lib/services/docs.ts
M	mocks/documents/index.json
A	tests/datasheets.test.tsx
M	tests/services.test.ts
A	tickets/004-datasheet-downloads.md
```

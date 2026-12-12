# Plan: Datasheet download page with stable links

## Approach
- **Stable link:** `/datasheets/{slug}/{language}`, for example `/datasheets/ex-120-24/en`. A route handler picks the latest public datasheet on every request.
- **Version field:** documents have no version today, so add `version: number` (a positive integer) to the data and the type.
- **One selection rule:** the page and the route both use it, so they cannot disagree. A document qualifies if `type === "datasheet"` and `access === "public"`. These are filtered first, then the highest `version` wins.

## Files

| File | Change |
|---|---|
| `app/lib/services/docs.ts` | Add `version` to `ProductDocument`. Add `latestPublicDatasheet(slug, language)`, which applies the rule above and compares with `b.version - a.version`. |
| `mocks/documents/index.json` | Add `"version": 1` to every entry. |
| `app/datasheets/[slug]/[language]/route.ts` (new) | `GET` handler for the download, described below. |
| `app/[locale]/downloads/page.tsx` (new) | Download page, described below. |
| `app/lib/i18n.ts` | Add English and German text: `downloads`, `downloadsIntro`, `datasheet`, `languageNames` (`en`, `de`) and `noDatasheets`. |
| `app/components/Header.tsx` | Add a navigation link to `/{locale}/downloads`. |
| `tests/datasheets.test.tsx` (new) | Tests for AC1–AC6. |
| `tests/services.test.ts` | Extend the integrity check: every `version` is a positive integer, and each combination of product, type, language and version is unique. |

### Route handler
1. Await `params`. Check the language with `isLocale` and the product with `findProduct`.
2. Get the document from `latestPublicDatasheet` and its text from `readDocument`.
3. If any step fails, return status 404 with an empty body.
4. On success, return the text with these headers:
   - `Content-Type: text/plain; charset=utf-8`
   - `Content-Disposition: attachment; filename="{slug}-datasheet-{language}.txt"`
   - `Cache-Control: no-store`, so a cached old version is not served

The route must not be cached or prerendered. Check the route handler and `dynamic` docs in `node_modules/next/dist/docs/` first.

### Download page
- List the products from `listProducts()` that have at least one public datasheet, with the product name.
- For each, show a link only for the languages that exist, labelled like "Datasheet (German)" or "Datenblatt (Englisch)".
- Use plain `<a>` elements, not `next/link`, so downloads are not prefetched.
- Set `export const dynamic = "force-dynamic"`. Otherwise the page could be built once and miss later changes to the document data.
- Show `noDatasheets` if the list is empty.

## Tests
The tests run in the Node or jsdom environment as needed. They call the route's `GET` directly and render the awaited page component. A temporary `DATA_DIR` holds a modified `documents/index.json`, as in `services.test.ts`, so `mocks/` is never edited.

Document text is always read from `mocks/documents/files/`. Test entries for "new versions" therefore point at other existing files, whose text is clearly different.

| Test | What it checks |
|---|---|
| **AC1** | Under `en` and `de`, every product with a public datasheet appears with its name and language links, and the headings and labels are in that language. With a modified index, a product without a public datasheet is left out and a product with one language gets only that link. |
| **AC2** | Every `href` equals `/datasheets/{slug}/{language}`. The set of `href`s is unchanged after a higher version with a new id and file is added. |
| **AC3** | With versions 9, 10 and 2 in shuffled order, the response is version 10's text. Status is 200 and the attachment headers are set. |
| **AC4** | Request a URL, add a higher version to the index, then request the same URL again. The content changes to the new version's. |
| **AC5** | An unknown slug, language `fr`, and a product missing that language's datasheet each return 404. An unknown slug that has a document entry also returns 404. |
| **AC6** | A version 99 manual (public and customer) and a version 99 customer-only datasheet are never served. A product with only such documents is not listed and returns 404. |

Finish with `npm run verify`.

## Assumptions
- A version is a whole number (1, 2, 10), not a dotted string such as "1.10".
- "Available datasheet languages" means the site's two locales, `en` and `de`.
- The page is public and needs no sign-in.
- The download is the stored `.txt` file. No PDF is generated.
- The stable link has no locale prefix, because the language is already part of the path.
- The navigation link is not in the acceptance criteria, but is included so that visitors can find the page.
- No new seed datasheet versions and no new dependencies are needed.

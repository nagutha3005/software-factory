# Plan: "Discontinued" label in product list and product page

## Files

| File | Change |
|---|---|
| `app/lib/i18n.ts` | Add `discontinued: "Discontinued"` to `en` and `discontinued: "Abgekündigt"` to `de`. |
| `app/components/ProductList.tsx` | Show the label inside the `<li>` when `product.lifecycle === "discontinued"`. |
| `app/components/ProductDetail.tsx` | Show the same label below the `<h1>` under the same condition. |
| `app/globals.css` | Add a small `.badge` style so the text reads as a label. |
| `tests/discontinued-label.test.tsx` (new) | Tests for AC1 to AC4. |

## Approach

- In both components, render `<span className="badge">{t.discontinued}</span>` only when the lifecycle is exactly `"discontinued"`. Keep it outside the product link so the link's accessible name stays the product name, which the existing test relies on.
- In `ProductList`, add `const t = getDictionary(locale);`.
- A shared badge component isn't needed for a one-line element.
- `Product.lifecycle` already exists in `app/lib/services/pim.ts`, and `mocks/pim/products.json` has active, phaseout and discontinued products. No service or seed data changes are needed.

## Tests

The tests render the components with the products from `mocks/pim/products.json`, as `tests/components.test.tsx` does. Each test first checks that the products it needs exist, so it can't pass with nothing to check.

- **AC1:** Render `ProductList` with `en` and all products. For each discontinued product, find its `<li>` through the product link and assert that "Discontinued" is inside it.
- **AC2:** Render `ProductDetail` with a discontinued product and assert that "Discontinued" is shown.
- **AC3:** In the list, assert that the `<li>` of each active and phaseout product has no label. Render `ProductDetail` for every such product and assert the same.
- **AC4:** Render both components with `de` and a discontinued product. Assert that `getDictionary("de").discontinued` is shown, that it differs from the English text, and that "Discontinued" is absent.

Run `npm run verify` afterwards.

## Assumptions

- The label text is "Discontinued" in English and "Abgekündigt" (the usual industry term) in German.
- "No longer sold" means `lifecycle === "discontinued"`. Phaseout products get no label, as AC3 requires.
- Discontinued products stay listed and searchable, and nothing else about them changes (for example, quote requests).
- Other places where products may appear, such as the downloads page, are out of scope.

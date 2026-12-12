# Plan: show stock status and delivery time per variant

## Files

| File | Change |
|---|---|
| `app/lib/availability.ts` (new) | Server-side helper that turns ERP stock into quantity-free availability data |
| `app/components/ProductDetail.tsx` | Add an availability section listing the variants |
| `app/[locale]/products/[slug]/page.tsx` | Load availability, pass it to `ProductDetail`, render per request |
| `app/lib/i18n.ts` | Add English and German text |
| `app/globals.css` | Small style for the variant list, only if the existing `.card` styles are not enough |
| `tests/variant-availability.test.tsx` (new) | Tests for AC1–AC6 |

No new dependencies, no seed data changes, and no changes to the `erp` or `pim` services.

## Approach

1. **Helper** (`app/lib/availability.ts`):
   - Export the type `VariantAvailability = { sku: string; inStock: boolean; deliveryDays: number | null }`.
   - Export `getAvailability(product)`, which calls `getStock(sku)` for each variant.
   - Set `inStock` to `quantity > 0`.
   - Set `deliveryDays` to `leadTimeDays` if it is above 0, otherwise `null`.
   - Build new objects rather than spreading the ERP record, so `quantity` never leaves the helper.

2. **Page:**
   - Call `getAvailability(product)` after the `notFound()` check and pass the result as `availability`.
   - Add `export const dynamic = "force-dynamic"`, as the downloads page does. Without it, stock would be frozen at build time and later `setStock` changes would not show.

3. **Component:**
   - Add an `availability` prop that defaults to an empty list, so the existing `ProductDetail` tests stay unchanged. The section is omitted when the list is empty.
   - Render an "Availability" heading and one list item per entry in `product.variants`.
   - Each item shows `label[locale]`, the SKU, the in-stock or out-of-stock status, and the delivery time when `deliveryDays` is not `null`.
   - Match availability to variants by SKU.
   - Import only the type from the helper.

4. **Text** (`i18n.ts`):

| Key | English | German |
|---|---|---|
| `availability` | Availability | Verfügbarkeit |
| `sku` | SKU | Artikelnummer |
| `inStock` | In stock | Auf Lager |
| `outOfStock` | Out of stock | Nicht auf Lager |
| `deliveryTimeOne` | Delivery time: 1 day | Lieferzeit: 1 Tag |
| `deliveryTime` | Delivery time: {days} days | Lieferzeit: {days} Tage |

## Tests

The tests render the result of awaiting `ProductPage({ params })`, with `DATA_DIR` set to a temporary directory. Assertions are scoped to each variant's list item.

| Test | What it asserts |
|---|---|
| `AC1` | For every product, on `en` and `de`, each variant has an item with its localised label, its SKU and exactly one status |
| `AC2` | A variant with quantity above 0 shows "In stock" and one with 0 shows "Out of stock". After `setStock(sku, 0)`, a new render shows the change |
| `AC3` | Every variant with `leadTimeDays > 0` shows that number, including `EX-960-24-ST` and `-CC` with 35 days |
| `AC4` | `EX-100-24-ST` and `-CC` show "Out of stock", with no delivery time text and no "0 days" or "0 Tage" |
| `AC5` | After setting distinctive quantities such as 7777 with `setStock`, the number is absent from the rendered HTML and from the serialised `availability` prop. Each entry has only the keys `sku`, `inStock` and `deliveryDays` |
| `AC6` | `/en` and `/de` show the heading, both statuses and the delivery time from `getDictionary`, with no English status text on `/de` |

Finish with `npm run verify`, and check in the build output that the product route is dynamic.

## Assumptions

- **In-stock delivery time:** in-stock variants also show `leadTimeDays` as the delivery time, because the ticket asks for it on every variant. No separate "ships immediately" rule applies.
- **Zero lead time:** any variant with `leadTimeDays` 0 shows no delivery time, even if it is in stock.
- **Missing ERP record:** the variant shows as out of stock with no delivery time. The existing integrity test means the seed data has no such case.
- **Days:** the ERP does not say whether these are calendar or working days, so the text just says "days" / "Tage".
- **Discontinued products:** they still list their variants, using the same rules.
- **Scope:** availability appears only on the product detail page, not in the product list or search.

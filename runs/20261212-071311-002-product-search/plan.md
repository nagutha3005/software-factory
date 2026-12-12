# Plan: product search with voltage and power filters

## Approach
Use a plain HTML `GET` form on `/[locale]/products`. The server page reads the URL query, validates it and filters the products from `listProducts()`. No client JavaScript, new dependency or mock data change is needed.

This Next.js version may differ from what you know, so check the docs in `node_modules/next/dist/docs/` for the page `searchParams` prop before coding. It is expected to be a Promise whose values are `string | string[] | undefined`.

## Files

**Add `app/lib/productSearch.ts`** (pure functions, only a type import from `pim`):
- `voltageOptions(products)`: the distinct `outputVoltage` values, sorted numerically (`localeCompare` with `numeric: true`).
- `parseSearch(query, voltages)`: returns `{ q, voltage?, min?, max? }`.
  - Query keys are `q`, `voltage`, `min` and `max`. If a key is repeated, the first value is used.
  - `q` is trimmed.
  - `voltage` is kept only if it exactly matches one of the options.
  - `min` and `max` are kept only if, after trimming, they are a plain non-negative decimal (`^\d+(\.\d+)?$`).
- `filterProducts(products, search, locale)`: all conditions are combined with AND.
  - The term is matched against `name` or `summary[locale]`, with both sides lowercased using `toLocaleLowerCase(locale)`.
  - Voltage must match exactly.
  - Power bounds are inclusive.

**Add `app/components/ProductSearch.tsx`** (server-compatible, no `"use client"`):
- A `<form role="search" method="get" action="/{locale}/products">` with:
  - a labelled text input `q`
  - a `<select name="voltage">` whose first option is "All voltages" (empty value)
  - number inputs `min` and `max` (`min="0"`, `step="any"`)
  - a submit button
- `defaultValue` comes from the parsed values, so ignored input shows as empty.
- The form gets a `key` built from the parsed values. Without it, following the header "Products" link from a filtered view could leave old values in the controls while the list shows every product.

**Change `app/[locale]/products/page.tsx`:** accept `searchParams`, then build the options, parse, filter, and render `ProductSearch` followed by `ProductList`.

**Change `app/components/ProductList.tsx`:** when the list is empty, show the localized "no products found" paragraph instead of an empty `<ul>`.

**Change `app/lib/i18n.ts`:** add these keys.

| Key | English | German |
|---|---|---|
| `searchForm` | Product search | Produktsuche |
| `searchTerm` | Search term | Suchbegriff |
| `allVoltages` | All voltages | Alle Spannungen |
| `minPower` | Minimum output power (W) | Minimale Ausgangsleistung (W) |
| `maxPower` | Maximum output power (W) | Maximale Ausgangsleistung (W) |
| `applySearch` | Search | Suchen |
| `noProducts` | No products found. | Keine Produkte gefunden. |

The existing `outputVoltage` key labels the select.

**Change `app/globals.css`** (optional, small): let the form controls wrap with a gap.

## Tests: add `tests/product-search.test.tsx`
Expected results come from `mocks/pim/products.json`. Page-level tests await `ProductsPage({ params, searchParams })` and render the result.

| Test | Checks |
|---|---|
| `AC1` | A name match and a summary match both work. Case and surrounding spaces are ignored. A German summary term matches under `de` but not `en`. An empty or whitespace-only term returns all six products. |
| `AC2` | The options are exactly DC 12 V, 24 V and 48 V, with no duplicates and in that order. Each one returns only its own products. A synthetic product with a new voltage adds an option. |
| `AC3` | Min only, max only and both together work. `min=120&max=480` includes both boundary products. Empty bounds apply no limit. |
| `AC4` | Term, voltage and power together return only the products matching all of them. A combination with no match shows the message in `en` and in `de`. |
| `AC5` | The form labels, the "All voltages" option, the button and the empty message are correct under both locales, checked through the page. |
| `AC6` | A valid query keeps all four control values. An unknown voltage, `min=abc`, `max=-5` and repeated keys cause no error. Ignored values leave the controls empty and apply no filter. |

The existing tests stay unchanged. Finish with `npm run verify`.

## Assumptions
- Search, filters and results apply when the form is submitted, not while typing.
- All lifecycle states, including discontinued products, stay searchable, because the list shows them today.
- The whole term is matched as one substring. There is no word splitting, fuzzy matching or umlaut transliteration.
- Negative numbers, exponent or hex notation and comma decimals in the URL are ignored like other invalid values.
- If `min` is greater than `max`, the range is applied as given and the "no products found" message appears.
- Voltage values such as "DC 24 V" are shown the same way in both languages.
- A separate "reset filters" link, pagination and keeping the query when switching language are out of scope. The language switcher already goes to the home page.

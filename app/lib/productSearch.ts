import type { Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export type SearchQuery = Record<string, string | string[] | undefined>;

export interface ProductSearchValues {
  q: string;
  voltage?: string;
  min?: number;
  max?: number;
}

export function voltageOptions(products: readonly Product[]): string[] {
  return [...new Set(products.map((product) => product.outputVoltage))].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
}

/** A repeated query key counts with its first value. */
function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function parsePower(value: string): number | undefined {
  const text = value.trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  const watts = Number(text);
  return Number.isFinite(watts) ? watts : undefined;
}

/** Validates the URL query. Invalid values are dropped. */
export function parseSearch(query: SearchQuery, voltages: readonly string[]): ProductSearchValues {
  const voltage = first(query.voltage);
  return {
    q: first(query.q).trim(),
    voltage: voltages.includes(voltage) ? voltage : undefined,
    min: parsePower(first(query.min)),
    max: parsePower(first(query.max)),
  };
}

export function filterProducts(
  products: readonly Product[],
  search: ProductSearchValues,
  locale: Locale,
): Product[] {
  const term = search.q.trim().toLocaleLowerCase(locale);
  const contains = (text: string) => text.toLocaleLowerCase(locale).includes(term);
  return products.filter(
    (product) =>
      (contains(product.name) || contains(product.summary[locale])) &&
      (search.voltage === undefined || product.outputVoltage === search.voltage) &&
      (search.min === undefined || product.outputPowerWatts >= search.min) &&
      (search.max === undefined || product.outputPowerWatts <= search.max),
  );
}

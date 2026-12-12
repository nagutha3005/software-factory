// LOCAL STAND-IN – replace with real system
// Product data (PIM): products, variants, lifecycle and accessories. Server-side only.
import type { Locale } from "@/app/lib/i18n";
import { readJson } from "./store";

export type Lifecycle = "active" | "phaseout" | "discontinued";

export interface Variant {
  sku: string;
  label: Record<Locale, string>;
}

export interface Product {
  slug: string;
  name: string;
  summary: Record<Locale, string>;
  inputVoltage: string;
  outputVoltage: string;
  outputPowerWatts: number;
  lifecycle: Lifecycle;
  /** Slug of the replacement product, if there is one. */
  successor?: string;
  variants: Variant[];
  /** Accessory ids. */
  accessories: string[];
}

export interface Accessory {
  id: string;
  name: Record<Locale, string>;
}

export function listProducts(): Promise<Product[]> {
  return readJson<Product[]>("pim/products.json");
}

export async function findProduct(slug: string): Promise<Product | undefined> {
  return (await listProducts()).find((product) => product.slug === slug);
}

export async function findVariant(sku: string): Promise<{ product: Product; variant: Variant } | undefined> {
  for (const product of await listProducts()) {
    const variant = product.variants.find((candidate) => candidate.sku === sku);
    if (variant) return { product, variant };
  }
  return undefined;
}

export function listAccessories(): Promise<Accessory[]> {
  return readJson<Accessory[]>("pim/accessories.json");
}

export async function getAccessoriesFor(slug: string): Promise<Accessory[]> {
  const ids = (await findProduct(slug))?.accessories ?? [];
  return (await listAccessories()).filter((accessory) => ids.includes(accessory.id));
}

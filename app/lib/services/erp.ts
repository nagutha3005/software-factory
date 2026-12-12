// LOCAL STAND-IN – replace with real system
// Prices and stock (ERP), keyed by variant SKU. Server-side only.
import { readJson, updateJson } from "./store";

export interface Price {
  sku: string;
  currency: "EUR";
  /** Net price in cents. */
  unitPriceCents: number;
}

export interface Stock {
  sku: string;
  quantity: number;
  leadTimeDays: number;
}

export async function getPrice(sku: string): Promise<Price | undefined> {
  return (await readJson<Price[]>("erp/prices.json")).find((price) => price.sku === sku);
}

export async function getStock(sku: string): Promise<Stock | undefined> {
  return (await readJson<Stock[]>("erp/stock.json")).find((stock) => stock.sku === sku);
}

export async function setStock(sku: string, quantity: number): Promise<void> {
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error("Quantity must be a whole number, 0 or more");
  await updateJson<Stock[]>("erp/stock.json", (all) => {
    if (!all.some((stock) => stock.sku === sku)) throw new Error(`Unknown SKU: ${sku}`);
    return all.map((stock) => (stock.sku === sku ? { ...stock, quantity } : stock));
  });
}

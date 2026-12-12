// Availability of a product's variants, without stock quantities. Server-side only.
import { getStock } from "@/app/lib/services/erp";
import type { Product } from "@/app/lib/services/pim";

export interface VariantAvailability {
  sku: string;
  inStock: boolean;
  /** Delivery time in days, or null if there is none. */
  deliveryDays: number | null;
}

export function getAvailability(product: Product): Promise<VariantAvailability[]> {
  return Promise.all(
    product.variants.map(async ({ sku }) => {
      const stock = await getStock(sku);
      // Build a new object so that the quantity never leaves the server.
      return {
        sku,
        inStock: (stock?.quantity ?? 0) > 0,
        deliveryDays: stock && stock.leadTimeDays > 0 ? stock.leadTimeDays : null,
      };
    }),
  );
}

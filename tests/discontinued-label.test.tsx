import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProductDetail } from "@/app/components/ProductDetail";
import { ProductList } from "@/app/components/ProductList";
import { getDictionary } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";
import seed from "@/mocks/pim/products.json";

afterEach(cleanup);

const products = seed as Product[];
const discontinued = products.filter((p) => p.lifecycle === "discontinued");
const sold = products.filter((p) => p.lifecycle === "active" || p.lifecycle === "phaseout");
const english = getDictionary("en").discontinued;
const german = getDictionary("de").discontinued;

function listItem(product: Product): HTMLElement {
  const item = screen.getByRole("link", { name: product.name }).closest("li");
  if (!item) throw new Error(`No list item for ${product.slug}`);
  return item;
}

describe("discontinued label", () => {
  it("AC1: ProductList labels each discontinued product inside its list item", () => {
    expect(discontinued.length).toBeGreaterThan(0);
    render(<ProductList locale="en" products={products} />);
    for (const product of discontinued) {
      expect(within(listItem(product)).getByText("Discontinued")).toBeTruthy();
    }
  });

  it("AC2: ProductDetail labels a discontinued product", () => {
    expect(discontinued.length).toBeGreaterThan(0);
    render(<ProductDetail locale="en" product={discontinued[0]!} />);
    expect(screen.getByText("Discontinued")).toBeTruthy();
  });

  it("AC3: active and phaseout products have no label", () => {
    expect(sold.some((p) => p.lifecycle === "active")).toBe(true);
    expect(sold.some((p) => p.lifecycle === "phaseout")).toBe(true);
    render(<ProductList locale="en" products={products} />);
    for (const product of sold) {
      expect(within(listItem(product)).queryByText(english)).toBeNull();
    }
    cleanup();
    for (const product of sold) {
      render(<ProductDetail locale="en" product={product} />);
      expect(screen.queryByText(english)).toBeNull();
      cleanup();
    }
  });

  it("AC4: ProductList and ProductDetail show the German label", () => {
    expect(discontinued.length).toBeGreaterThan(0);
    expect(german).not.toBe(english);
    const product = discontinued[0]!;

    render(<ProductList locale="de" products={[product]} />);
    expect(within(listItem(product)).getByText(german)).toBeTruthy();
    expect(screen.queryByText(english)).toBeNull();
    cleanup();

    render(<ProductDetail locale="de" product={product} />);
    expect(screen.getByText(german)).toBeTruthy();
    expect(screen.queryByText(english)).toBeNull();
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Header } from "@/app/components/Header";
import { ProductDetail } from "@/app/components/ProductDetail";
import { ProductList } from "@/app/components/ProductList";
import products from "@/mocks/pim/products.json";
import type { Product } from "@/app/lib/services/pim";

afterEach(cleanup);

describe("Header", () => {
  it("links to the product list in the current locale", () => {
    render(<Header locale="de" />);
    expect(screen.getByRole("link", { name: "Produkte" }).getAttribute("href")).toBe("/de/products");
  });
});

describe("ProductList", () => {
  it("links every product to its detail page", () => {
    render(<ProductList locale="en" products={products as Product[]} />);
    for (const product of products) {
      expect(screen.getByRole("link", { name: product.name }).getAttribute("href")).toBe(`/en/products/${product.slug}`);
    }
  });
});

describe("ProductDetail", () => {
  it("shows localised labels and technical values", () => {
    const product = products[0] as Product;
    render(<ProductDetail locale="de" product={product} />);
    expect(screen.getByText("Ausgangsleistung")).toBeTruthy();
    expect(screen.getByText(`${product.outputPowerWatts} W`)).toBeTruthy();
  });
});

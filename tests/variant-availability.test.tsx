// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ProductPage from "@/app/[locale]/products/[slug]/page";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";
import { getStock, setStock } from "@/app/lib/services/erp";
import { findProduct, listProducts, type Product } from "@/app/lib/services/pim";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "factory-data-"));
  process.env.DATA_DIR = dir;
});
afterEach(async () => {
  cleanup();
  delete process.env.DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

const page = (locale: Locale, slug: string) => ProductPage({ params: Promise.resolve({ locale, slug }) });

/** Renders the product page, replacing any page rendered before. */
async function show(locale: Locale, slug: string) {
  cleanup();
  return render(await page(locale, slug));
}

/** The list item of one variant on the rendered page. */
function variantItem(locale: Locale, sku: string): HTMLElement {
  const text = `${getDictionary(locale).sku}: ${sku}`;
  const item = screen.getByText((_, element) => element?.tagName === "P" && element.textContent === text).closest("li");
  if (!item) throw new Error(`No list item for ${sku}`);
  return item;
}

async function product(slug: string): Promise<Product> {
  const found = await findProduct(slug);
  if (!found) throw new Error(`No product ${slug}`);
  return found;
}

describe("variant availability", () => {
  it("AC1: lists every variant with its localised label, SKU and own status", async () => {
    for (const locale of locales) {
      const t = getDictionary(locale);
      for (const { slug, variants } of await listProducts()) {
        await show(locale, slug);
        expect(screen.getAllByRole("listitem")).toHaveLength(variants.length);
        for (const { sku, label } of variants) {
          const item = within(variantItem(locale, sku));
          expect(item.getByRole("heading", { name: label[locale] })).toBeTruthy();
          expect(item.queryAllByText((text) => text === t.inStock || text === t.outOfStock)).toHaveLength(1);
        }
      }
    }
  });

  it("AC2: shows in stock above quantity 0 and out of stock at 0", async () => {
    await show("en", "ex-120-24");
    expect(within(variantItem("en", "EX-120-24-ST")).getByText("In stock")).toBeTruthy();
    await show("en", "ex-960-24");
    expect(within(variantItem("en", "EX-960-24-ST")).getByText("Out of stock")).toBeTruthy();

    await setStock("EX-120-24-ST", 0);
    await show("en", "ex-120-24");
    expect(within(variantItem("en", "EX-120-24-ST")).getByText("Out of stock")).toBeTruthy();
    expect(within(variantItem("en", "EX-120-24-CC")).getByText("In stock")).toBeTruthy();
  });

  it("AC3: shows each lead time above 0 as the delivery time, also when out of stock", async () => {
    const checked: string[] = [];
    for (const { slug, variants } of await listProducts()) {
      await show("en", slug);
      for (const { sku } of variants) {
        const days = (await getStock(sku))?.leadTimeDays ?? 0;
        if (days === 0) continue;
        expect(within(variantItem("en", sku)).getByText(`Delivery time: ${days} days`)).toBeTruthy();
        checked.push(sku);
      }
    }
    expect(checked).toContain("EX-960-24-CC");

    await show("en", "ex-960-24");
    for (const sku of ["EX-960-24-ST", "EX-960-24-CC"]) {
      expect(within(variantItem("en", sku)).getByText("Delivery time: 35 days")).toBeTruthy();
    }
  });

  it("AC4: shows no delivery time for a variant without stock and lead time", async () => {
    for (const locale of locales) {
      const t = getDictionary(locale);
      const { container } = await show(locale, "ex-100-24");
      for (const sku of ["EX-100-24-ST", "EX-100-24-CC"]) {
        const item = variantItem(locale, sku);
        expect(within(item).getByText(t.outOfStock)).toBeTruthy();
        expect(item.textContent).not.toMatch(/Delivery time|Lieferzeit/);
      }
      expect(container.textContent).not.toMatch(/\b0 (days|Tage)/);
    }
  });

  it("AC5: keeps the stock quantity out of the page and the component data", async () => {
    await setStock("EX-120-24-ST", 7777);
    await setStock("EX-120-24-CC", 8888);
    for (const locale of locales) {
      const element = await page(locale, "ex-120-24");
      const { availability } = element.props;
      expect(availability).toHaveLength((await product("ex-120-24")).variants.length);
      for (const entry of availability ?? []) {
        expect(Object.keys(entry).sort()).toEqual(["deliveryDays", "inStock", "sku"]);
      }
      expect(JSON.stringify(element.props)).not.toMatch(/7777|8888|quantity/);

      cleanup();
      const { container } = render(element);
      expect(container.innerHTML).not.toMatch(/7777|8888/);
    }
  });

  it("AC6: shows the availability texts in the language of the page", async () => {
    for (const locale of locales) {
      const t = getDictionary(locale);
      await show(locale, "ex-120-24");
      expect(screen.getByRole("heading", { name: t.availability })).toBeTruthy();
      const item = within(variantItem(locale, "EX-120-24-ST"));
      expect(item.getByText(t.inStock)).toBeTruthy();
      expect(item.getByText(t.deliveryTime.replace("{days}", "5"))).toBeTruthy();

      await show(locale, "ex-960-24");
      expect(within(variantItem(locale, "EX-960-24-ST")).getByText(t.outOfStock)).toBeTruthy();
    }

    const { container } = await show("de", "ex-960-24");
    expect(screen.getByRole("heading", { name: "Verfügbarkeit" })).toBeTruthy();
    expect(within(variantItem("de", "EX-960-24-ST")).getByText("Lieferzeit: 35 Tage")).toBeTruthy();
    expect(container.textContent).not.toMatch(/Availability|In stock|Out of stock|Delivery time/);
  });
});

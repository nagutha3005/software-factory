import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import ProductsPage from "@/app/[locale]/products/page";
import type { Locale } from "@/app/lib/i18n";
import { filterProducts, parseSearch, voltageOptions, type SearchQuery } from "@/app/lib/productSearch";
import type { Product } from "@/app/lib/services/pim";
import seed from "@/mocks/pim/products.json";

const products = seed as Product[];
const voltages = voltageOptions(products);
const all = products.map((product) => product.slug);

afterEach(cleanup);

function found(query: SearchQuery, locale: Locale = "en"): string[] {
  return filterProducts(products, parseSearch(query, voltages), locale).map((product) => product.slug);
}

async function renderPage(query: SearchQuery, locale: Locale = "en") {
  cleanup();
  render(await ProductsPage({ params: Promise.resolve({ locale }), searchParams: Promise.resolve(query) }));
}

function shownProducts(): string[] {
  return screen.queryAllByRole("link").map((link) => link.getAttribute("href")!.split("/").pop()!);
}

function control(label: string): string {
  return (screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement).value;
}

function voltageChoices(label: string): string[] {
  return within(screen.getByLabelText(label))
    .getAllByRole("option")
    .map((option) => option.textContent!);
}

describe("Product search", () => {
  it("AC1: matches name or summary in the current locale, ignoring case and surrounding spaces", async () => {
    expect(found({ q: "  ex 120.24  " })).toEqual(["ex-120-24"]);
    expect(found({ q: " DIN RAIL " })).toEqual(["ex-120-24"]);
    expect(found({ q: "schaltschränke" }, "de")).toEqual(["ex-060-12"]);
    expect(found({ q: "SCHALTSCHRÄNKE" }, "de")).toEqual(["ex-060-12"]);
    expect(found({ q: "schaltschränke" }, "en")).toEqual([]);

    await renderPage({ q: " Heavy LOADS " });
    expect(shownProducts()).toEqual(["ex-480-48"]);
  });

  it("AC1: returns all products for an empty or blank term", async () => {
    expect(all).toHaveLength(6);
    for (const query of [{}, { q: "" }, { q: "   " }]) {
      await renderPage(query);
      expect(shownProducts()).toEqual(all);
    }
  });

  it("AC2: offers each distinct PIM voltage once, in numeric order", async () => {
    await renderPage({});
    expect(voltageChoices("Output voltage")).toEqual(["All voltages", "DC 12 V", "DC 24 V", "DC 48 V"]);

    const added: Product = { ...products[0]!, slug: "synthetic", outputVoltage: "DC 5 V" };
    expect(voltageOptions([...products, added])).toEqual(["DC 5 V", "DC 12 V", "DC 24 V", "DC 48 V"]);
  });

  it("AC2: returns only the products with the selected voltage", async () => {
    const expected: Record<string, string[]> = {
      "DC 12 V": ["ex-060-12"],
      "DC 24 V": ["ex-100-24", "ex-120-24", "ex-960-24"],
      "DC 48 V": ["ex-240-48", "ex-480-48"],
    };
    for (const [voltage, slugs] of Object.entries(expected)) {
      await renderPage({ voltage });
      expect(shownProducts()).toEqual(slugs);
    }
  });

  it("AC3: applies inclusive minimum and maximum power bounds", async () => {
    expect(found({ min: "240" })).toEqual(["ex-240-48", "ex-480-48", "ex-960-24"]);
    expect(found({ max: "120" })).toEqual(["ex-060-12", "ex-100-24", "ex-120-24"]);
    expect(found({ min: "", max: "" })).toEqual(all);
    expect(found({ min: "120.5", max: "" })).toEqual(["ex-240-48", "ex-480-48", "ex-960-24"]);

    await renderPage({ min: "120", max: "480" });
    expect(shownProducts()).toEqual(["ex-120-24", "ex-240-48", "ex-480-48"]);
  });

  it("AC4: shows only products matching term, voltage and power together", async () => {
    await renderPage({ q: "supply", voltage: "DC 24 V", min: "100", max: "500" });
    expect(shownProducts()).toEqual(["ex-120-24"]);
    expect(screen.queryByText("No products found.")).toBeNull();
  });

  it.each([
    ["en", "No products found."],
    ["de", "Keine Produkte gefunden."],
  ] as const)("AC4: shows a message when nothing matches (%s)", async (locale, message) => {
    await renderPage({ voltage: "DC 12 V", min: "100" }, locale);
    expect(screen.getByText(message)).toBeTruthy();
    expect(shownProducts()).toEqual([]);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it.each([
    ["en", "Product search", "Search term", "Output voltage", "All voltages", "Minimum output power (W)", "Maximum output power (W)", "Search", "No products found."],
    ["de", "Produktsuche", "Suchbegriff", "Ausgangsspannung", "Alle Spannungen", "Minimale Ausgangsleistung (W)", "Maximale Ausgangsleistung (W)", "Suchen", "Keine Produkte gefunden."],
  ] as const)("AC5: shows localised labels, controls and messages (%s)", async (locale, form, term, voltage, allVoltages, min, max, button, message) => {
    await renderPage({ q: "nothing matches this" }, locale);
    const search = screen.getByRole("search", { name: form });
    expect(search.getAttribute("action")).toBe(`/${locale}/products`);
    expect(search.getAttribute("method")).toBe("get");
    for (const label of [term, voltage, min, max]) expect(screen.getByLabelText(label)).toBeTruthy();
    expect(voltageChoices(voltage)[0]).toBe(allVoltages);
    expect(screen.getByRole("button", { name: button })).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
  });

  it("AC6: keeps valid query values in the controls", async () => {
    await renderPage({ q: "power", voltage: "DC 24 V", min: "100", max: "500" });
    expect(control("Search term")).toBe("power");
    expect(control("Output voltage")).toBe("DC 24 V");
    expect(control("Minimum output power (W)")).toBe("100");
    expect(control("Maximum output power (W)")).toBe("500");
  });

  it("AC6: ignores unknown voltages and non-numeric power values", async () => {
    for (const bad of ["abc", "-5", "1e3", "0x10", "12,5", "Infinity", "9".repeat(400)]) {
      await renderPage({ voltage: "DC 99 V", min: bad, max: bad });
      expect(shownProducts()).toEqual(all);
      expect(control("Output voltage")).toBe("");
      expect(control("Minimum output power (W)")).toBe("");
      expect(control("Maximum output power (W)")).toBe("");
    }
  });

  it("AC6: uses the first value of a repeated query key", async () => {
    await renderPage({ q: ["EX", "zzz"], voltage: ["DC 48 V", "DC 12 V"], min: ["300", "0"], max: ["abc", "1"] });
    expect(shownProducts()).toEqual(["ex-480-48"]);
    expect(control("Search term")).toBe("EX");
    expect(control("Output voltage")).toBe("DC 48 V");
    expect(control("Minimum output power (W)")).toBe("300");
    expect(control("Maximum output power (W)")).toBe("");
  });
});

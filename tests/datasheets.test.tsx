// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import DownloadsPage from "@/app/[locale]/downloads/page";
import { GET } from "@/app/datasheets/[slug]/[language]/route";
import type { Locale } from "@/app/lib/i18n";
import { listDocuments, type ProductDocument } from "@/app/lib/services/docs";
import { listProducts } from "@/app/lib/services/pim";
import { seedPath } from "@/app/lib/services/store";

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

/** Replaces the document index in the temporary data folder. Text still comes from the seed files. */
async function saveIndex(documents: ProductDocument[]) {
  await mkdir(path.join(dir, "documents"), { recursive: true });
  await writeFile(path.join(dir, "documents", "index.json"), JSON.stringify(documents), "utf8");
}

function entry(id: string, file: string, version: number, extra: Partial<ProductDocument> = {}): ProductDocument {
  return {
    id,
    productSlug: "ex-120-24",
    type: "datasheet",
    language: "en",
    title: id,
    access: "public",
    file,
    version,
    ...extra,
  };
}

const fileText = (file: string) => readFile(seedPath(`documents/files/${file}`), "utf8");

const request = (slug: string, language: string) =>
  GET(new Request(`http://localhost/datasheets/${slug}/${language}`), {
    params: Promise.resolve({ slug, language }),
  });

async function renderPage(locale: Locale) {
  cleanup();
  render(await DownloadsPage({ params: Promise.resolve({ locale }) }));
}

const hrefs = () => screen.queryAllByRole("link").map((link) => link.getAttribute("href"));

describe("download page", () => {
  it("AC1: lists every product with its datasheet links in the page's language", async () => {
    const expected = {
      en: { intro: /latest datasheets/, labels: ["Datasheet (English)", "Datasheet (German)"] },
      de: { intro: /aktuellen Datenblätter/, labels: ["Datenblatt (Englisch)", "Datenblatt (Deutsch)"] },
    };
    const products = await listProducts();
    for (const locale of ["en", "de"] as const) {
      await renderPage(locale);
      expect(screen.getByRole("heading", { level: 1, name: "Downloads" })).toBeTruthy();
      expect(screen.getByText(expected[locale].intro)).toBeTruthy();
      const names = screen.getAllByRole("heading", { level: 2 });
      expect(names.map((h) => h.textContent)).toEqual(products.map((p) => p.name));
      names.forEach((heading, index) => {
        const links = within(heading.closest("li")!).getAllByRole("link");
        expect(links.map((l) => l.textContent)).toEqual(expected[locale].labels);
        expect(links.map((l) => l.getAttribute("href"))).toEqual([
          `/datasheets/${products[index]!.slug}/en`,
          `/datasheets/${products[index]!.slug}/de`,
        ]);
      });
    }
  });

  it("AC1: leaves out products and languages without a public datasheet", async () => {
    await saveIndex([entry("only-en", "ex-120-24-datasheet-en.txt", 1)]);
    await renderPage("en");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toHaveLength(1);
    expect(hrefs()).toEqual(["/datasheets/ex-120-24/en"]);

    await saveIndex([]);
    await renderPage("de");
    expect(hrefs()).toEqual([]);
    expect(screen.getByText("Zurzeit sind keine Datenblätter verfügbar.")).toBeTruthy();
  });

  it("AC2: builds links from slug and language only, unchanged by a new version", async () => {
    await renderPage("en");
    const before = hrefs();
    const expected = (await listProducts()).flatMap((p) => [`/datasheets/${p.slug}/en`, `/datasheets/${p.slug}/de`]);
    expect(before).toEqual(expected);

    await saveIndex([...(await listDocuments()), entry("brand-new-id", "ex-240-48-datasheet-en.txt", 2)]);
    await renderPage("en");
    expect(hrefs()).toEqual(before);
  });
});

describe("stable datasheet link", () => {
  it("AC3: downloads the numerically highest version, whatever the order", async () => {
    await saveIndex([
      entry("v9", "ex-060-12-datasheet-en.txt", 9),
      entry("v10", "ex-100-24-datasheet-en.txt", 10),
      entry("v2", "ex-120-24-datasheet-en.txt", 2),
    ]);
    const response = await request("ex-120-24", "en");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="ex-120-24-datasheet-en.txt"');
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe(await fileText("ex-100-24-datasheet-en.txt"));
  });

  it("AC4: serves a newly added version at the same URL", async () => {
    const before = await (await request("ex-120-24", "de")).text();
    expect(before).toBe(await fileText("ex-120-24-datasheet-de.txt"));

    await saveIndex([
      ...(await listDocuments()),
      entry("newer", "ex-240-48-datasheet-de.txt", 2, { language: "de" }),
    ]);
    const after = await (await request("ex-120-24", "de")).text();
    expect(after).toBe(await fileText("ex-240-48-datasheet-de.txt"));
    expect(after).not.toBe(before);
  });

  it("AC5: returns 404 for unknown products, unsupported languages and missing datasheets", async () => {
    await saveIndex([
      entry("only-en", "ex-120-24-datasheet-en.txt", 1),
      entry("orphan", "ex-120-24-datasheet-en.txt", 1, { productSlug: "no-such-product" }),
    ]);
    for (const [slug, language] of [
      ["unknown", "en"],
      ["no-such-product", "en"],
      ["", "en"],
      ["ex-120-24", "fr"],
      ["ex-120-24", "de"],
      ["ex-060-12", "en"],
    ] as [string, string][]) {
      expect((await request(slug, language)).status, `${slug}/${language}`).toBe(404);
    }
  });

  it("AC6: never lists or serves manuals or customer-only documents", async () => {
    const hidden = (slug: string): ProductDocument[] => [
      entry(`${slug}-manual-public`, "ex-120-24-manual-en.txt", 99, { productSlug: slug, type: "manual" }),
      entry(`${slug}-manual`, "ex-480-48-manual-en.txt", 99, { productSlug: slug, type: "manual", access: "customer" }),
      entry(`${slug}-private`, "ex-960-24-manual-en.txt", 99, { productSlug: slug, access: "customer" }),
    ];
    await saveIndex([
      ...hidden("ex-120-24"),
      entry("public", "ex-120-24-datasheet-en.txt", 1),
      ...hidden("ex-060-12"),
    ]);

    const served = await request("ex-120-24", "en");
    expect(await served.text()).toBe(await fileText("ex-120-24-datasheet-en.txt"));
    expect((await request("ex-060-12", "en")).status).toBe(404);

    await renderPage("en");
    expect(hrefs()).toEqual(["/datasheets/ex-120-24/en"]);
  });
});

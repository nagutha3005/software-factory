// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getUser, verifyLogin } from "@/app/lib/services/auth";
import { createLead, listLeads } from "@/app/lib/services/crm";
import { listDocuments, readDocument } from "@/app/lib/services/docs";
import { getPrice, getStock, setStock } from "@/app/lib/services/erp";
import { findProduct, findVariant, getAccessoriesFor, listAccessories, listProducts } from "@/app/lib/services/pim";
import { seedPath } from "@/app/lib/services/store";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "factory-data-"));
  process.env.DATA_DIR = dir;
});
afterEach(async () => {
  delete process.env.DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

const lead = { name: "Test", email: "Test@Example.com", company: "Example", message: "Quote please", source: "test" };

describe("pim", () => {
  it("finds products, variants and accessories", async () => {
    expect((await findProduct("ex-100-24"))?.successor).toBe("ex-120-24");
    expect((await findVariant("EX-120-24-CC"))?.product.slug).toBe("ex-120-24");
    expect((await getAccessoriesFor("ex-120-24")).map((a) => a.id)).toEqual(["acc-bracket", "acc-redundancy"]);
    expect(await findProduct("nope")).toBeUndefined();
    expect(await getAccessoriesFor("nope")).toEqual([]);
  });
});

describe("crm", () => {
  it("saves new leads without touching the seed file", async () => {
    const before = await readFile(seedPath("crm/leads.json"), "utf8");
    const count = (await listLeads()).length;
    await Promise.all([createLead(lead), createLead(lead)]);
    const after = await listLeads();
    expect(after).toHaveLength(count + 2);
    expect(after.at(-1)?.email).toBe("test@example.com");
    expect(await readFile(seedPath("crm/leads.json"), "utf8")).toBe(before);
  });

  it("rejects incomplete leads", async () => {
    await expect(createLead({ ...lead, email: "nope" })).rejects.toThrow("email");
    await expect(createLead({ ...lead, message: " " })).rejects.toThrow("message");
  });
});

describe("erp", () => {
  it("reads prices and updates stock", async () => {
    expect((await getPrice("EX-120-24-ST"))?.unitPriceCents).toBe(7900);
    await setStock("EX-120-24-ST", 7);
    expect((await getStock("EX-120-24-ST"))?.quantity).toBe(7);
  });

  it("rejects bad stock updates and keeps working afterwards", async () => {
    await expect(setStock("EX-120-24-ST", -1)).rejects.toThrow();
    await expect(setStock("NOPE", 1)).rejects.toThrow("Unknown SKU");
    await setStock("EX-120-24-ST", 1);
    expect((await getStock("EX-120-24-ST"))?.quantity).toBe(1);
  });
});

describe("auth", () => {
  it("accepts the right password only and never returns the hash", async () => {
    const user = await verifyLogin("Customer@example.com", "demo-customer-password");
    expect(user?.role).toBe("customer");
    expect(user).not.toHaveProperty("passwordHash");
    expect(await getUser("user-customer")).not.toHaveProperty("passwordHash");
    expect(await verifyLogin("customer@example.com", "wrong")).toBeNull();
    expect(await verifyLogin("nobody@example.com", "demo-customer-password")).toBeNull();
  });
});

describe("docs", () => {
  it("filters documents and reads their text", async () => {
    const found = await listDocuments({ productSlug: "ex-120-24", language: "de" });
    expect(found.map((doc) => doc.id)).toEqual(["ex-120-24-datasheet-de"]);
    expect(await readDocument("ex-120-24-datasheet-de")).toContain("EX 120.24");
    expect(await readDocument("../../package.json")).toBeUndefined();
  });
});

describe("mock data integrity", () => {
  it("only refers to things that exist", async () => {
    const products = await listProducts();
    const slugs = products.map((p) => p.slug);
    const accessoryIds = (await listAccessories()).map((a) => a.id);
    for (const product of products) {
      if (product.successor) expect(slugs).toContain(product.successor);
      for (const id of product.accessories) expect(accessoryIds).toContain(id);
      for (const { sku } of product.variants) {
        expect(await getPrice(sku), sku).toBeDefined();
        expect(await getStock(sku), sku).toBeDefined();
      }
    }
    const skus = products.flatMap((p) => p.variants.map((v) => v.sku));
    expect(new Set(skus).size).toBe(skus.length);
    for (const file of ["erp/prices.json", "erp/stock.json"]) {
      const rows = JSON.parse(await readFile(seedPath(file), "utf8")) as { sku: string }[];
      expect(rows.map((r) => r.sku).sort()).toEqual([...skus].sort());
    }
    const documents = await listDocuments();
    for (const doc of documents) {
      expect(slugs).toContain(doc.productSlug);
      expect(await readDocument(doc.id), doc.id).toBeTruthy();
      expect(Number.isInteger(doc.version) && doc.version > 0, doc.id).toBe(true);
    }
    const versions = documents.map((d) => `${d.productSlug}/${d.type}/${d.language}/${d.version}`);
    expect(new Set(versions).size).toBe(versions.length);
    expect(new Set(documents.map((d) => d.id)).size).toBe(documents.length);
  });
});

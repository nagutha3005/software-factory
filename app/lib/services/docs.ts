// LOCAL STAND-IN – replace with real system
// Product documents. Callers must check `access` themselves before showing "customer" documents.
import { readFile } from "node:fs/promises";
import type { Locale } from "@/app/lib/i18n";
import { readJson, seedPath } from "./store";

export interface ProductDocument {
  id: string;
  productSlug: string;
  type: "datasheet" | "manual" | "certificate";
  language: Locale;
  title: string;
  access: "public" | "customer";
  file: string;
  /** Positive whole number; a higher number is a newer version. */
  version: number;
}

export async function listDocuments(filter: { productSlug?: string; language?: Locale } = {}): Promise<ProductDocument[]> {
  const all = await readJson<ProductDocument[]>("documents/index.json");
  return all.filter(
    (doc) =>
      (!filter.productSlug || doc.productSlug === filter.productSlug) &&
      (!filter.language || doc.language === filter.language),
  );
}

export async function getDocument(id: string): Promise<ProductDocument | undefined> {
  return (await listDocuments()).find((doc) => doc.id === id);
}

/** The highest-version public datasheet of a product in one language. Safe to show to anyone. */
export async function latestPublicDatasheet(productSlug: string, language: Locale): Promise<ProductDocument | undefined> {
  // Compared directly: listDocuments() ignores an empty slug instead of matching nothing.
  return (await listDocuments())
    .filter(
      (doc) =>
        doc.productSlug === productSlug &&
        doc.language === language &&
        doc.type === "datasheet" &&
        doc.access === "public",
    )
    .sort((a, b) => b.version - a.version)[0];
}

/** Text of a document. The path comes from the index, never from the caller. */
export async function readDocument(id: string): Promise<string | undefined> {
  const doc = await getDocument(id);
  return doc && readFile(seedPath(`documents/files/${doc.file}`), "utf8");
}

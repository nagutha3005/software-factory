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

/** Text of a document. The path comes from the index, never from the caller. */
export async function readDocument(id: string): Promise<string | undefined> {
  const doc = await getDocument(id);
  return doc && readFile(seedPath(`documents/files/${doc.file}`), "utf8");
}

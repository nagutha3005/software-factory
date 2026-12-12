import { notFound } from "next/navigation";
import { ProductList } from "@/app/components/ProductList";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { products } from "@/app/lib/products";

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <>
      <h1>{getDictionary(locale).products}</h1>
      <ProductList locale={locale} products={products} />
    </>
  );
}

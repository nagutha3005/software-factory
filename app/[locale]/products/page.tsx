import { notFound } from "next/navigation";
import { ProductList } from "@/app/components/ProductList";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { listProducts } from "@/app/lib/services/pim";

export default async function ProductsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const products = await listProducts();
  return (
    <>
      <h1>{getDictionary(locale).products}</h1>
      <ProductList locale={locale} products={products} />
    </>
  );
}

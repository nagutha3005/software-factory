import { notFound } from "next/navigation";
import { ProductList } from "@/app/components/ProductList";
import { ProductSearch } from "@/app/components/ProductSearch";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { filterProducts, parseSearch, voltageOptions, type SearchQuery } from "@/app/lib/productSearch";
import { listProducts } from "@/app/lib/services/pim";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<SearchQuery>;
}

export default async function ProductsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const products = await listProducts();
  const voltages = voltageOptions(products);
  const search = parseSearch(await searchParams, voltages);
  return (
    <>
      <h1>{getDictionary(locale).products}</h1>
      <ProductSearch locale={locale} voltages={voltages} values={search} />
      <ProductList locale={locale} products={filterProducts(products, search, locale)} />
    </>
  );
}

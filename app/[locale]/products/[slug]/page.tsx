import { notFound } from "next/navigation";
import { ProductDetail } from "@/app/components/ProductDetail";
import { isLocale } from "@/app/lib/i18n";
import { findProduct, products } from "@/app/lib/products";

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const product = findProduct(slug);
  if (!isLocale(locale) || !product) notFound();
  return <ProductDetail locale={locale} product={product} />;
}

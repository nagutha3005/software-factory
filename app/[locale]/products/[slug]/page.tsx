import { notFound } from "next/navigation";
import { ProductDetail } from "@/app/components/ProductDetail";
import { getAvailability } from "@/app/lib/availability";
import { isLocale } from "@/app/lib/i18n";
import { findProduct, listProducts } from "@/app/lib/services/pim";

// Stock changes at any time, so the page is rendered on each request.
export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  return (await listProducts()).map((product) => ({ slug: product.slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const product = await findProduct(slug);
  if (!isLocale(locale) || !product) notFound();
  return <ProductDetail locale={locale} product={product} availability={await getAvailability(product)} />;
}

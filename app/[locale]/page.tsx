import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, isLocale } from "@/app/lib/i18n";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <>
      <h1>{t.siteName}</h1>
      <p>{t.intro}</p>
      <Link href={`/${locale}/products`}>{t.viewProducts}</Link>
    </>
  );
}

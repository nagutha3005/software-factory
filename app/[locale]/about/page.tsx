import { notFound } from "next/navigation";
import { PageHero } from "@/app/components/PageHero";
import { getDictionary, isLocale } from "@/app/lib/i18n";

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <>
      <PageHero title={t.aboutUs} />
      <div className="wrap page-body">
        <p>{t.aboutText}</p>
      </div>
    </>
  );
}

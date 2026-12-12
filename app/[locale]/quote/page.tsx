import { notFound } from "next/navigation";
import { PageHero } from "@/app/components/PageHero";
import { QuoteForm } from "@/app/components/QuoteForm";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { listCountries } from "@/app/lib/services/crm";

export default async function QuotePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <>
      <PageHero title={t.requestQuote}>
        <p>{t.quoteIntro}</p>
      </PageHero>
      <div className="wrap page-body">
        <QuoteForm locale={locale} countries={await listCountries()} />
      </div>
    </>
  );
}

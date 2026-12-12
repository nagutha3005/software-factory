import { notFound } from "next/navigation";
import { QuoteForm } from "@/app/components/QuoteForm";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { listCountries } from "@/app/lib/services/crm";

export default async function QuotePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  return (
    <>
      <h1>{t.requestQuote}</h1>
      <p>{t.quoteIntro}</p>
      <QuoteForm locale={locale} countries={await listCountries()} />
    </>
  );
}

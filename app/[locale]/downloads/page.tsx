import { notFound } from "next/navigation";
import { PageHero } from "@/app/components/PageHero";
import { getDictionary, isLocale, locales } from "@/app/lib/i18n";
import { latestPublicDatasheet } from "@/app/lib/services/docs";
import { listProducts } from "@/app/lib/services/pim";

// Rendered on every request, so that new documents show up without a rebuild.
export const dynamic = "force-dynamic";

export default async function DownloadsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const rows = await Promise.all(
    (await listProducts()).map(async (product) => {
      const found = await Promise.all(locales.map((language) => latestPublicDatasheet(product.slug, language)));
      return { product, languages: locales.filter((_, index) => found[index]) };
    }),
  );
  const available = rows.filter((row) => row.languages.length > 0);
  return (
    <>
      <PageHero title={t.downloads}>
        <p>{t.downloadsIntro}</p>
      </PageHero>
      <div className="wrap page-body">
        {available.length === 0 ? (
          <p>{t.noDatasheets}</p>
        ) : (
          <ul className="cards">
            {available.map(({ product, languages }) => (
              <li key={product.slug} className="card">
                <h2>{product.name}</h2>
                <ul className="files">
                  {languages.map((language) => (
                    <li key={language}>
                      {/* A plain link, so that the file is not prefetched. */}
                      <a className="button button-outline" href={`/datasheets/${product.slug}/${language}`} hrefLang={language}>
                        {`${t.datasheet} (${t.languageNames[language]})`}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { PowerSupplyDrawing } from "@/app/components/PowerSupplyDrawing";
import { getDictionary, isLocale } from "@/app/lib/i18n";
import { listProducts } from "@/app/lib/services/pim";

const featuredSlugs = ["ex-120-24", "ex-480-48", "ex-960-24"];

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const onSale = (await listProducts()).filter((product) => product.lifecycle !== "discontinued");
  const featured = onSale.filter((product) => product.lifecycle === "active" && featuredSlugs.includes(product.slug));
  const watts = onSale.map((product) => product.outputPowerWatts);
  const range = t.heroRange.replace("{min}", String(Math.min(...watts))).replace("{max}", String(Math.max(...watts)));

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div className="hero-text">
            <h1>{t.intro}</h1>
            <p>{range}</p>
            <div className="actions">
              <Link className="button button-accent" href={`/${locale}/products`}>
                {t.viewProducts}
              </Link>
              <Link className="button button-outline-light" href={`/${locale}/quote`}>
                {t.requestQuote}
              </Link>
            </div>
          </div>
          <div className="hero-art">
            <PowerSupplyDrawing label={t.drawingLabel} />
          </div>
        </div>
      </section>

      <section className="wrap featured" aria-labelledby="featured-title">
        <div className="section-head">
          <h2 id="featured-title">{t.featuredProducts}</h2>
          <Link href={`/${locale}/products`}>{t.allProducts}</Link>
        </div>
        <div className="cards">
          {featured.map((product) => (
            <article key={product.slug} className="card">
              <h3>{product.name}</h3>
              <p>{product.summary[locale]}</p>
              <dl>
                <dt>{t.inputVoltage}</dt>
                <dd>{product.inputVoltage}</dd>
                <dt>{t.outputVoltage}</dt>
                <dd>{product.outputVoltage}</dd>
                <dt>{t.outputPower}</dt>
                <dd>{product.outputPowerWatts} W</dd>
              </dl>
              <Link href={`/${locale}/products/${product.slug}`} aria-label={`${t.details}: ${product.name}`}>
                {t.details}
              </Link>
            </article>
          ))}
        </div>
      </section>

      <div className="promos">
        <div className="wrap">
          <section className="promo">
            <h2>{t.downloadsTeaserTitle}</h2>
            <p>{t.downloadsTeaser}</p>
            <Link className="button button-outline" href={`/${locale}/downloads`}>
              {t.goToDownloads}
            </Link>
          </section>
          <section className="promo">
            <h2>{t.quoteTeaserTitle}</h2>
            <p>{t.quoteTeaser}</p>
            <Link className="button button-dark" href={`/${locale}/quote`}>
              {t.requestQuote}
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}

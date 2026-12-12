import Link from "next/link";
import { PageHero } from "@/app/components/PageHero";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductDetail({ locale, product }: { locale: Locale; product: Product }) {
  const t = getDictionary(locale);
  return (
    <article>
      <PageHero title={product.name}>
        {product.lifecycle === "discontinued" && <span className="badge">{t.discontinued}</span>}
        <p>{product.summary[locale]}</p>
      </PageHero>
      <div className="wrap page-body">
        <dl className="card specs">
          <dt>{t.inputVoltage}</dt>
          <dd>{product.inputVoltage}</dd>
          <dt>{t.outputVoltage}</dt>
          <dd>{product.outputVoltage}</dd>
          <dt>{t.outputPower}</dt>
          <dd>{product.outputPowerWatts} W</dd>
        </dl>
        <Link className="button button-outline" href={`/${locale}/products`}>
          {t.backToProducts}
        </Link>
      </div>
    </article>
  );
}

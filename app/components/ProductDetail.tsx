import Link from "next/link";
import { PageHero } from "@/app/components/PageHero";
import type { VariantAvailability } from "@/app/lib/availability";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductDetail({
  locale,
  product,
  availability = [],
}: {
  locale: Locale;
  product: Product;
  availability?: VariantAvailability[];
}) {
  const t = getDictionary(locale);
  const variants = product.variants.flatMap((variant) => {
    const status = availability.find((entry) => entry.sku === variant.sku);
    return status ? [{ ...variant, ...status }] : [];
  });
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
        {variants.length > 0 && (
          <section className="availability">
            <h2>{t.availability}</h2>
            <ul className="cards">
              {variants.map(({ sku, label, inStock, deliveryDays }) => (
                <li className="card" key={sku}>
                  <h3>{label[locale]}</h3>
                  <p>
                    {t.sku}: {sku}
                  </p>
                  <p>
                    <strong>{inStock ? t.inStock : t.outOfStock}</strong>
                  </p>
                  {deliveryDays !== null && (
                    <p>
                      {deliveryDays === 1 ? t.deliveryTimeOne : t.deliveryTime.replace("{days}", String(deliveryDays))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
        <Link className="button button-outline" href={`/${locale}/products`}>
          {t.backToProducts}
        </Link>
      </div>
    </article>
  );
}

import Link from "next/link";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductDetail({ locale, product }: { locale: Locale; product: Product }) {
  const t = getDictionary(locale);
  return (
    <article>
      <h1>{product.name}</h1>
      {product.lifecycle === "discontinued" && <span className="badge">{t.discontinued}</span>}
      <p>{product.summary[locale]}</p>
      <dl>
        <dt>{t.inputVoltage}</dt>
        <dd>{product.inputVoltage}</dd>
        <dt>{t.outputVoltage}</dt>
        <dd>{product.outputVoltage}</dd>
        <dt>{t.outputPower}</dt>
        <dd>{product.outputPowerWatts} W</dd>
      </dl>
      <Link href={`/${locale}/products`}>{t.backToProducts}</Link>
    </article>
  );
}

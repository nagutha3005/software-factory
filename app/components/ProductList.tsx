import Link from "next/link";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductList({ locale, products }: { locale: Locale; products: readonly Product[] }) {
  const t = getDictionary(locale);
  if (products.length === 0) return <p>{t.noProducts}</p>;
  return (
    <ul className="cards">
      {products.map((product) => (
        <li key={product.slug} className="card">
          <h2>
            <Link href={`/${locale}/products/${product.slug}`}>{product.name}</Link>
          </h2>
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
        </li>
      ))}
    </ul>
  );
}

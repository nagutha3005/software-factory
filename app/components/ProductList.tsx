import Link from "next/link";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductList({ locale, products }: { locale: Locale; products: readonly Product[] }) {
  const t = getDictionary(locale);
  if (products.length === 0) return <p>{t.noProducts}</p>;
  return (
    <ul>
      {products.map((product) => (
        <li key={product.slug}>
          <Link href={`/${locale}/products/${product.slug}`}>{product.name}</Link>
          {product.lifecycle === "discontinued" && <> <span className="badge">{t.discontinued}</span></>}
          <p>{product.summary[locale]}</p>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import type { Product } from "@/app/lib/services/pim";

export function ProductList({ locale, products }: { locale: Locale; products: readonly Product[] }) {
  if (products.length === 0) return <p>{getDictionary(locale).noProducts}</p>;
  return (
    <ul>
      {products.map((product) => (
        <li key={product.slug}>
          <Link href={`/${locale}/products/${product.slug}`}>{product.name}</Link>
          <p>{product.summary[locale]}</p>
        </li>
      ))}
    </ul>
  );
}

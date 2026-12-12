import Link from "next/link";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";

export function Header({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <header>
      <strong>{t.siteName}</strong>
      <nav aria-label={t.navLabel}>
        <Link href={`/${locale}`}>{t.home}</Link>
        <Link href={`/${locale}/products`}>{t.products}</Link>
        <Link href={`/${locale}/downloads`}>{t.downloads}</Link>
        <Link href={`/${locale}/quote`}>{t.requestQuote}</Link>
      </nav>
      <nav aria-label={t.language}>
        {locales.map((other) => (
          <Link
            key={other}
            href={`/${other}`}
            hrefLang={other}
            aria-current={other === locale ? "true" : undefined}
          >
            {other.toUpperCase()}
          </Link>
        ))}
      </nav>
    </header>
  );
}

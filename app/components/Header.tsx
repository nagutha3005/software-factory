import Link from "next/link";
import { NavLinks } from "@/app/components/NavLinks";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";

export function Header({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <header className="site-header">
      <div className="wrap">
        <strong>{t.siteName}</strong>
        <nav aria-label={t.navLabel}>
          <NavLinks
            links={[
              { href: `/${locale}`, label: t.home },
              { href: `/${locale}/products`, label: t.products },
              { href: `/${locale}/downloads`, label: t.downloads },
              { href: `/${locale}/about`, label: t.aboutUs },
              { href: `/${locale}/quote`, label: t.requestQuote },
            ]}
          />
        </nav>
        <nav aria-label={t.language} className="languages">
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
      </div>
    </header>
  );
}

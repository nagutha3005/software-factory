import { getDictionary, type Locale } from "@/app/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  return (
    <footer className="site-footer">
      <div className="wrap">{getDictionary(locale).siteName}</div>
    </footer>
  );
}

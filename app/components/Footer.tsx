import { getDictionary, type Locale } from "@/app/lib/i18n";

/** The factory's local results viewer, started with `npm run dashboard`. */
const dashboardUrl = "http://localhost:4000";

export function Footer({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  return (
    <footer className="site-footer">
      <div className="wrap">
        <span>{t.siteName}</span>
        <a href={dashboardUrl} target="_blank" rel="noreferrer">
          {t.resultDashboard}
        </a>
      </div>
    </footer>
  );
}

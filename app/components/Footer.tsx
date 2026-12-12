import { getDictionary, type Locale } from "@/app/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  return <footer>{getDictionary(locale).siteName}</footer>;
}

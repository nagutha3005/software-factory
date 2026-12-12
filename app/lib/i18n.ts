export const locales = ["en", "de"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

const en = {
  siteName: "Example Power Supplies",
  navLabel: "Main",
  home: "Home",
  products: "Products",
  language: "Language",
  intro: "Industrial power supplies for demanding environments.",
  viewProducts: "View all products",
  inputVoltage: "Input voltage",
  outputVoltage: "Output voltage",
  outputPower: "Output power",
  backToProducts: "Back to products",
  searchForm: "Product search",
  searchTerm: "Search term",
  allVoltages: "All voltages",
  minPower: "Minimum output power (W)",
  maxPower: "Maximum output power (W)",
  applySearch: "Search",
  noProducts: "No products found.",
};

export type Dictionary = typeof en;

const de: Dictionary = {
  siteName: "Example Power Supplies",
  navLabel: "Hauptnavigation",
  home: "Startseite",
  products: "Produkte",
  language: "Sprache",
  intro: "Industrielle Stromversorgungen für anspruchsvolle Umgebungen.",
  viewProducts: "Alle Produkte ansehen",
  inputVoltage: "Eingangsspannung",
  outputVoltage: "Ausgangsspannung",
  outputPower: "Ausgangsleistung",
  backToProducts: "Zurück zu den Produkten",
  searchForm: "Produktsuche",
  searchTerm: "Suchbegriff",
  allVoltages: "Alle Spannungen",
  minPower: "Minimale Ausgangsleistung (W)",
  maxPower: "Maximale Ausgangsleistung (W)",
  applySearch: "Suchen",
  noProducts: "Keine Produkte gefunden.",
};

const dictionaries: Record<Locale, Dictionary> = { en, de };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

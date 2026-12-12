import type { Locale } from "./i18n";

// Temporary made-up data. Phase 2 moves it into the PIM stand-in.
export interface Product {
  slug: string;
  name: string;
  summary: Record<Locale, string>;
  inputVoltage: string;
  outputVoltage: string;
  outputPowerWatts: number;
}

export const products: readonly Product[] = [
  {
    slug: "ex-120-24",
    name: "EX 120.24",
    summary: {
      en: "Compact single-phase DIN rail power supply.",
      de: "Kompakte einphasige Hutschienen-Stromversorgung.",
    },
    inputVoltage: "AC 100–240 V",
    outputVoltage: "DC 24 V",
    outputPowerWatts: 120,
  },
  {
    slug: "ex-480-48",
    name: "EX 480.48",
    summary: {
      en: "Three-phase power supply for heavy loads.",
      de: "Dreiphasige Stromversorgung für hohe Lasten.",
    },
    inputVoltage: "3AC 380–480 V",
    outputVoltage: "DC 48 V",
    outputPowerWatts: 480,
  },
];

export function findProduct(slug: string): Product | undefined {
  return products.find((product) => product.slug === slug);
}

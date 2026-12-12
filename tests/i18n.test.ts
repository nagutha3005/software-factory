import { describe, expect, it } from "vitest";
import { getDictionary, isLocale, locales } from "@/app/lib/i18n";

describe("i18n", () => {
  it("accepts only supported locales", () => {
    expect(isLocale("de")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("has a non-empty text for every key in every locale", () => {
    for (const locale of locales) {
      for (const value of Object.values(getDictionary(locale))) expect(value).not.toBe("");
    }
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import LocaleLayout from "@/app/[locale]/layout";
import { Footer } from "@/app/components/Footer";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";

afterEach(cleanup);

function expectFooterWithName(locale: Locale) {
  render(<Footer locale={locale} />);
  const footer = screen.getByRole("contentinfo");
  expect(footer.tagName).toBe("FOOTER");
  expect(footer.textContent).toContain("Example Power Supplies");
  expect(footer.textContent).toContain(getDictionary(locale).siteName);
}

describe("Footer", () => {
  it("AC1: shows the company name from the dictionary in an English footer", () => {
    expectFooterWithName("en");
  });

  it("AC2: shows the company name in a German footer", () => {
    expectFooterWithName("de");
  });

  it.each(locales)("AC3: the %s layout renders the footer after the main content", async (locale) => {
    const tree = await LocaleLayout({ children: <p>page content</p>, params: Promise.resolve({ locale }) });
    const page = new DOMParser().parseFromString(renderToStaticMarkup(tree), "text/html");
    expect(page.documentElement.lang).toBe(locale);
    expect(page.querySelector("body > main + footer")?.textContent).toContain("Example Power Supplies");
  });
});

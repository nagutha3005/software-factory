import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import HomePage from "@/app/[locale]/page";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";

afterEach(cleanup);

async function show(locale: Locale) {
  render(await HomePage({ params: Promise.resolve({ locale }) }));
  return getDictionary(locale);
}

const hrefs = (name: string) => screen.getAllByRole("link", { name }).map((link) => link.getAttribute("href"));

describe("Home page", () => {
  it.each(locales)("shows the headline, the power range and the main links (%s)", async (locale) => {
    const t = await show(locale);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(t.intro);
    expect(screen.getByText(t.heroRange.replace("{min}", "60").replace("{max}", "960"))).toBeTruthy();
    expect(hrefs(t.viewProducts)).toEqual([`/${locale}/products`]);
    expect(hrefs(t.goToDownloads)).toEqual([`/${locale}/downloads`]);
    expect(hrefs(t.requestQuote)).toEqual([`/${locale}/quote`, `/${locale}/quote`]);
  });

  it.each(locales)("features three products with links to their pages (%s)", async (locale) => {
    const t = await show(locale);
    for (const [name, slug] of [
      ["EX 120.24", "ex-120-24"],
      ["EX 480.48", "ex-480-48"],
      ["EX 960.24", "ex-960-24"],
    ]) {
      expect(hrefs(`${t.details}: ${name}`)).toEqual([`/${locale}/products/${slug}`]);
    }
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });
});

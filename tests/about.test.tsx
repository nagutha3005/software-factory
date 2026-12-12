import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import AboutPage from "@/app/[locale]/about/page";
import { Header } from "@/app/components/Header";
import { getDictionary, type Locale } from "@/app/lib/i18n";

afterEach(cleanup);

async function show(locale: Locale) {
  render(await AboutPage({ params: Promise.resolve({ locale }) }));
  return getDictionary(locale);
}

function menuHref(locale: Locale, navName: string, linkName: string) {
  render(<Header locale={locale} />);
  const nav = screen.getByRole("navigation", { name: navName });
  return within(nav).getByRole("link", { name: linkName }).getAttribute("href");
}

describe("About us", () => {
  it("AC1: shows the English heading and company text", async () => {
    const t = await show("en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("About us");
    expect(t.aboutText.trim()).not.toBe("");
    expect(screen.getByText(t.aboutText)).toBeTruthy();
  });

  it("AC2: shows the German heading and company text", async () => {
    const t = await show("de");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Über uns");
    expect(t.aboutText.trim()).not.toBe("");
    expect(t.aboutText).not.toBe(getDictionary("en").aboutText);
    expect(screen.getByText(t.aboutText)).toBeTruthy();
  });

  it("AC3: links the English page in the main navigation", () => {
    expect(menuHref("en", "Main", "About us")).toBe("/en/about");
  });

  it("AC4: links the German page in the main navigation", () => {
    expect(menuHref("de", "Hauptnavigation", "Über uns")).toBe("/de/about");
  });
});

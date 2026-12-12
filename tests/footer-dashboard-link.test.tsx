import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footer } from "@/app/components/Footer";
import { getDictionary, locales } from "@/app/lib/i18n";

afterEach(cleanup);

describe("Footer dashboard link", () => {
  it.each(locales)("links to the local result dashboard in a new tab (%s)", (locale) => {
    render(<Footer locale={locale} />);
    const link = screen.getByRole("link", { name: getDictionary(locale).resultDashboard });
    expect(link.getAttribute("href")).toBe("http://localhost:4000");
    expect(link.getAttribute("target")).toBe("_blank");
  });
});

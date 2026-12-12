import { cleanup, render, screen } from "@testing-library/react";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import LocaleLayout from "@/app/[locale]/layout";
import { Footer } from "@/app/components/Footer";
import type { Locale } from "@/app/lib/i18n";

afterEach(cleanup);

type ElementWithProps = ReactElement<{ children?: ReactNode; locale?: string }>;

function childElements(element: ElementWithProps): ElementWithProps[] {
  return Children.toArray(element.props.children).filter((child): child is ElementWithProps => isValidElement(child));
}

function expectFooter(locale: Locale) {
  render(<Footer locale={locale} />);
  const footer = screen.getByRole("contentinfo");
  expect(footer.tagName).toBe("FOOTER");
  expect(footer.textContent).toContain("Example Power Supplies");
}

describe("Footer", () => {
  it("AC1: shows the company name in a contentinfo footer in English", () => {
    expectFooter("en");
  });

  it("AC2: shows the company name in a contentinfo footer in German", () => {
    expectFooter("de");
  });

  it.each(["en", "de"])("AC3: the locale layout renders the footer after the main content (%s)", async (locale) => {
    // The tree is inspected without mounting: <html> and <body> cannot be mounted inside the test container.
    const html: ElementWithProps = await LocaleLayout({ children: "content", params: Promise.resolve({ locale }) });
    const body = childElements(html).find((element) => element.type === "body");
    expect(body).toBeDefined();

    const children = childElements(body!);
    const mainIndex = children.findIndex((element) => element.type === "main");
    const footerIndex = children.findIndex((element) => element.type === Footer);
    expect(mainIndex).toBeGreaterThanOrEqual(0);
    expect(footerIndex).toBeGreaterThan(mainIndex);
    expect(children[footerIndex]?.props.locale).toBe(locale);
  });
});

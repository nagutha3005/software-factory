# Add a footer showing the company name "Example Power Supplies" to every page under /en and /de.

**Outcome: done** (area 01)

## What was produced
Every page under `/en` and `/de` (home, product list and product detail) now has a footer showing "Example Power Supplies", placed after the main content.

- **Footer component:** the new `app/components/Footer.tsx` takes the name from the existing `siteName` dictionary entry, which is the same in English and German.
- **Layout:** `app/[locale]/layout.tsx` adds the footer to all these pages.
- **Styling:** one rule in `app/globals.css` adds a dividing line and some spacing above the footer.
- **Tests:** the new `tests/footer.test.tsx` has tests named for AC1, AC2 and AC3. The AC3 test runs for both languages.
- **Ticket record:** `tickets/000-smoke.md` holds the ticket text.

`npm run verify` passed on the first of three attempts.

## What is open
- **Error pages:** I found no custom "not found" or error page in `app/`. Next.js's built-in page, for example for a mistyped address, may therefore appear without the footer. I did not try this in a running site.
- **Appearance:** I did not view the footer in a browser, so its look has not been checked.
- **Dictionary lookup:** the AC1 test cannot tell a dictionary lookup from a hard-coded name, since both produce the same text. I read the component and confirmed that it uses the dictionary.

## Assumptions
- "Every page" means the site's pages under `/en` and `/de`.
- The company name is not translated.
- The footer shows only the name, with no year, copyright line or links.
- The dividing line and spacing are acceptable, although the ticket did not ask for styling. They can be removed without affecting the acceptance criteria.

## Acceptance criteria

- AC1: A Footer component renders a footer element (contentinfo landmark) containing the text "Example Power Supplies" for locale "en", with the name taken from the i18n dictionary.
- AC2: The Footer component renders a footer element containing the text "Example Power Supplies" for locale "de".
- AC3: The locale layout in app/[locale]/layout.tsx, which wraps every page, renders the footer after the main content for both "en" and "de".

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner. Every criterion is named in a new test.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
M	app/[locale]/layout.tsx
A	app/components/Footer.tsx
M	app/globals.css
A	tests/footer.test.tsx
A	tickets/000-smoke.md
```

## Commands the agent was refused

- Bash: cat > app/components/Footer.tsx <<'EOF'
import { getDictionary, type Locale } from "@/app/lib/i18n";

export function Footer({ locale }: { locale: Locale }) {
  return <footer>{getDictionary(locale).siteName}</footer>;
}
EOF
sed -i 's#^import { Header } from "@/app/components/Header";\(\r\?\)$#import { Footer } from "@/app/components/Footer";\1\n&#; s#^\( *\)<main>{children}</main>\(\r\?\)$#&\n\1<Footer locale={locale} />\2#' "app/[locale]/layout.tsx"
sed -i 's#^header { border-bottom.*#&\nfooter { border-top: 1px solid \#ccc; margin-top: 2rem; padding-top: 0.75rem; }#' app/globals.css
cat > tests/footer.test.tsx <<'EOF'
import { cleanup, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import LocaleLayout from "@/app/[locale]/layout";
import { Footer } from "@/app/components/Footer";
import { getDictionary, locales } from "@/app/lib/i18n";

afterEach(cleanup);

function expectFooterWithName(locale: "en" | "de") {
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
EOF
npm run verify 2>&1 | tail -30; git status --short; git diff

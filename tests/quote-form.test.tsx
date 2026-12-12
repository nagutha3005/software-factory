import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import QuotePage from "@/app/[locale]/quote/page";
import { getDictionary, locales, type Locale } from "@/app/lib/i18n";
import { listLeads } from "@/app/lib/services/crm";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "factory-data-"));
  process.env.DATA_DIR = dir;
});
afterEach(async () => {
  cleanup();
  delete process.env.DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

async function renderPage(locale: Locale) {
  render(await QuotePage({ params: Promise.resolve({ locale }) }));
  return getDictionary(locale);
}

function field(label: string) {
  return screen.getByLabelText(label) as HTMLInputElement;
}

function fill(t: ReturnType<typeof getDictionary>) {
  fireEvent.change(field(t.quoteName), { target: { value: "Test Person" } });
  fireEvent.change(field(t.quoteEmail), { target: { value: "quote@example.com" } });
  fireEvent.change(field(t.quoteCompany), { target: { value: "Example GmbH" } });
  fireEvent.change(field(t.quoteCountry), { target: { value: "AT" } });
  fireEvent.change(field(t.quoteMessage), { target: { value: "Please send a quote." } });
}

const send = (t: ReturnType<typeof getDictionary>) => fireEvent.click(screen.getByRole("button", { name: t.sendRequest }));

describe.each(locales)("Quote form (%s)", (locale) => {
  it("AC1: shows all fields and texts in the page's language, with consent unchecked", async () => {
    const t = await renderPage(locale);
    expect(screen.getByRole("heading", { name: t.requestQuote })).toBeTruthy();
    for (const label of [t.quoteName, t.quoteEmail, t.quoteCompany, t.quoteMessage]) {
      expect(field(label).value).toBe("");
    }
    const options = within(field(t.quoteCountry)).getAllByRole("option").map((option) => option.textContent);
    expect(options[0]).toBe(t.chooseCountry);
    expect(options.slice(1).sort()).toEqual(Object.values(t.countryNames).sort());
    expect(field(t.quoteConsent).type).toBe("checkbox");
    expect(field(t.quoteConsent).checked).toBe(false);
    expect(screen.getByRole("button", { name: t.sendRequest })).toBeTruthy();
  });

  it("AC3: shows the consent error, keeps the input and saves nothing", async () => {
    const t = await renderPage(locale);
    const before = await listLeads();
    fill(t);
    send(t);

    expect(await screen.findByText(t.errorConsent)).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(t.quoteFailed);
    expect(field(t.quoteName).value).toBe("Test Person");
    expect(field(t.quoteCountry).value).toBe("AT");
    expect(field(t.quoteMessage).value).toBe("Please send a quote.");
    expect(await listLeads()).toEqual(before);
  });

  it("AC6: shows a confirmation after a successful submission", async () => {
    const t = await renderPage(locale);
    fill(t);
    fireEvent.click(field(t.quoteConsent));
    send(t);

    expect((await screen.findByRole("status")).textContent).toBe(t.quoteSuccess);
    expect(screen.queryByRole("form")).toBeNull();
    expect((await listLeads()).at(-1)).toMatchObject({ country: "AT", salesTeam: "sales-dach" });
  });
});

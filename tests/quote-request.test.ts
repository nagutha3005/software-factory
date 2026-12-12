// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { submitQuoteRequest } from "@/app/[locale]/quote/actions";
import { getDictionary, locales } from "@/app/lib/i18n";
import { createLead, listCountries, listLeads } from "@/app/lib/services/crm";
import { seedPath } from "@/app/lib/services/store";
import teams from "@/mocks/crm/sales-teams.json";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "factory-data-"));
  process.env.DATA_DIR = dir;
});
afterEach(async () => {
  delete process.env.DATA_DIR;
  await rm(dir, { recursive: true, force: true });
});

const valid = {
  name: "Test Person",
  email: "Quote@Example.com",
  company: "Example GmbH",
  country: "DE",
  message: "Please send a quote.",
  consent: "on",
};

function submit(changes: Partial<Record<keyof typeof valid, string | undefined>> = {}) {
  const formData = new FormData();
  for (const [key, value] of Object.entries({ ...valid, ...changes })) {
    if (value !== undefined) formData.set(key, value);
  }
  return submitQuoteRequest({ status: "idle" }, formData);
}

async function expectRejected(changes: Parameters<typeof submit>[0], field: string) {
  const before = await listLeads();
  const state = await submit(changes);
  expect(state.status).toBe("error");
  expect(state.status === "error" && Object.keys(state.errors)).toEqual([field]);
  expect(await listLeads()).toEqual(before);
}

describe("Quote request", () => {
  it("AC2: saves exactly one lead with country, consent, timestamp and team, leaving the seed file alone", async () => {
    const seed = await readFile(seedPath("crm/leads.json"), "utf8");
    const before = await listLeads();
    const start = Date.now();

    expect(await submit()).toEqual({ status: "success" });

    const after = JSON.parse(await readFile(path.join(dir, "crm/leads.json"), "utf8"));
    expect(after).toHaveLength(before.length + 1);
    expect(after.at(-1)).toMatchObject({
      name: "Test Person",
      email: "quote@example.com",
      company: "Example GmbH",
      country: "DE",
      message: "Please send a quote.",
      source: "quote-form",
      consent: true,
      salesTeam: "sales-dach",
    });
    expect(Date.parse(after.at(-1).consentAt)).toBeGreaterThanOrEqual(start);
    expect(await readFile(seedPath("crm/leads.json"), "utf8")).toBe(seed);
  });

  it("AC3: rejects a submission without consent and saves nothing", async () => {
    await expectRejected({ consent: undefined }, "consent");
    await expectRejected({ consent: "false" }, "consent");
  });

  it("AC3: the CRM service itself refuses a lead with a country but no consent", async () => {
    const before = await listLeads();
    await expect(createLead({ ...valid, consent: false, source: "test" })).rejects.toThrow("consent");
    expect(await listLeads()).toEqual(before);
  });

  it.each([
    ["missing name", { name: undefined }, "name"],
    ["blank name", { name: "   " }, "name"],
    ["missing message", { message: "" }, "message"],
    ["invalid email", { email: "not-an-address" }, "email"],
    ["missing country", { country: "" }, "country"],
    ["unsupported country", { country: "XX" }, "country"],
    ["overlong message", { message: "x".repeat(2001) }, "message"],
  ])("AC4: rejects a submission with %s", async (_case, changes, field) => {
    await expectRejected(changes, field);
  });

  it.each([
    ["DE", "sales-dach"],
    ["FR", "sales-europe"],
    ["US", "sales-americas"],
    ["JP", "sales-apac"],
    ["BR", "sales-international"],
  ])("AC5: routes %s to %s", async (country, team) => {
    await submit({ country });
    expect((await listLeads()).at(-1)).toMatchObject({ country, salesTeam: team });
  });

  it("AC5: the mapping only assigns supported countries, and each has a name in both languages", async () => {
    const countries = await listCountries();
    for (const code of Object.keys(teams.assignments)) expect(countries).toContain(code);
    for (const locale of locales) {
      expect(Object.keys(getDictionary(locale).countryNames).sort()).toEqual([...countries].sort());
    }
  });
});

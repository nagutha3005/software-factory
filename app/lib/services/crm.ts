// LOCAL STAND-IN – replace with real system
// Leads (CRM). Nothing is ever sent anywhere. Server-side only.
import { randomUUID } from "node:crypto";
import { readJson, updateJson } from "./store";

const FILE = "crm/leads.json";
const TEAMS_FILE = "crm/sales-teams.json";

export interface NewLead {
  name: string;
  email: string;
  company: string;
  message: string;
  source: string;
  /** Country code. A lead with a country needs consent and is routed to a sales team. */
  country?: string;
  consent?: boolean;
}

export interface Lead extends NewLead {
  id: string;
  createdAt: string;
  status: "new" | "contacted" | "closed";
  consentAt?: string;
  salesTeam?: string;
}

interface SalesTeams {
  countries: string[];
  assignments: Record<string, string>;
  defaultTeam: string;
}

export function listLeads(): Promise<Lead[]> {
  return readJson<Lead[]>(FILE);
}

/** Codes of the countries we accept requests from. */
export async function listCountries(): Promise<string[]> {
  return (await readJson<SalesTeams>(TEAMS_FILE)).countries;
}

async function routeToTeam(country: string): Promise<string> {
  const { countries, assignments, defaultTeam } = await readJson<SalesTeams>(TEAMS_FILE);
  if (!countries.includes(country)) throw new Error("A lead needs a supported country");
  return assignments[country] ?? defaultTeam;
}

export async function createLead(input: NewLead): Promise<Lead> {
  const lead: Lead = {
    id: `lead-${randomUUID()}`,
    createdAt: new Date().toISOString(),
    status: "new",
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    company: input.company.trim(),
    message: input.message.trim(),
    source: input.source.trim(),
  };
  if (!lead.name || !lead.message) throw new Error("A lead needs a name and a message");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) throw new Error("A lead needs a valid email address");
  if (input.country !== undefined) {
    if (input.consent !== true) throw new Error("A lead with a country needs consent");
    lead.country = input.country;
    lead.salesTeam = await routeToTeam(input.country);
    lead.consent = true;
    lead.consentAt = lead.createdAt;
  }
  await updateJson<Lead[]>(FILE, (leads) => [...leads, lead]);
  return lead;
}

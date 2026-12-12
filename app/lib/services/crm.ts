// LOCAL STAND-IN – replace with real system
// Leads (CRM). Nothing is ever sent anywhere. Server-side only.
import { randomUUID } from "node:crypto";
import { readJson, updateJson } from "./store";

const FILE = "crm/leads.json";

export interface NewLead {
  name: string;
  email: string;
  company: string;
  message: string;
  source: string;
}

export interface Lead extends NewLead {
  id: string;
  createdAt: string;
  status: "new" | "contacted" | "closed";
}

export function listLeads(): Promise<Lead[]> {
  return readJson<Lead[]>(FILE);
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
  await updateJson<Lead[]>(FILE, (leads) => [...leads, lead]);
  return lead;
}

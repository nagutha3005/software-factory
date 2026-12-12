"use server";

import { readQuoteValues, validateQuote, type QuoteState } from "@/app/lib/quoteRequest";
import { createLead, listCountries } from "@/app/lib/services/crm";

export async function submitQuoteRequest(previous: QuoteState, formData: FormData): Promise<QuoteState> {
  const values = readQuoteValues(formData);
  const errors = validateQuote(values, await listCountries());
  if (Object.keys(errors).length > 0) {
    const attempt = previous.status === "error" ? previous.attempt + 1 : 1;
    return { status: "error", errors, values, attempt };
  }
  await createLead({ ...values, source: "quote-form" });
  return { status: "success" };
}

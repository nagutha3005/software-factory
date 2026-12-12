// Validation of the quote request form. The server action applies it to every submission.

export const maxLengths = { name: 100, email: 254, company: 200, message: 2000 } as const;

export interface QuoteValues {
  name: string;
  email: string;
  company: string;
  country: string;
  message: string;
  consent: boolean;
}

export type QuoteField = keyof QuoteValues;
export type QuoteError = "invalid" | "tooLong";
export type QuoteErrors = Partial<Record<QuoteField, QuoteError>>;

export type QuoteState =
  | { status: "idle" }
  | { status: "success" }
  | { status: "error"; errors: QuoteErrors; values: QuoteValues; attempt: number };

export function readQuoteValues(formData: FormData): QuoteValues {
  const text = (field: QuoteField) => {
    const value = formData.get(field);
    return typeof value === "string" ? value.trim() : "";
  };
  return {
    name: text("name"),
    email: text("email"),
    company: text("company"),
    country: text("country"),
    message: text("message"),
    consent: formData.get("consent") === "on",
  };
}

export function validateQuote(values: QuoteValues, countries: readonly string[]): QuoteErrors {
  const errors: QuoteErrors = {};
  if (!values.name) errors.name = "invalid";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) errors.email = "invalid";
  if (!countries.includes(values.country)) errors.country = "invalid";
  if (!values.message) errors.message = "invalid";
  if (!values.consent) errors.consent = "invalid";
  for (const field of ["name", "email", "company", "message"] as const) {
    if (values[field].length > maxLengths[field]) errors[field] = "tooLong";
  }
  return errors;
}

"use client";

import { useActionState } from "react";
import { submitQuoteRequest } from "@/app/[locale]/quote/actions";
import { getDictionary, type Locale } from "@/app/lib/i18n";
import { maxLengths, type QuoteField, type QuoteState } from "@/app/lib/quoteRequest";

interface Props {
  locale: Locale;
  countries: readonly string[];
}

const initialState: QuoteState = { status: "idle" };

export function QuoteForm({ locale, countries }: Props) {
  const t = getDictionary(locale);
  const [state, formAction, pending] = useActionState(submitQuoteRequest, initialState);

  if (state.status === "success") return <p role="status">{t.quoteSuccess}</p>;

  const failed = state.status === "error" ? state : undefined;
  const values = failed?.values;
  const names: Record<string, string> = t.countryNames;
  const options = countries
    .map((code) => ({ code, name: names[code] ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const messages: Record<QuoteField, string> = {
    name: t.errorName,
    email: t.errorEmail,
    company: t.errorTooLong,
    country: t.errorCountry,
    message: t.errorMessage,
    consent: t.errorConsent,
  };

  const invalid = (field: QuoteField) =>
    failed?.errors[field] ? { "aria-invalid": true, "aria-describedby": `quote-${field}-error` } : {};
  const error = (field: QuoteField) =>
    failed?.errors[field] && (
      <p id={`quote-${field}-error`} className="field-error">
        {failed.errors[field] === "tooLong" ? t.errorTooLong : messages[field]}
      </p>
    );

  return (
    // React resets a form after its action. The new key remounts it with the entered values as defaults.
    // noValidate: errors come from the server, in the page's language rather than the browser's.
    <form key={failed?.attempt ?? 0} className="quote-form" action={formAction} aria-label={t.requestQuote} noValidate>
      {failed && <p role="alert">{t.quoteFailed}</p>}
      <label>
        {t.quoteName}
        <input type="text" name="name" autoComplete="name" maxLength={maxLengths.name} defaultValue={values?.name} {...invalid("name")} />
      </label>
      {error("name")}
      <label>
        {t.quoteEmail}
        <input type="email" name="email" autoComplete="email" maxLength={maxLengths.email} defaultValue={values?.email} {...invalid("email")} />
      </label>
      {error("email")}
      <label>
        {t.quoteCompany}
        <input type="text" name="company" autoComplete="organization" maxLength={maxLengths.company} defaultValue={values?.company} {...invalid("company")} />
      </label>
      {error("company")}
      <label>
        {t.quoteCountry}
        <select name="country" defaultValue={values?.country ?? ""} {...invalid("country")}>
          <option value="">{t.chooseCountry}</option>
          {options.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {error("country")}
      <label>
        {t.quoteMessage}
        <textarea name="message" rows={6} maxLength={maxLengths.message} defaultValue={values?.message} {...invalid("message")} />
      </label>
      {error("message")}
      <label className="consent">
        <input type="checkbox" name="consent" defaultChecked={values?.consent ?? false} {...invalid("consent")} />
        {t.quoteConsent}
      </label>
      {error("consent")}
      <button type="submit" disabled={pending}>
        {t.sendRequest}
      </button>
    </form>
  );
}

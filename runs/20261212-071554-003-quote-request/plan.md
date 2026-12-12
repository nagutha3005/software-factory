# Plan: quote request form with consent and routing by country

**Note:** AC5 refers to a country-to-team mapping in the mock data, but `mocks/` contains none. This plan adds an invented one, so please check it against what you intended.

## Files

| File | Change |
|---|---|
| `mocks/crm/sales-teams.json` (new) | Supported countries, their team assignments and the default team |
| `app/lib/services/crm.ts` | Add `listCountries()`, the team lookup and the new lead fields |
| `app/lib/quoteRequest.ts` (new) | Validation of the submitted `FormData` and the form state types |
| `app/[locale]/quote/actions.ts` (new) | `"use server"` action `submitQuoteRequest` |
| `app/[locale]/quote/page.tsx` (new) | Server page: heading and form, with the country codes from the CRM service |
| `app/components/QuoteForm.tsx` (new) | `"use client"` form using `useActionState` |
| `app/components/Header.tsx` | Add a "Request a quote" navigation link |
| `app/lib/i18n.ts` | English and German labels, consent text, country names, errors and confirmation |
| `app/globals.css` | Minimal form layout |
| `tests/quote-request.test.ts` (new) | Server-side tests (node environment) |
| `tests/quote-form.test.tsx` (new) | Rendering and message tests (jsdom) |

## Approach

**Mapping (`sales-teams.json`)**

| Countries | Team |
|---|---|
| DE, AT, CH | `sales-dach` |
| FR, GB, IT, NL, PL | `sales-europe` |
| US, CA, MX | `sales-americas` |
| CN, IN, JP | `sales-apac` |
| AU, BR, ZA (supported, no assignment) | default: `sales-international` |

The file holds `countries`, `assignments` (country to team) and `defaultTeam`.

**CRM service**
- Add `country`, `consentAt` and `salesTeam` to `Lead`, plus `consent: true`. They are optional, so the existing seed leads and `createLead` callers stay valid.
- When `createLead` is given a country, it rejects unsupported codes and requires consent. It sets `consentAt` and `salesTeam` itself, so the client cannot choose either.
- Writes still go through `updateJson` into `.data/`.

**Validation and action**
- Trim all values and check them on the server:
  - name and message are not empty
  - the email address is valid
  - the country is in the supported list
  - the consent checkbox is checked
  - all text fields are within length limits
- On failure, return error codes and the entered values, and save nothing.
- On success, call `createLead` once with `source: "quote-form"` and return a success state.

**Form**
- Fields are name, email, company, country (with an empty "please choose" option), message and consent, which starts unchecked.
- Set `noValidate`, so errors come from the server and appear in the page's language, not the browser's.
- After an error, keep the entered values. React 19 resets forms after an action, so the form is re-keyed to restore them, including the country select.
- While submitting, disable the button to avoid duplicate leads.
- Country names come from `i18n.ts`. The form imports no services, only types.
- Before writing the action, check `node_modules/next/dist/docs/app/guides/forms.md`.

## Tests

Server tests use a temporary `DATA_DIR`. Form tests mock the action.

| AC | Test |
|---|---|
| AC1 | Render the form in `en` and `de`: all fields, labels, consent text and country options are translated, and consent is unchecked |
| AC2 | A valid submission adds exactly one lead with country, consent, `consentAt` and `salesTeam`. The seed file is byte-for-byte unchanged |
| AC3 | Submitting without consent returns the consent error and saves no lead. The form shows that error in both languages |
| AC4 | Table-driven cases: missing name, missing message, invalid email, missing country, unsupported country. Each is rejected and saves nothing |
| AC5 | One country from each region gets its team, and BR gets the default. All assigned countries are supported, and every supported country has a name in both languages |
| AC6 | After a success state, the confirmation appears in `en` and `de` |

Finish with `npm run verify`.

## Assumptions
- The list of countries, team names and assignments above is invented.
- Company is optional, since AC4 does not list it as required. The other fields and consent are required.
- "Routing" means storing the assigned team on the lead. No email or notification is sent.
- The page is at `/{locale}/quote`, linked from the header.
- The consent text is a short statement that the data may be stored and used to answer the request. It has not been legally reviewed, and there is no privacy policy page.
- Spam protection, rate limiting and a lead management view are out of scope.
- No new dependencies are needed.

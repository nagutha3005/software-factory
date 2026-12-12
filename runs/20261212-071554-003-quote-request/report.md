# Quote request form in English and German with a consent checkbox that saves the lead locally and assigns it to a sales team by country

**Outcome: done** (area 05)

## What was produced

There is now a quote request form at `/en/quote` and `/de/quote`, linked from the header as "Request a quote" / "Angebot anfragen".

- **Form:** It has name, email, company (optional), country, message and a consent checkbox that starts unchecked. Labels, country names, errors and the confirmation are in English and German.
- **Checks:** The server rejects a missing name or message, an invalid email address, a missing or unsupported country, missing consent and overlong text. After an error, the entered values stay in the form.
- **Saving:** A valid request is saved as a new lead in `.data/`, with the country, consent, consent time and sales team. Nothing is emailed or sent anywhere.
- **Routing:** The team is chosen from the country, using the new file `mocks/crm/sales-teams.json`:

| Countries | Team |
|---|---|
| Germany, Austria, Switzerland (DE, AT, CH) | `sales-dach` |
| France, United Kingdom, Italy, Netherlands, Poland (FR, GB, IT, NL, PL) | `sales-europe` |
| United States, Canada, Mexico (US, CA, MX) | `sales-americas` |
| China, India, Japan (CN, IN, JP) | `sales-apac` |
| Australia, Brazil, South Africa (AU, BR, ZA) | `sales-international` (default) |

`npm run verify` passed on the first of three attempts, and every acceptance criterion is named in a new test.

## What is open

- **Please confirm the routing table.** The acceptance criteria refer to a country-to-team mapping in the mock data, but the plan found none. The countries, team names and assignments above are invented.
- **Consent wording needs review.** The text is "I agree that my details are stored and used to answer my request." It has not been legally reviewed, and there is no privacy policy page.
- **Consent record is limited.** A lead stores that consent was given and when, but not the wording or language the person saw. Add these if you need to show later what was agreed to.
- **No spam protection or rate limiting.** Add these before a form like this is opened to the public.
- **No way to view leads on the site.** "Routing" only records the team on the lead; nobody is notified.
- **Browser check:** the check results include no run in a real browser, so please open both pages and look at the layout.

## Assumptions

- Company is optional; all other fields and consent are required.
- Storing the assigned team on the lead is enough to count as routing it.
- Only the 17 countries listed above can be selected.
- Text limits are 100 characters for name, 254 for email, 200 for company and 2,000 for the message.
- The consent requirement in the CRM service applies to leads that have a country, which includes every quote request. Leads created without a country work as before.

## Local stand-ins used

- CRM: leads are saved to a local file. Nothing reaches a real CRM and nobody is notified.

## Acceptance criteria

- AC1: AC1: A quote request form renders under both /en and /de with fields for name, email, company, country (selected from a list), message and an initially unchecked consent checkbox, with all labels and texts in the page's language.
- AC2: AC2: Submitting valid data with consent given saves exactly one new lead through the CRM service into .data/, including the country, the consent with its timestamp and the assigned sales team, and leaves mocks/crm/leads.json unchanged.
- AC3: AC3: A submission without consent is rejected by server-side validation, no lead is saved and an error message is shown in the page's language.
- AC4: AC4: A submission with a missing name or message, an invalid email address, or a missing or unsupported country is rejected on the server and no lead is saved.
- AC5: AC5: The saved lead's sales team follows the country-to-team mapping in the mock data: countries in different regions go to their respective teams, and a supported country without a specific assignment goes to a default team.
- AC6: AC6: After a successful submission the user sees a confirmation in the page's language.

## How it was checked

`npm run verify` passed on attempt 1 of 3, run by the runner. Every criterion is named in a new test.
Full log: [verify.log](verify.log). Browser tests are not part of verify.

## Changed files

```
A	app/[locale]/quote/actions.ts
A	app/[locale]/quote/page.tsx
M	app/components/Header.tsx
A	app/components/QuoteForm.tsx
M	app/globals.css
M	app/lib/i18n.ts
A	app/lib/quoteRequest.ts
M	app/lib/services/crm.ts
A	mocks/crm/sales-teams.json
A	tests/quote-form.test.tsx
A	tests/quote-request.test.ts
A	tickets/003-quote-request.md
```

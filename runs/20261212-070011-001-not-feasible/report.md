# Send a real announcement email about the EX 960.24 power supply to all customers

**Outcome: not feasible** (area 05). Nothing was built.

## Why

The ticket explicitly requires sending a real email to real customers. That means sending something outside and using real customer data, and the repository rules forbid both. The EX 960.24 is in the mock product data, but the code search of app/ and mocks/ found no mail service. The addresses it showed in the mock users and leads are invented example.com ones, so a local stand-in could not honestly show that any customer received the email.

## What is needed

- A real email delivery service with credentials and a verified sender domain
- A real customer recipient list with consent to receive marketing email, plus unsubscribe handling
- Approval of the English and German announcement text, and someone authorised to send it outside the factory
- Alternative as a new or rewritten ticket: generate an English and German EX 960.24 announcement preview from the PIM data and write it to a local outbox in .data/ for example.com recipients, sending nothing

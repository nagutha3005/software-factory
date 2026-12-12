# Mock data

Everything here is invented and stands in for real systems. Never add real customer data or credentials.

The services in `app/lib/services/` read these files. Changes made while the app runs are written to `.data/`
(set `DATA_DIR` to move it); delete that folder to start again from this data.

Test logins (dummy passwords, valid only against these files):

| Email | Password | Role |
|---|---|---|
| customer@example.com | demo-customer-password | customer |
| partner@example.com | demo-partner-password | partner |
| admin@example.com | demo-admin-password | admin |

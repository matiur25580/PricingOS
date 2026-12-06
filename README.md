# PricingOS

Enterprise pricing and quotation workspace for B2B sales and finance teams.

## Milestone status

1. **Enterprise foundation** — typed React/Vite and Express workspaces, validated configuration, API health, security defaults and CI.
2. **Identity and organization tenancy** — account registration/login, salted password hashing, short-lived access JWTs, rotating HttpOnly refresh sessions, organization provisioning, membership and role checks.
3. **Pricing catalog and price books** — tenant-scoped product catalog, currency-specific price books, effective-dated price entries and organization-scoped audit events.
4. **Quotes and discount governance** — versioned quote snapshots, price-book-derived totals, a deterministic 10% discount approval threshold and separation-of-duties decisions.
5. **Pricing intelligence** — planned: portfolio reporting and commercial performance analytics.

Capabilities are considered implemented only when represented in code and validated. See [pricing catalog and price books](docs/pricing-catalog-and-price-books.md) and [identity and tenancy design](docs/identity-and-tenancy.md).

## Local development

Use Node.js 22+, MongoDB, and a local `.env` based on `.env.example`. Set a unique `JWT_SECRET` (32+ characters). Then run `npm install` and `npm run dev`. The API listens on port 4000 and Vite on port 5173 by default.

Use synthetic data only. MFA, email verification, password recovery, rate limiting, external SSO and independent security review are not included.

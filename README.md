# PricingOS

Enterprise pricing and quotation workspace for B2B sales and finance teams.

PricingOS is planned to help teams govern product pricing, price books, discount approvals, quote versions, margin checks and commercial performance. This repository is being initialized through independently reviewable milestones; planned capabilities are not represented as implemented until delivered and validated.

## Milestone status

1. **Enterprise foundation** — typed React/Vite and Express workspaces, validated configuration, API health, secure defaults and CI.
2. **Identity and organization tenancy** — planned: account sessions, organization membership, role-based access and tenant isolation.
3. **Pricing catalog and price books** — planned: product configuration, currency-aware price books and effective-date controls.
4. **Quotes and discount governance** — planned: versioned quotes, approval workflows and explainable margin guardrails.
5. **Pricing intelligence** — planned: portfolio reporting and commercial performance analytics.

## Local development

Use Node.js 22+, MongoDB, and a local `.env` based on `.env.example`. Then run `npm install` and `npm run dev`. The API listens on port 4000 and Vite on port 5173 by default.

Use synthetic data only. Do not commit credentials or customer pricing information.

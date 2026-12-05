# PricingOS API

Express 5 + TypeScript API foundation. Run `npm run dev:api` from the repository root after configuring `.env` and starting MongoDB.

- `GET /api/v1/health` reports process health without implying database readiness.
- Runtime configuration is validated at startup in `src/config/env.ts`.
- Helmet, bounded JSON parsing, explicit CORS and a centralized JSON error boundary are enabled.

Domain collections and pricing workflows are introduced only in their corresponding milestones.

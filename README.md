# PricingOS

Enterprise pricing and quotation workspace for B2B sales and finance teams.

## Milestone status

1. **Enterprise foundation** — typed React/Vite and Express workspaces, validated configuration, API health, security defaults and CI.
2. **Identity and organization tenancy** — account registration/login, salted password hashing, short-lived access JWTs, rotating HttpOnly refresh sessions, organization provisioning, membership and role checks.
3. **Pricing catalog and price books** — tenant-scoped product catalog, currency-specific price books, effective-dated price entries and organization-scoped audit events.
4. **Quotes and discount governance** — versioned quote snapshots, price-book-derived totals, a deterministic 10% discount approval threshold and separation-of-duties decisions.
5. **Pricing intelligence** — tenant-scoped quote-snapshot analytics by currency, discount bands, approval exposure and top quoted products, with bounded date windows and finance/pricing role access.

Capabilities are considered implemented only when represented in code and validated. See [API reference](docs/API.md), [security baseline](docs/SECURITY.md), [security test matrix](docs/security-test-matrix.md), [architecture](docs/architecture.md), [pricing catalog and price books](docs/pricing-catalog-and-price-books.md), [identity and tenancy design](docs/identity-and-tenancy.md), [quotes and discount governance](docs/quotes-and-discount-governance.md) and [pricing intelligence](docs/pricing-intelligence.md).

## Local development

Use Node.js 22+, MongoDB, and a local `.env` based on `.env.example`. Set a unique `JWT_SECRET` (32+ characters). Then run `npm install` and `npm run dev`. The API listens on port 4000 and Vite on port 5173 by default.

Use synthetic data only. MFA, email verification, password recovery, rate limiting, external SSO and independent security review are not included.

---

## Enterprise project guide

### Product positioning
Pricing and commercial teams govern price books, segment pricing, approvals, discount exceptions, quote reviews, margin insights and pricing experiments.

### Capability map
- Pricing strategy command center
- Product and offer catalog
- Price book and version history
- Segment and regional price lists
- Approval and exception queue
- Discount governance workspace
- Quote review pipeline
- Price realization analytics
- Margin and contribution analysis
- Experiment and test register
- Competitive intelligence notes
- Pricing audit and reporting

### Architecture and engineering approach
Build on the repository's existing React, TypeScript, Express and MongoDB/Mongoose foundation. Keep domain rules and authorization in the API, validate untrusted input at boundaries, and preserve tenant scope and auditable workflow decisions where implemented.

### Security and operational guidance
- Keep production secrets outside source control; use managed secret injection and HTTPS.
- Apply least privilege, bounded pagination, validated lifecycle transitions and server-side authorization.
- Treat the frontend as a user-experience layer, not a security boundary.
- The feature and integration boundaries documented in the milestone notes remain authoritative.

### Quality gates
Run the repository's documented typecheck, test, lint/format and build commands before release. Verify CI against the exact commit being reviewed.

### Industry-aligned roadmap candidates
Potential future investments include SSO/MFA, lifecycle-based provisioning, event-driven integrations with retry/idempotency contracts, richer observability and service objectives, accessibility verification, retention controls, recovery exercises and threat-model review. These are candidates, not claims of delivered functionality.

## Illustrative dashboard gallery

The 12 dashboard concepts below are arranged in a **single vertical column**. All records, counts and chart values are fictional sample data. These are illustrative mockups, not captured product screenshots, live metrics or proof that every pictured workflow is implemented.

![PricingOS — 12 illustrative dashboard concepts](docs/assets/dashboard-gallery.svg)

1. **Pricing strategy command center** — A concept view showing the workflow context, operational signals and review priorities for pricing strategy command center.
2. **Product and offer catalog** — A concept view showing the workflow context, operational signals and review priorities for product and offer catalog.
3. **Price book and version history** — A concept view showing the workflow context, operational signals and review priorities for price book and version history.
4. **Segment and regional price lists** — A concept view showing the workflow context, operational signals and review priorities for segment and regional price lists.
5. **Approval and exception queue** — A concept view showing the workflow context, operational signals and review priorities for approval and exception queue.
6. **Discount governance workspace** — A concept view showing the workflow context, operational signals and review priorities for discount governance workspace.
7. **Quote review pipeline** — A concept view showing the workflow context, operational signals and review priorities for quote review pipeline.
8. **Price realization analytics** — A concept view showing the workflow context, operational signals and review priorities for price realization analytics.
9. **Margin and contribution analysis** — A concept view showing the workflow context, operational signals and review priorities for margin and contribution analysis.
10. **Experiment and test register** — A concept view showing the workflow context, operational signals and review priorities for experiment and test register.
11. **Competitive intelligence notes** — A concept view showing the workflow context, operational signals and review priorities for competitive intelligence notes.
12. **Pricing audit and reporting** — A concept view showing the workflow context, operational signals and review priorities for pricing audit and reporting.

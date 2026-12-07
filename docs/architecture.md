# Architecture baseline

## Workspace boundaries

- `apps/web`: React + TypeScript UI, built with Vite.
- `apps/api`: Express + TypeScript API.
- MongoDB/Mongoose persists identity, organizations, memberships, sessions, products, price books, price entries and audit events.

## API conventions

- Version routes under `/api/v1`.
- Return structured JSON errors with stable machine-readable codes.
- Validate environment variables at process startup.
- Apply Helmet, bounded JSON parsing and explicit credentialed CORS.
- Health checks do not depend on MongoDB availability.

## Security and tenancy

- Passwords use scrypt with independent random salts.
- Access JWTs are short-lived and signed with HMAC-SHA256; protected requests also check persisted session and active account state.
- Refresh tokens are opaque random values, stored as SHA-256 digests and rotated atomically.
- Refresh cookies are HttpOnly, SameSite=Strict and Secure in production.
- Membership is resolved server-side for every organization-scoped request.
- Do not commit secrets or real customer pricing data. Use synthetic data.

## Current limitations

No MFA/SSO, email verification, password reset, rate limiting, account lockout, invitation delivery, key rotation, independent security review, FX conversion, tax calculation, invoicing, recognized-revenue reporting or production deployment configuration. Pricing intelligence is quote-snapshot analysis only; it does not infer recognized revenue or margin.


## Milestone 3 — pricing catalog and price books

- Products and price books use organization-scoped unique identifiers and compound query indexes.
- Price book entries reference an active product from the same organization and inherit the book currency.
- Price entry periods must fit within the parent book period. Overlapping periods for the same product and book are rejected.
- Product, book and price-entry writes are restricted to owner/admin/pricing_manager and append audit events.
- Currency conversion and quote/discount workflows are intentionally deferred.


## Milestone 5 — pricing intelligence

- `GET /api/v1/organizations/:organizationId/pricing-intelligence?from=YYYY-MM-DD&to=YYYY-MM-DD` returns organization-scoped commercial summaries for owner, admin, pricing_manager and finance memberships.
- The default window is the trailing 90 UTC calendar days. Explicit windows are inclusive and limited to 366 days; requests matching more than 5,000 quotes must narrow the period.
- Summaries use each quote's current version and report quote counts, gross snapshot value, discount value, net quoted value, pending-approval value, approved/accepted value and weighted discount percentage.
- Discount bands classify quotes by maximum line discount. Top quoted products are ranked within their currency by snapshot line value.
- Currency groups are never combined. Taxes, FX conversion, cost/margin, recognized revenue, payments and actual realized outcomes are not inferred.
- The React pricing intelligence workspace supports a date filter and clearly labels the data as quote snapshots. It is read-only and does not modify quotes or approvals.
- Analytics are computed from the tenant's quote records at request time; no materialized analytics store or background refresh job is introduced in this milestone.

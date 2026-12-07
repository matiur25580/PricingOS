# Architecture baseline

## Workspace boundaries

- `apps/web`: React + TypeScript UI, built with Vite.
- `apps/api`: Express + TypeScript API.
- MongoDB/Mongoose persists identity, organizations, memberships, sessions, products, price books, price entries, quotes and audit events.

## API conventions

- Version routes under `/api/v1`.
- Return structured JSON errors with stable machine-readable codes.
- Validate environment variables at process startup and request bodies at route boundaries.
- Apply Helmet, bounded JSON parsing and explicit credentialed CORS.
- Health endpoint confirms process liveness only, not MongoDB readiness.
- See [API reference](API.md) for the current implemented route and response contract.

## Security and tenancy

- Passwords use scrypt with independent random salts.
- Access JWTs use HMAC-SHA256, strict canonical base64url parsing and claim validation; protected requests also check persisted session and active account state.
- Refresh tokens are opaque random values, stored as SHA-256 digests and rotated atomically.
- Refresh cookies are HttpOnly, SameSite=Strict and Secure in production.
- Membership is resolved server-side for every organization-scoped request; role gates are enforced by the API.
- Never trust client-supplied organization IDs, prices, currency, product identity snapshots or quote totals.
- Do not commit secrets or real customer pricing data. Use synthetic data.

## Current limitations

No MFA/SSO, email verification, password reset, rate limiting, account lockout, invitation delivery, managed key rotation, independent security review, FX conversion, tax calculation, invoicing, recognized-revenue reporting, payment processing, realized margin analytics or production deployment configuration. Quote snapshots and audit records are application-level records, not cryptographically immutable or transactionally coupled.

## Milestone 3 — pricing catalog and price books

- Products and price books use organization-scoped unique identifiers and compound query indexes.
- Price book entries reference an active product from the same organization and inherit the book currency.
- Price entry periods must fit within the parent book period. Overlapping periods for the same product and book are rejected.
- Product, book and price-entry writes are restricted to owner/admin/pricing_manager and append audit events.
- Currency conversion and quote/discount workflows are intentionally deferred to later milestones.

## Milestone 4 — quotes and discount governance

- Quote versions snapshot product identity, price book code, currency, quantity, discount and line totals from tenant-owned effective prices.
- Maximum line discount above 10% requires approval; requester self-approval is blocked.
- Quote creation, versioning and decisions produce organization-scoped audit events.
- Quote snapshots are application-level versions; database immutability and concurrency-safe decision transactions are not implemented.

## Milestone 5 — pricing intelligence

- `GET /api/v1/organizations/:organizationId/pricing-intelligence?from=YYYY-MM-DD&to=YYYY-MM-DD` returns tenant-scoped quote snapshot summaries for owner/admin/pricing_manager/finance.
- Default window is trailing 90 UTC calendar days; explicit windows are inclusive and limited to 366 days; over 5,000 matching quotes require a narrower range.
- Currency groups are never combined. Metrics are quote snapshot pipeline values, not recognized revenue, cash collection, realized margin, tax or FX calculations.
- Analytics are computed from quote records at request time; no materialized store or background refresh is implemented.

# Quotes and discount governance

Milestone 4 adds organization-scoped quote drafts, immutable version snapshots and a deterministic discount approval gate.

## API
- `GET /api/v1/organizations/:organizationId/quotes?page=1&limit=25&status=draft`
- `POST /api/v1/organizations/:organizationId/quotes`
- `POST /api/v1/organizations/:organizationId/quotes/:quoteId/versions`
- `POST /api/v1/organizations/:organizationId/quotes/:quoteId/decision`

Quote input contains a title, optional customer reference, an active price book, an ISO-8601 effective date and 1–100 lines. Each line references an active product and supplies quantity and a discount percentage. Price, currency, product identity and line totals are snapshotted from the tenant's effective price book; clients cannot submit prices or organization identity.

## Approval rule
A maximum line discount above 10% sets the quote to `pending_approval`; 10% or below leaves it as a draft. Only owner, admin and pricing_manager memberships can decide. A requester cannot approve their own quote. Every decision and version creation produces an organization-scoped audit event. This threshold is a fixed initial policy, not configurable and not a substitute for finance/legal policy review.

## Monetary precision
Quote calculations use scaled integer units (10,000 units per whole currency unit) rather than binary floating-point arithmetic. Unit prices are read from Decimal128 snapshots, line gross amounts and discounts are calculated as integers, and each line discount is rounded half-up to four decimal places. Quote subtotals and discounts are accumulated in the same integer representation and serialized to Decimal128 only after calculation. Line and aggregate amounts outside the supported precision range are rejected with `INVALID_AMOUNT`.

## Boundaries
Totals are deterministic arithmetic over the stored price snapshots, with four decimal places. Taxes, FX, invoicing, customer delivery, signatures, external CRM/ERP integrations and margin/cost analytics are not implemented. Quote snapshots are application-level version records; database-level immutable storage and concurrency-safe approval transactions remain future hardening work. Use synthetic data only.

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
Totals are deterministic arithmetic over the stored price snapshots, with four decimal places. Taxes, FX, invoicing, customer delivery, signatures, external CRM/ERP integrations and margin/cost analytics are not implemented. Quote snapshots are application-level version records; database-level immutable storage remains future hardening work. Quote creation, revision and approval/rejection now run in MongoDB transactions that include the matching audit event. Catalog reads used to build a quote version share the same snapshot transaction, and writes use majority acknowledgement. Existing compare-and-set filters continue to guard tenant, observed version and approval state. Use synthetic data only.

## Transaction and audit integrity

Quote creation, quote revision and approval/rejection are each one transaction boundary:
- Quote and audit-event inserts commit together; an audit insert failure aborts the quote mutation.
- Quote revision and decision updates use the same session as their audit event, so a failed audit write cannot leave an unaudited state transition.
- Price-book, product and effective price-entry reads used to construct a quote version participate in the same snapshot transaction as the quote write.
- Transaction callbacks contain database work only. Do not add email, queue publication, HTTP response writes or other external side effects inside them because the MongoDB driver can retry a callback after transient transaction errors.
- Revision and approval writes retain compare-and-set predicates scoped to the organization and observed quote version/state. A stale or competing mutation returns a conflict rather than silently overwriting the newer state.

**Deployment requirement:** MongoDB multi-document transactions require a replica set or a sharded cluster. A standalone MongoDB server is not sufficient. Configure development, CI and production MongoDB endpoints accordingly before exercising these quote mutation endpoints.

**Validation:** CI provisions a single-node MongoDB replica set and runs integration coverage for quote creation/revision/approval rollback when audit writes fail, simultaneous approval attempts, and cross-organization read/write isolation. The transaction helper also has unit coverage for session propagation, failure propagation and session cleanup. Locally, the integration suite is skipped unless `MONGODB_URI` points to a replica-set-capable MongoDB instance.

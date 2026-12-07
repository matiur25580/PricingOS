# API reference — PricingOS Milestones 1–5

Base path: `/api/v1`. Requests and responses use JSON unless noted. Unknown paths return `404 { error: { code: "NOT_FOUND", message } }`. Protected routes require `Authorization: Bearer <access-token>`. Organization-scoped routes resolve active membership on the server; the organization ID in the path is only a selector.

## Health

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | `/health` | Public | Returns `status`, service identifier and timestamp. Process liveness only; it does not test MongoDB readiness. |

## Authentication and organization membership

| Method | Path | Access | Contract |
|---|---|---|---|
| POST | `/auth/register` | Public | Body: `name,email,password,organizationName`; creates account, organization, owner membership and session; returns access token, user and organization |
| POST | `/auth/login` | Public | Body: `email,password`; returns access token and user |
| POST | `/auth/refresh` | Refresh cookie | Reads HttpOnly `pricingos_refresh`, atomically rotates stored digest and returns a new access token/cookie |
| POST | `/auth/logout` | Public/idempotent | Revokes presented refresh session when present, clears cookie and returns 204 |
| POST | `/auth/logout-all` | Authenticated | Revokes all active sessions for current account, clears cookie and returns 204 |
| GET | `/auth/me` | Authenticated | Returns current user and active organization memberships |
| POST | `/auth/organizations` | Authenticated | Body: `name`; creates organization and owner membership |
| GET | `/auth/organizations/:organizationId/members` | Active member | Lists active members and roles |
| PATCH | `/auth/organizations/:organizationId/members/:userId/role` | Owner/admin | Body: `role`; admin, pricing_manager, sales, finance or viewer. Owner cannot be changed; admin cannot grant admin |

Passwords must be 12–128 characters. Emails are normalized to lowercase. Passwords use scrypt with independent random salts. Access tokens are short-lived HMAC-SHA256 JWTs with canonical base64url validation and strict claim checks. Protected requests also verify persisted session and active user state. Refresh tokens are opaque random values stored only as SHA-256 digests and rotated by conditional database update. Cookie is HttpOnly, SameSite=Strict, scoped to `/api/v1/auth`, and Secure in production.

## Authorization model

Roles: owner, admin, pricing_manager, sales, finance, viewer. Organization reads require active membership. Product, price book, price entry and quote writes require owner/admin/pricing_manager. Quote approval decisions also require one of those roles and block requester self-approval. Pricing intelligence permits owner/admin/pricing_manager/finance. Membership role changes are owner/admin only; admins cannot grant admin. Every tenant query/write derives `organizationId` from the server-resolved membership, never a client-supplied body field.

## Product catalog

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | `/organizations/:organizationId/products?page=1&limit=25&status=&category=&q=` | Active member | Tenant-scoped product page; search matches SKU/name; page ≥1, limit capped at 100 |
| POST | `/organizations/:organizationId/products` | Owner/admin/pricing_manager | Required: `sku,name,category`; optional description, baseUnit (default unit), status (draft/active/archived) |
| PATCH | `/organizations/:organizationId/products/:productId` | Owner/admin/pricing_manager | Partial name/description/category/baseUnit/status update; SKU is immutable through this endpoint |

SKU is normalized uppercase and restricted to 2–48 alphanumeric/dot/underscore/hyphen characters; unique within organization. Product name max 180, description max 1,200, category max 100, base unit max 32.

## Price books and entries

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | `/organizations/:organizationId/price-books?page=1&limit=25&status=&currency=` | Active member | Tenant-scoped page, newest effective period first; limit capped at 100 |
| POST | `/organizations/:organizationId/price-books` | Owner/admin/pricing_manager | Required: `code,name,currency,effectiveFrom`; optional description, region, status (draft/active/archived), effectiveTo |
| PATCH | `/organizations/:organizationId/price-books/:priceBookId` | Owner/admin/pricing_manager | Partial name/description/region/status/effective period; cannot shrink period around existing entries |
| GET | `/organizations/:organizationId/price-books/:priceBookId/entries?page=1&limit=25&effectiveAt=` | Active member | Tenant/book-scoped entry page; optional effectiveAt filter |
| POST | `/organizations/:organizationId/price-books/:priceBookId/entries` | Owner/admin/pricing_manager | Required: `productId,unitPrice,effectiveFrom`; optional minimumQuantity (default 1), effectiveTo |
| PATCH | `/organizations/:organizationId/price-books/:priceBookId/entries/:entryId` | Owner/admin/pricing_manager | Partial unitPrice/minimumQuantity/effective period; product and currency are immutable |

Price-book code is unique per organization. Currency is a three-letter uppercase code. Price amounts are non-negative decimal strings with up to four fractional digits, persisted as MongoDB Decimal128. Entry product must be active and in the same organization; currency is inherited from the book. Entry periods must fit within the book period and cannot overlap for the same product/book. Effective dates use ISO-8601 datetime strings with timezone offsets. Minimum quantity is an integer from 1 to 100,000,000.

## Quotes and discount governance

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | `/organizations/:organizationId/quotes?page=1&limit=25&status=` | Active member | Tenant-scoped quote page; limit capped at 100 |
| POST | `/organizations/:organizationId/quotes` | Owner/admin/pricing_manager | Creates quote and version 1; body: title, optional customerReference, priceBookId, effectiveAt, 1–100 lines |
| POST | `/organizations/:organizationId/quotes/:quoteId/versions` | Owner/admin/pricing_manager | Creates a new quote version; accepted/expired quotes cannot be revised. The update atomically compares the observed version and status; stale concurrent revisions return 409 `QUOTE_CHANGED_CONCURRENTLY` |
| POST | `/organizations/:organizationId/quotes/:quoteId/decision` | Owner/admin/pricing_manager | Body: decision approve/reject and optional note (max 1,000); requester cannot decide own quote. The decision atomically requires the same current version and pending approval state; stale or competing decisions return 409 `QUOTE_CHANGED_CONCURRENTLY` |

Each line requires productId and integer quantity (1–1,000,000); discountPercent defaults to 0 and must be 0–100. Price, currency, product identity and totals are snapshotted from the active tenant price book; clients cannot supply price or organization identity. A maximum line discount above 10% requires approval; 10% or below does not. This is a fixed initial policy, not a configurable policy engine. Quote status includes draft, pending_approval, approved, rejected, sent, accepted and expired. Version creation and approval decisions emit organization-scoped audit events.

## Pricing intelligence — Milestone 5

| Method | Path | Access | Contract |
|---|---|---|---|
| GET | `/organizations/:organizationId/pricing-intelligence?from=YYYY-MM-DD&to=YYYY-MM-DD` | Owner/admin/pricing_manager/finance | Read-only tenant analytics derived from current quote snapshots |

Omitting both dates selects the trailing 90 UTC calendar days. Explicit dates are inclusive UTC calendar dates and limited to 366 days. Invalid, reversed or overlong windows return `400 INVALID_DATE_RANGE`; more than 5,000 matching quotes return `422 RANGE_TOO_LARGE`. Response includes quote counts, per-currency gross/discount/net quote snapshot value, pending approval and approved/accepted exposure, weighted discount percentage, discount bands and top quoted products. Currency groups are never combined. These are quote pipeline snapshots, not recognized revenue, cash collection, realized margin, tax or FX calculations.

## Common response and error behavior

- Successful list responses use `{ items, total, page, limit }`; analytics has a dedicated summary shape.
- Validation failures may return HTTP 400 with a stable `error.code` and message; domain conflicts use 409; forbidden role/self-approval uses 403; missing tenant/resource uses 404; excessive analytics range uses 422.
- Auth failures return 401 with `UNAUTHENTICATED` or `SESSION_INVALID`.
- JSON request body limit is 1 MiB.

## Product boundaries

No MFA/SSO, email verification, password recovery, rate limiting, account lockout, invitation delivery, configurable approval policy engine, concurrent transactional quote approval, FX conversion, tax calculation, invoicing, customer delivery/signatures, recognized revenue, payments, cost/margin analysis or external CRM/ERP integration is implemented. Audit events are application-level append-oriented records, not cryptographically immutable. Use synthetic pricing data only.

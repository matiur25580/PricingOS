# Milestone 3 — pricing catalog and price books

## Delivered capabilities

- Tenant-scoped product catalog with unique organization-level SKU, category, base unit, description and draft/active/archived lifecycle.
- Currency-aware price books with unique organization-level code, ISO 4217 currency, optional region, lifecycle and effective period.
- Price book entries reference active products from the same organization and inherit the book currency.
- Effective-date ranges are validated against the parent price book; overlapping effective periods for the same product in the same book are rejected.
- Decimal128 price amounts are accepted as decimal strings (up to four fractional digits) to avoid binary floating-point storage.
- Product, price book and price entry writes are restricted to owner/admin/pricing_manager and produce append-oriented organization-scoped audit events.
- React workspace supports product creation, price book creation/status management and effective-dated price entry creation.

## API

- GET/POST /api/v1/organizations/:organizationId/products
- PATCH /api/v1/organizations/:organizationId/products/:productId
- GET/POST /api/v1/organizations/:organizationId/price-books
- PATCH /api/v1/organizations/:organizationId/price-books/:priceBookId
- GET/POST /api/v1/organizations/:organizationId/price-books/:priceBookId/entries
- PATCH /api/v1/organizations/:organizationId/price-books/:priceBookId/entries/:entryId

Read operations require active organization membership. Writes require owner, admin or pricing_manager. All tenant IDs are derived from server-side membership. Currency is inherited from the parent price book; clients cannot submit an entry currency.

## Boundaries

- Currency codes are validated syntactically as three-letter ISO-style codes; no external currency reference data or FX conversion is included.
- No taxes, quote calculations, discount approvals, margin calculations or invoicing are included.
- Effective periods are inclusive. A product may have multiple non-overlapping entries in one book to represent scheduled price changes.
- Price amounts are decimal strings stored using MongoDB Decimal128; no floating-point arithmetic is used for persisted prices.
- Use synthetic pricing data only.

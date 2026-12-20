# Security test matrix — PricingOS

This is a regression coverage plan, not an independent security certification.

| Priority | Threat/control | Existing automated coverage | Additional regression assurance |
|---|---|---|---|
| P0 | Protected API unauthenticated access | Auth middleware unit tests; quote list/create and analytics endpoint smoke tests | Expand HTTP tests across every auth membership, catalog, price book, price entry, quote version/decision and analytics route |
| P0 | Forged organization ID / cross-tenant data access | Strict organization identifier validation before active-membership lookup; server-side membership resolution and tenant filters | Expand two-tenant database integration tests across all catalog, quote, related-record and analytics reads/writes |
| P0 | Privilege escalation | Route-level role lists; owner protection; admins cannot grant admin or modify peer-admin roles; role changes are transactionally audited | Expand the role matrix across every write route and verify owner/admin/finance/viewer boundaries |
| P0 | JWT parser and claim attacks | Token tests cover valid signature, tampering and extra segments; parser enforces canonical encoding and strict claims | Add signed malformed-claim, future iat, expired exp, exp<=iat, wrong alg/type and malformed JSON cases |
| P0 | Quote approval self-dealing and competing decisions | Quote decision uses an atomic filter for tenant, current version, pending state and requester exclusion | Add database-backed requester/approver and concurrent decision integration tests; verify exactly one competing decision wins |
| P1 | Quote version races | Version creation atomically matches tenant, observed version number and status before appending a snapshot | Add concurrent database-backed revision tests proving no duplicate versions and explicit stale-write conflicts |\n| P1 | Price manipulation | Quote price snapshots are resolved server-side from tenant price book; Decimal128 storage | Test forged client price/currency fields ignored/rejected, same-tenant product enforcement and decimal boundaries |
| P1 | Price-period integrity | Book-period containment and overlap checks; unique scoped indexes | Add concurrent overlap writes and book-shrink conflict integration tests |
| P1 | Session lifecycle | Hashed refresh tokens, conditional rotation, logout/logout-all; session checked per protected request | Add concurrent refresh, replay, logout and logout-all integration tests with isolated MongoDB |
| P1 | Input/resource exhaustion | Zod bounds, 1 MiB body cap, pagination cap, max 100 quote lines, max 5,000 analytics quotes, max 366-day window | Add fuzz/boundary tests and request rate limiting |
| P1 | Audit integrity | Tenant-scoped audit events on writes | Add failure-path tests; evaluate transaction coupling, immutable storage and retention |
| P2 | Browser/session hardening | Helmet, explicit CORS, HttpOnly SameSite=Strict cookie, Secure in production | Review CSP, CSRF, cookie topology and deployed headers |
| P2 | Operational readiness | Health endpoint and CI typecheck/test/build | Add database readiness, dependency vulnerability gate, monitoring, backup/restore and incident exercises |

## CI commands

- `npm run typecheck`
- `npm test`
- `npm run build`

Security-sensitive tenant/session/approval tests require an isolated MongoDB integration environment; unauthenticated HTTP smoke tests alone do not prove tenant isolation or role correctness.

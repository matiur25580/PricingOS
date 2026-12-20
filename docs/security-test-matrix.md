# Security test matrix — PricingOS

This is a regression coverage plan, not an independent security certification.

| Priority | Threat/control | Automated regression coverage | Remaining assurance |
|---|---|---|---|
| P0 | Protected API unauthenticated access | Auth middleware and protected-route HTTP tests; catalog, quote and analytics route smoke tests | Expand the role matrix across every write route and verify owner/admin/finance/viewer boundaries |
| P0 | Forged organization ID / cross-tenant data access | Server-side active membership resolution; tenant-scoped catalog and quote integration tests; analytics aggregation isolation test | Exercise every individual read/write route and production authorization configuration |
| P0 | Privilege escalation | Owner protection; admins cannot grant admin or modify peer-admin roles; role changes and audit events share a transaction | Add a complete route-by-role matrix and independent security review |
| P0 | JWT parser and claim attacks | Token tests cover signature tampering, canonical encoding and strict claims | Add signed malformed-claim, future iat, expired exp, exp<=iat, wrong alg/type and malformed JSON cases |
| P0 | Quote approval self-dealing and competing decisions | Quote integration tests cover audit rollback, requester separation and competing approval decisions | Add competing revision/write tests and broader stale-write scenarios |
| P1 | Quote version races | Version writes use tenant/version/status compare-and-set inside a MongoDB transaction | Add concurrent database-backed revision tests proving no duplicate versions and explicit stale-write conflicts |
| P1 | Price manipulation | Quote snapshots resolve prices server-side from tenant price books; Decimal128 storage and exact arithmetic tests | Add forged client price/currency fields and more catalog-to-quote boundary cases |
| P1 | Price-period integrity | Catalog integration tests cover inverted/out-of-book periods, inclusive overlap rejection, adjacent non-overlapping periods and book-shrink conflicts | Add concurrent overlapping interval writes; current overlap prevention includes an application preflight check and a unique start-date index |
| P1 | Session lifecycle | Isolated MongoDB tests cover concurrent refresh rotation/replay, logout, logout-all and expired sessions | Add browser-level cookie/CSRF checks and broader device/session-management tests |
| P1 | Input/resource exhaustion | Zod bounds, 1 MiB body cap, pagination cap, max 100 quote lines, max 5,000 analytics quotes and max 366-day window | Add fuzz/boundary tests and request rate limiting |
| P1 | Audit integrity | Tenant-scoped audit events; quote and membership role changes are transactionally coupled; rollback tests exist | Catalog audit writes remain outside their primary write transaction; evaluate immutable storage and retention |
| P2 | Browser/session hardening | Helmet, explicit CORS, HttpOnly SameSite=Strict cookie, Secure in production | Review CSP, CSRF, cookie topology and deployed headers |
| P2 | Operational readiness | Health endpoint and CI typecheck/test/audit/build | Add database readiness, monitoring, backup/restore and incident exercises |

## CI commands

- `npm run typecheck`
- `npm test`
- `npm run build`

MongoDB integration tests use dedicated database names and require the replica set provisioned by CI. Unauthenticated HTTP smoke tests alone do not prove tenant isolation, session lifecycle correctness or role enforcement.

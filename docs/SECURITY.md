# Security baseline — PricingOS

## Implemented controls

- Helmet headers, explicit credentialed CORS origin, Express fingerprint disabled and JSON parser limited to 1 MiB.
- Startup environment validation and Zod request schemas.
- Scrypt password hashing with random independent salts; normalized unique email identity.
- Short-lived HS256 access JWTs; strict three-part and canonical base64url parsing, algorithm/type checks, constant-time signature comparison, and validated subject/session/issued-at/expiry claims.
- Protected requests verify both persisted non-revoked/unexpired session and active user.
- Opaque random refresh tokens stored as SHA-256 digests and atomically rotated through conditional database update; logout and logout-all revocation.
- HttpOnly SameSite=Strict refresh cookie scoped to auth routes and Secure in production.
- Server-side active organization membership resolution for tenant routes; strict organization/member identifier validation before database lookups; role gates for catalog, quote, approval and analytics operations.
- Tenant-scoped product, price book, price entry, quote and analytics queries.
- Same-tenant active product validation for price entries and quote lines; price-book effective period and overlap checks.
- Price values stored as Decimal128; API accepts bounded decimal strings rather than JavaScript floating point.
- Fixed discount approval threshold and requester self-approval block.
- Organization-scoped audit events for catalog, price book, quote version and decision writes; member role changes and their audit events commit in one MongoDB transaction.
- Bounded pagination, request body size, date windows, quote analytics workload and array/field sizes.

## Important limitations and deployment requirements

- No MFA, SSO, email verification, password reset, rate limiting, account lockout, invitation workflow, managed key rotation, refresh-token family replay detection or independent security review.
- Access JWTs remain usable until expiry after logout because requests verify session state, but no revocation propagation mechanism beyond the persisted session lookup; logout-all revokes sessions and therefore blocks subsequent protected requests.
- Organization creation uses compensating cleanup rather than a multi-document transaction. Catalog audit writes still occur after primary writes and are not transactionally coupled. Member role changes and their audit events are transactionally coupled.
- Quote snapshots are application-level version records. Database-level immutable storage and concurrency-safe quote approval transactions are not implemented.
- Audit records are append-oriented by application convention, not cryptographically immutable or tamper-proof.
- Price book overlap prevention is implemented as a preflight query plus unique start-date index; concurrent writes still need transaction/constraint hardening.
- Health endpoint confirms process response only; it does not establish MongoDB readiness.
- Refresh cookie is SameSite=Strict and intended for same-site deployment. Cross-site deployment requires explicit CSRF and cookie-topology review.
- Configure a unique high-entropy `JWT_SECRET` (32+ characters), HTTPS, MongoDB authentication/network restrictions, managed secrets, backups and monitoring before production.

## Tenant and pricing data handling

- Organization IDs in paths are selectors, not authorization. Access is based on persisted active membership for the authenticated account.
- All tenant reads/writes must continue to derive organization ID from resolved membership.
- Never accept client-supplied prices, currency, quote totals, product identity snapshots or organization ownership as authoritative values.
- Use synthetic customer/product/pricing data in development. Pricing intelligence is derived from quote snapshots and must not be presented as revenue, realized margin, tax or FX results.
- A passing CI suite is not a penetration test or production security certification.

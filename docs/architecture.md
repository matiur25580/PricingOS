# Architecture baseline

## Workspace boundaries

- `apps/web`: React + TypeScript UI, built with Vite.
- `apps/api`: Express + TypeScript API.
- MongoDB/Mongoose persists identity, organizations, memberships and sessions.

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

No MFA/SSO, email verification, password reset, rate limiting, account lockout, invitation delivery, key rotation, independent security review, product catalog, price books, quote CRUD, discount approvals, margin calculations, analytics or production deployment configuration.

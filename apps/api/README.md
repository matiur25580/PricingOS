# PricingOS API

Express 5 + TypeScript API. Run `npm run dev:api` from the repository root after configuring `.env` and starting MongoDB.

## Identity endpoints

- `POST /api/v1/auth/register` — create an account, organization, owner membership and session.
- `POST /api/v1/auth/login` — authenticate and issue a short-lived access token.
- `POST /api/v1/auth/refresh` — atomically rotate the HttpOnly refresh cookie.
- `POST /api/v1/auth/logout` and `/logout-all` — revoke sessions.
- `GET /api/v1/auth/me` — current account and active organizations.
- `POST /api/v1/auth/organizations` — create an organization.
- `GET /api/v1/auth/organizations/:organizationId/members` — tenant-scoped member list.
- `PATCH /api/v1/auth/organizations/:organizationId/members/:userId/role` — owner/admin role management.

Access tokens are sent as `Authorization: Bearer <token>`. Refresh tokens are HttpOnly, SameSite=Strict cookies and are never returned in JSON. Organization membership is resolved server-side; client organization IDs are selectors, never proof of access.

Roles: owner, admin, pricing_manager, sales, finance, viewer. Only owners can grant admin. Owner membership cannot be changed through the role endpoint.

Use a unique `JWT_SECRET` (at least 32 characters) in production. MFA, email verification, password reset, rate limiting, invitations, external SSO, refresh-family replay detection and independent security review are not included.

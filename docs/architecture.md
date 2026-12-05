# Architecture baseline

## Workspace boundaries

- `apps/web`: React + TypeScript user interface, built with Vite.
- `apps/api`: Express + TypeScript HTTP API.
- MongoDB is the intended persistence layer; Mongoose is included at the API boundary but no pricing-domain collections are claimed in this milestone.

## API conventions

- Version routes under `/api/v1`.
- Return structured JSON errors with stable machine-readable codes.
- Validate environment variables at process startup.
- Apply Helmet, a bounded JSON body parser, and an explicit web-origin CORS policy.
- Health checks must not depend on MongoDB being available.

## Security and commercial data

- Do not commit secrets, customer price lists, contracts, or margin data.
- Use synthetic catalog and quote data in development and tests.
- Pricing calculations and approval decisions must be deterministic, auditable and versioned when introduced.
- Future evidence/document references should use controlled storage metadata, not arbitrary filesystem paths.

## Current limitations

This foundation does not yet provide authentication, organization tenancy, product catalogs, price books, quote CRUD, discount approvals, margin calculations, analytics, document storage, or production deployment configuration.

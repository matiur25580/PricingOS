# Pricing intelligence

## Endpoint

`GET /api/v1/organizations/:organizationId/pricing-intelligence?from=YYYY-MM-DD&to=YYYY-MM-DD`

Access is limited to active organization memberships with `owner`, `admin`, `pricing_manager` or `finance` roles. Organization scope is taken from the authenticated membership; the client cannot select a different tenant in the query.

## Window and bounded work

- Omitting both dates selects the trailing 90 UTC calendar days.
- Explicit dates are inclusive UTC calendar dates. The maximum span is 366 days.
- A request matching more than 5,000 quotes returns `422 RANGE_TOO_LARGE` and asks the caller to narrow the range rather than returning a partial report.
- Invalid, reversed or overlong date windows return `400 INVALID_DATE_RANGE`.

## Metrics and interpretation

The response reports quote counts by status; per-currency gross quote snapshot value, discount value, net quote snapshot value, pending-approval exposure and approved/accepted quote value; weighted discount percentage; discount bands based on each quote's maximum line discount; and the ten highest-value product line groups per currency.

Each quote contributes its current version only. Values are derived from stored quote snapshots. Currency groups are kept separate and never added together. This is commercial pipeline and quote governance intelligence, not recognized revenue, cash collection, realized margin, tax calculation or FX conversion. Product ranking uses stored line totals and is not a profitability ranking.

## Operational notes

The endpoint is read-only and computes results from tenant-scoped quote records at request time. It does not write analytics records, trigger external integrations or change quote/approval state. Use synthetic data in development and verify access with separate organization memberships when extending the tests.

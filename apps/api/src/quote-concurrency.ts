/**
 * Compare-and-set filters for quote governance mutations.
 *
 * Version creation is guarded by both the version number and observed status.
 * Decisions additionally require that the same version is still awaiting
 * approval and that the acting user is not the original requester.
 */
export function quoteVersionCompareAndSetFilter(
  quoteId: string,
  organizationId: string,
  currentVersion: number,
  observedStatus: string
) {
  return { _id: quoteId, organizationId, currentVersion, status: observedStatus } as const;
}

export function quoteDecisionCompareAndSetFilter(
  quoteId: string,
  organizationId: string,
  currentVersion: number,
  actingUserId: string
) {
  return {
    _id: quoteId,
    organizationId,
    currentVersion,
    status: "pending_approval",
    "approval.status": "pending",
    "approval.requestedBy": { $ne: actingUserId }
  } as const;
}

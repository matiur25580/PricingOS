import { describe, expect, it } from "vitest";
import {
  quoteDecisionCompareAndSetFilter,
  quoteVersionCompareAndSetFilter
} from "./quote-concurrency.js";

describe("quote governance compare-and-set filters", () => {
  it("guards a new version by tenant, observed version and observed status", () => {
    expect(quoteVersionCompareAndSetFilter("quote-1", "tenant-1", 4, "draft")).toEqual({
      _id: "quote-1",
      organizationId: "tenant-1",
      currentVersion: 4,
      status: "draft"
    });
  });

  it("allows a decision only for the same pending version and a different requester", () => {
    expect(quoteDecisionCompareAndSetFilter("quote-2", "tenant-2", 7, "approver-1")).toEqual({
      _id: "quote-2",
      organizationId: "tenant-2",
      currentVersion: 7,
      status: "pending_approval",
      "approval.status": "pending",
      "approval.requestedBy": { $ne: "approver-1" }
    });
  });
});

import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";
import { isPricingDate, resolvePricingWindow } from "./routes/pricing-intelligence.js";

describe("pricing intelligence date query validation", () => {
  it("accepts calendar dates and rejects malformed or impossible dates", () => {
    expect(isPricingDate("2026-12-07")).toBe(true);
    expect(isPricingDate("2026-02-30")).toBe(false);
    expect(isPricingDate("2026-2-07")).toBe(false);
    expect(isPricingDate("not-a-date")).toBe(false);
  });
});

describe("pricing intelligence date window", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");
  it("defaults to the trailing 90 calendar days", () => {
    const range = resolvePricingWindow(undefined, undefined, now);
    expect(range?.from.toISOString()).toBe("2026-09-09T00:00:00.000Z");
    expect(range?.to.toISOString()).toBe(now.toISOString());
  });
  it("accepts an inclusive explicit date range", () => {
    const range = resolvePricingWindow("2026-12-01", "2026-12-07", now);
    expect(range?.from.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(range?.to.toISOString()).toBe("2026-12-07T23:59:59.999Z");
  });
  it("rejects invalid, reversed and overlong ranges", () => {
    expect(resolvePricingWindow("2026-02-30", "2026-03-01", now)).toBeNull();
    expect(resolvePricingWindow("2026-12-08", "2026-12-07", now)).toBeNull();
    expect(resolvePricingWindow("2025-12-01", "2026-12-07", now)).toBeNull();
  });
});

describe("pricing intelligence access boundary", () => {
  it("requires authentication before returning organization analytics", async () => {
    const response = await request(app).get("/api/v1/organizations/000000000000000000000001/pricing-intelligence");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});

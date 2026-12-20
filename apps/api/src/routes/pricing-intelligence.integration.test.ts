import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Quote } from "../models/Quote.js";
import { pricingIntelligenceRouter } from "./pricing-intelligence.js";

vi.mock("../middleware/auth.js", () => ({
  requireOrganizationRole: () => (req: any, _res: any, next: any) => {
    const userId = String(req.header("x-test-user-id") || "64a000000000000000000001");
    req.auth = { userId, sessionId: "64a000000000000000000099" };
    req.membership = { organizationId: String(req.params.organizationId), userId, role: "owner" };
    next();
  }
}));

const describeWithMongo = process.env.MONGODB_URI ? describe : describe.skip;
const organizationA = new mongoose.Types.ObjectId().toString();
const organizationB = new mongoose.Types.ObjectId().toString();
const actorId = "64a000000000000000000001";
const app = express();
app.use(express.json());
app.use("/api/v1", pricingIntelligenceRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: error instanceof Error ? error.message : "Unknown error" } });
});

async function seedQuote(organizationId: string, quoteNumber: string, total: string) {
  return Quote.create({
    organizationId, quoteNumber, title: "Tenant quote", status: "approved", currentVersion: 1,
    versions: [{
      version: 1, priceBookId: new mongoose.Types.ObjectId(), priceBookCode: "BASE-USD", currency: "USD",
      lines: [{
        productId: new mongoose.Types.ObjectId(), sku: quoteNumber, productName: "Test product",
        quantity: 2, unitPrice: mongoose.Types.Decimal128.fromString(total),
        discountPercent: 0, lineTotal: mongoose.Types.Decimal128.fromString(total)
      }],
      subtotal: mongoose.Types.Decimal128.fromString(total),
      discountTotal: mongoose.Types.Decimal128.fromString("0.0000"),
      total: mongoose.Types.Decimal128.fromString(total),
      maxDiscountPercent: 0, createdBy: actorId, createdAt: new Date("2026-12-10T12:00:00.000Z")
    }],
    createdBy: actorId, updatedBy: actorId, createdAt: new Date("2026-12-10T12:00:00.000Z")
  });
}

describeWithMongo("pricing intelligence tenant integration", () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required for analytics integration tests.");
    await mongoose.connect(uri, { dbName: "pricingos_analytics_integration" });
    await Quote.init();
  }, 30_000);

  beforeEach(async () => {
    await Quote.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
  }, 30_000);

  it("aggregates only quotes belonging to the requested tenant", async () => {
    await seedQuote(organizationA, "TENANT-A", "125.0000");
    await seedQuote(organizationB, "TENANT-B", "900.0000");

    const response = await request(app)
      .get(`/api/v1/organizations/${organizationA}/pricing-intelligence?from=2026-12-01&to=2026-12-31`);

    expect(response.status).toBe(200);
    expect(response.body.quoteCount).toBe(1);
    expect(response.body.currencySummaries).toHaveLength(1);
    expect(response.body.currencySummaries[0]).toMatchObject({
      currency: "USD", quoteCount: 1, grossQuoteValue: 125, netQuoteValue: 125
    });
    expect(response.body.topProducts).toHaveLength(1);
    expect(response.body.topProducts[0].sku).toBe("TENANT-A");
    expect(JSON.stringify(response.body)).not.toContain("TENANT-B");
  });

  it("rejects malformed and overlong analytics windows at the HTTP boundary", async () => {
    const malformed = await request(app)
      .get(`/api/v1/organizations/${organizationA}/pricing-intelligence?from=2026-02-30&to=2026-03-01`);
    const overlong = await request(app)
      .get(`/api/v1/organizations/${organizationA}/pricing-intelligence?from=2025-01-01&to=2026-12-31`);

    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("INVALID_DATE_RANGE");
    expect(overlong.status).toBe(400);
    expect(overlong.body.error.code).toBe("INVALID_DATE_RANGE");
  });
});

import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditEvent } from "../models/AuditEvent.js";
import { PriceBook } from "../models/PriceBook.js";
import { PriceBookEntry } from "../models/PriceBookEntry.js";
import { Product } from "../models/Product.js";
import { Quote } from "../models/Quote.js";
import { quotesRouter } from "./quotes.js";

vi.mock("../middleware/auth.js", () => ({
  requireOrganizationRole: () => (req: any, _res: any, next: any) => {
    const userId = String(req.header("x-test-user-id") || "64a000000000000000000001");
    req.auth = { userId, sessionId: "64a000000000000000000099" };
    req.membership = {
      organizationId: String(req.params.organizationId),
      userId,
      role: "owner"
    };
    next();
  }
}));

const describeWithMongo = process.env.MONGODB_URI ? describe : describe.skip;
const creatorId = "64a000000000000000000001";
const approverId = "64a000000000000000000002";
const organizationA = new mongoose.Types.ObjectId().toString();
const organizationB = new mongoose.Types.ObjectId().toString();
const effectiveAt = "2026-01-01T00:00:00.000Z";

const app = express();
app.use(express.json());
app.use("/api/v1", quotesRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({
    error: { code: "INTERNAL_ERROR", message: error instanceof Error ? error.message : "Unknown error" }
  });
});

async function seedCatalog(organizationId: string) {
  const userId = new mongoose.Types.ObjectId(creatorId);
  const product = await Product.create({
    organizationId,
    sku: "SKU-001",
    name: "Industrial valve",
    category: "components",
    status: "active",
    createdBy: userId,
    updatedBy: userId
  });
  const priceBook = await PriceBook.create({
    organizationId,
    code: "BASE-USD",
    name: "Base USD",
    currency: "USD",
    status: "active",
    effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
    effectiveTo: null,
    createdBy: userId,
    updatedBy: userId
  });
  await PriceBookEntry.create({
    organizationId,
    priceBookId: priceBook._id,
    productId: product._id,
    unitPrice: mongoose.Types.Decimal128.fromString("100.0000"),
    currency: "USD",
    minimumQuantity: 1,
    effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
    effectiveTo: null,
    createdBy: userId,
    updatedBy: userId
  });
  return { product, priceBook };
}

function quotePayload(catalog: Awaited<ReturnType<typeof seedCatalog>>, discountPercent = 0) {
  return {
    title: "Quarterly supply",
    customerReference: "PO-1001",
    priceBookId: String(catalog.priceBook._id),
    effectiveAt,
    lines: [{ productId: String(catalog.product._id), quantity: 2, discountPercent }]
  };
}

async function createQuote(catalog: Awaited<ReturnType<typeof seedCatalog>>, discountPercent = 0) {
  return request(app)
    .post(`/api/v1/organizations/${organizationA}/quotes`)
    .set("x-test-user-id", creatorId)
    .send(quotePayload(catalog, discountPercent));
}

describeWithMongo("quote transaction integration", () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required for quote transaction integration tests.");
    await mongoose.connect(uri);
    await Promise.all([
      Product.init(),
      PriceBook.init(),
      PriceBookEntry.init(),
      Quote.init(),
      AuditEvent.init()
    ]);
  }, 30_000);

  beforeEach(async () => {
    await Promise.all([
      Product.deleteMany({}),
      PriceBook.deleteMany({}),
      PriceBookEntry.deleteMany({}),
      Quote.deleteMany({}),
      AuditEvent.deleteMany({})
    ]);
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await mongoose.disconnect();
  }, 30_000);

  it("commits a quote and its creation audit event together", async () => {
    const catalog = await seedCatalog(organizationA);
    const response = await createQuote(catalog);

    expect(response.status).toBe(201);
    expect(await Quote.countDocuments({ organizationId: organizationA })).toBe(1);
    expect(await AuditEvent.countDocuments({
      organizationId: organizationA,
      action: "quote.created"
    })).toBe(1);
  });

  it("rolls back quote creation when its audit event cannot be written", async () => {
    const catalog = await seedCatalog(organizationA);
    vi.spyOn(AuditEvent, "create").mockRejectedValueOnce(new Error("simulated audit insert failure"));

    const response = await createQuote(catalog);

    expect(response.status).toBe(500);
    expect(await Quote.countDocuments({ organizationId: organizationA })).toBe(0);
    expect(await AuditEvent.countDocuments({ organizationId: organizationA })).toBe(0);
  });

  it("rolls back a revision when its audit event cannot be written", async () => {
    const catalog = await seedCatalog(organizationA);
    const created = await createQuote(catalog);
    expect(created.status).toBe(201);
    vi.spyOn(AuditEvent, "create").mockRejectedValueOnce(new Error("simulated audit insert failure"));

    const response = await request(app)
      .post(`/api/v1/organizations/${organizationA}/quotes/${created.body.quote.id}/versions`)
      .set("x-test-user-id", creatorId)
      .send(quotePayload(catalog));

    expect(response.status).toBe(500);
    const quote = await Quote.findOne({ _id: created.body.quote.id, organizationId: organizationA });
    expect(quote?.currentVersion).toBe(1);
    expect(await AuditEvent.countDocuments({ organizationId: organizationA })).toBe(1);
  });

  it("rolls back an approval decision when its audit event cannot be written", async () => {
    const catalog = await seedCatalog(organizationA);
    const created = await createQuote(catalog, 20);
    expect(created.status).toBe(201);
    vi.spyOn(AuditEvent, "create").mockRejectedValueOnce(new Error("simulated audit insert failure"));

    const response = await request(app)
      .post(`/api/v1/organizations/${organizationA}/quotes/${created.body.quote.id}/decision`)
      .set("x-test-user-id", approverId)
      .send({ decision: "approve", note: "Reviewed" });

    expect(response.status).toBe(500);
    const quote = await Quote.findOne({ _id: created.body.quote.id, organizationId: organizationA });
    expect(quote?.status).toBe("pending_approval");
    expect(quote?.approval?.status).toBe("pending");
    expect(await AuditEvent.countDocuments({ organizationId: organizationA })).toBe(1);
  });

  it("allows only one concurrent approval and writes only one decision audit event", async () => {
    const catalog = await seedCatalog(organizationA);
    const created = await createQuote(catalog, 20);
    expect(created.status).toBe(201);
    const path = `/api/v1/organizations/${organizationA}/quotes/${created.body.quote.id}/decision`;

    const responses = await Promise.all([
      request(app).post(path).set("x-test-user-id", approverId).send({ decision: "approve" }),
      request(app).post(path).set("x-test-user-id", approverId).send({ decision: "approve" })
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await AuditEvent.countDocuments({
      organizationId: organizationA,
      action: "quote.approved"
    })).toBe(1);
    const quote = await Quote.findOne({ _id: created.body.quote.id, organizationId: organizationA });
    expect(quote?.status).toBe("approved");
  });

  it("does not expose or mutate another organization's quote or catalog", async () => {
    const catalog = await seedCatalog(organizationA);
    const created = await createQuote(catalog);
    expect(created.status).toBe(201);
    const quoteId = created.body.quote.id;

    const list = await request(app)
      .get(`/api/v1/organizations/${organizationB}/quotes`)
      .set("x-test-user-id", approverId);
    const revision = await request(app)
      .post(`/api/v1/organizations/${organizationB}/quotes/${quoteId}/versions`)
      .set("x-test-user-id", approverId)
      .send(quotePayload(catalog));
    const decision = await request(app)
      .post(`/api/v1/organizations/${organizationB}/quotes/${quoteId}/decision`)
      .set("x-test-user-id", approverId)
      .send({ decision: "approve" });
    const crossTenantCreate = await request(app)
      .post(`/api/v1/organizations/${organizationB}/quotes`)
      .set("x-test-user-id", approverId)
      .send(quotePayload(catalog));

    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(0);
    expect(revision.status).toBe(404);
    expect(decision.status).toBe(404);
    expect(crossTenantCreate.status).toBe(422);
    expect(await Quote.countDocuments({ organizationId: organizationB })).toBe(0);
    expect(await Quote.countDocuments({ organizationId: organizationA })).toBe(1);
  });
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
});

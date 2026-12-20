import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import catalogRouter from "./catalog.js";
import { Product } from "../models/Product.js";
import { PriceBook } from "../models/PriceBook.js";
import { PriceBookEntry } from "../models/PriceBookEntry.js";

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
app.use("/api/v1", catalogRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: error instanceof Error ? error.message : "Unknown error" } });
});

async function seedProduct(organizationId: string, sku: string) {
  return Product.create({
    organizationId, sku, name: "Industrial valve", category: "components", status: "active",
    createdBy: actorId, updatedBy: actorId
  });
}

async function seedBook(organizationId: string, code: string, effectiveFrom = "2026-01-01T00:00:00.000Z", effectiveTo: string | null = "2026-12-31T23:59:59.999Z") {
  return PriceBook.create({
    organizationId, code, name: "Annual price book", currency: "USD", status: "active",
    effectiveFrom: new Date(effectiveFrom), effectiveTo: effectiveTo ? new Date(effectiveTo) : null,
    createdBy: actorId, updatedBy: actorId
  });
}

describeWithMongo("catalog tenant and price-period integration", () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required for catalog integration tests.");
    await mongoose.connect(uri, { dbName: "pricingos_catalog_integration" });
    await Promise.all([Product.init(), PriceBook.init(), PriceBookEntry.init()]);
  }, 30_000);

  beforeEach(async () => {
    await Promise.all([Product.deleteMany({}), PriceBook.deleteMany({}), PriceBookEntry.deleteMany({})]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  }, 30_000);

  it("lists only the selected tenant's products and price books", async () => {
    await seedProduct(organizationA, "SHARED-SKU");
    await seedProduct(organizationB, "SHARED-SKU");
    await seedBook(organizationA, "SHARED-BOOK");
    await seedBook(organizationB, "SHARED-BOOK");

    const products = await request(app).get(`/api/v1/organizations/${organizationA}/products`);
    const books = await request(app).get(`/api/v1/organizations/${organizationA}/price-books`);

    expect(products.status).toBe(200);
    expect(products.body.items).toHaveLength(1);
    expect(products.body.items[0].sku).toBe("SHARED-SKU");
    expect(books.status).toBe(200);
    expect(books.body.items).toHaveLength(1);
    expect(books.body.items[0].code).toBe("SHARED-BOOK");
  });

  it("does not expose foreign products or price books through tenant-scoped routes", async () => {
    const foreignProduct = await seedProduct(organizationB, "FOREIGN-SKU");
    const foreignBook = await seedBook(organizationB, "FOREIGN-BOOK");
    const ownBook = await seedBook(organizationA, "OWN-BOOK");

    const updateForeignProduct = await request(app)
      .patch(`/api/v1/organizations/${organizationA}/products/${foreignProduct._id}`)
      .send({ name: "Changed by another tenant" });
    const listForeignEntries = await request(app)
      .get(`/api/v1/organizations/${organizationA}/price-books/${foreignBook._id}/entries`);
    const createEntryWithForeignProduct = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${ownBook._id}/entries`)
      .send({ productId: String(foreignProduct._id), unitPrice: "10.0000", effectiveFrom: "2026-02-01T00:00:00.000Z" });

    expect(updateForeignProduct.status).toBe(404);
    expect(listForeignEntries.status).toBe(404);
    expect(createEntryWithForeignProduct.status).toBe(422);
    expect(await PriceBookEntry.countDocuments({ organizationId: organizationA })).toBe(0);
  });

  it("rejects inverted, out-of-book and overlapping price periods and prevents shrinking around entries", async () => {
    const product = await seedProduct(organizationA, "PERIOD-SKU");
    const book = await seedBook(organizationA, "PERIOD-BOOK");

    const inverted = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${book._id}/entries`)
      .send({
        productId: String(product._id), unitPrice: "10.0000",
        effectiveFrom: "2026-06-01T00:00:00.000Z", effectiveTo: "2026-05-31T23:59:59.999Z"
      });
    const outside = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${book._id}/entries`)
      .send({
        productId: String(product._id), unitPrice: "10.0000",
        effectiveFrom: "2025-12-31T00:00:00.000Z", effectiveTo: "2026-01-31T23:59:59.999Z"
      });

    expect(inverted.status).toBe(400);
    expect(outside.status).toBe(422);
    expect(outside.body.error.code).toBe("ENTRY_OUTSIDE_BOOK_PERIOD");

    const first = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${book._id}/entries`)
      .send({
        productId: String(product._id), unitPrice: "10.0000",
        effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: "2026-06-30T23:59:59.999Z"
      });
    expect(first.status).toBe(201);

    const overlap = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${book._id}/entries`)
      .send({
        productId: String(product._id), unitPrice: "11.0000",
        effectiveFrom: "2026-06-30T23:59:59.999Z", effectiveTo: "2026-12-31T23:59:59.999Z"
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe("PRICE_PERIOD_OVERLAP");

    const adjacent = await request(app)
      .post(`/api/v1/organizations/${organizationA}/price-books/${book._id}/entries`)
      .send({
        productId: String(product._id), unitPrice: "11.0000",
        effectiveFrom: "2026-07-01T00:00:00.000Z", effectiveTo: "2026-12-31T23:59:59.999Z"
      });
    expect(adjacent.status).toBe(201);

    const shrinkBook = await request(app)
      .patch(`/api/v1/organizations/${organizationA}/price-books/${book._id}`)
      .send({ effectiveTo: "2026-06-30T23:59:59.999Z" });
    expect(shrinkBook.status).toBe(409);
    expect(shrinkBook.body.error.code).toBe("BOOK_PERIOD_CONFLICT");
  });
});

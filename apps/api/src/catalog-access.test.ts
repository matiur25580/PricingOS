import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";

describe("pricing catalog access boundaries", () => {
  const organizationId = "507f1f77bcf86cd799439011";
  it("requires authentication for product listing", async () => {
    const response = await request(app).get("/api/v1/organizations/" + organizationId + "/products");
    expect(response.status).toBe(401);
  });
  it("requires authentication before product creation", async () => {
    const response = await request(app).post("/api/v1/organizations/" + organizationId + "/products").send({ sku: "SKU-1", name: "Example product", category: "software" });
    expect(response.status).toBe(401);
  });
  it("requires authentication for price book listing", async () => {
    const response = await request(app).get("/api/v1/organizations/" + organizationId + "/price-books");
    expect(response.status).toBe(401);
  });
  it("requires authentication before price book creation", async () => {
    const response = await request(app).post("/api/v1/organizations/" + organizationId + "/price-books").send({ code: "GLOBAL-2026", name: "Global 2026", currency: "USD", effectiveFrom: new Date().toISOString() });
    expect(response.status).toBe(401);
  });
  it("requires authentication for price book entries", async () => {
    const response = await request(app).get("/api/v1/organizations/" + organizationId + "/price-books/507f1f77bcf86cd799439012/entries");
    expect(response.status).toBe(401);
  });
});

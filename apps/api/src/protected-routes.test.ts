import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";

describe("protected API authentication contract", () => {
  const org = "000000000000000000000001";
  const user = "000000000000000000000002";
  const product = "000000000000000000000003";
  const book = "000000000000000000000004";
  const entry = "000000000000000000000005";
  const quote = "000000000000000000000006";
  const base = `/api/v1/organizations/${org}`;

  it("rejects unauthenticated requests across protected auth, catalog, quote and analytics routes", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/auth/me"),
      request(app).post("/api/v1/auth/logout-all"),
      request(app).post("/api/v1/auth/organizations").send({ name: "Example org" }),
      request(app).get(`/api/v1/auth/organizations/${org}/members`),
      request(app).patch(`/api/v1/auth/organizations/${org}/members/${user}/role`).send({ role: "viewer" }),
      request(app).get(`${base}/products`),
      request(app).post(`${base}/products`).send({}),
      request(app).patch(`${base}/products/${product}`).send({ status: "archived" }),
      request(app).get(`${base}/price-books`),
      request(app).post(`${base}/price-books`).send({}),
      request(app).patch(`${base}/price-books/${book}`).send({ status: "archived" }),
      request(app).get(`${base}/price-books/${book}/entries`),
      request(app).post(`${base}/price-books/${book}/entries`).send({}),
      request(app).patch(`${base}/price-books/${book}/entries/${entry}`).send({ unitPrice: "10.00" }),
      request(app).get(`${base}/quotes`),
      request(app).post(`${base}/quotes`).send({}),
      request(app).post(`${base}/quotes/${quote}/versions`).send({}),
      request(app).post(`${base}/quotes/${quote}/decision`).send({ decision: "approve" }),
      request(app).get(`${base}/pricing-intelligence`)
    ]);
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("rejects malformed bearer credentials before tenant access", async () => {
    const response = await request(app)
      .get(`${base}/quotes`)
      .set("Authorization", "Bearer definitely-not-a-valid-token");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("keeps the process health endpoint public and database-independent", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "pricingos-api" });
    expect(response.body.timestamp).toBeTypeOf("string");
  });

  it("returns a stable not-found contract for unknown routes", async () => {
    const response = await request(app).get("/unknown-route");
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("does not expose the Express fingerprint header", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });
});

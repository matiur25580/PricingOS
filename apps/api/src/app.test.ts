import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "./app.js";
describe("API foundation", () => {
  it("returns service health without requiring a database connection", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(response.body.service).toBe("pricingos-api");
    expect(response.body.timestamp).toBeTypeOf("string");
  });
  it("returns a stable JSON error for unknown routes", async () => {
    const response = await request(app).get("/api/v1/unknown");
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});

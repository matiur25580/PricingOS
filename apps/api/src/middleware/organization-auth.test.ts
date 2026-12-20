import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findOne: vi.fn() }));

vi.mock("../models/index.js", () => ({
  Membership: { findOne: mocks.findOne },
  Session: {},
  User: {}
}));

import { requireOrganizationRole } from "./auth.js";

const organizationId = "507f1f77bcf86cd799439011";
const userId = "507f1f77bcf86cd799439012";

function createApp(...roles: string[]) {
  const app = express();
  app.use((request, _response, next) => {
    request.auth = { userId, sessionId: "507f1f77bcf86cd799439013" };
    next();
  });
  app.get(
    "/organizations/:organizationId/resource",
    requireOrganizationRole(...roles),
    (request, response) => response.json({ membership: request.membership })
  );
  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    response.status(500).json({ error: error instanceof Error ? error.message : "Unknown error" });
  });
  return app;
}

describe("organization authorization boundary", () => {
  beforeEach(() => {
    mocks.findOne.mockReset();
  });

  it("rejects malformed organization identifiers before querying membership", async () => {
    const response = await request(createApp()).get("/organizations/not-an-object-id/resource");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_ORGANIZATION");
    expect(mocks.findOne).not.toHaveBeenCalled();
  });

  it("returns the same not-found response when the user has no active membership", async () => {
    mocks.findOne.mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });

    const response = await request(createApp()).get(`/organizations/${organizationId}/resource`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("ORGANIZATION_NOT_FOUND");
    expect(mocks.findOne).toHaveBeenCalledWith({
      organizationId,
      userId,
      status: "active"
    });
  });

  it("rejects a member whose persisted role is outside the route allow-list", async () => {
    mocks.findOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ organizationId, userId, role: "viewer" })
    });

    const response = await request(createApp("owner", "admin"))
      .get(`/organizations/${organizationId}/resource`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("attaches only the persisted tenant membership after authorization", async () => {
    mocks.findOne.mockReturnValue({
      lean: vi.fn().mockResolvedValue({ organizationId, userId, role: "pricing_manager" })
    });

    const response = await request(createApp("pricing_manager"))
      .get(`/organizations/${organizationId}/resource`);

    expect(response.status).toBe(200);
    expect(response.body.membership).toEqual({ organizationId, userId, role: "pricing_manager" });
  });

  it("forwards membership database errors to the API error handler", async () => {
    mocks.findOne.mockReturnValue({
      lean: vi.fn().mockRejectedValue(new Error("database unavailable"))
    });

    const response = await request(createApp()).get(`/organizations/${organizationId}/resource`);

    expect(response.status).toBe(500);
    expect(response.body.error).toBe("database unavailable");
  });
});

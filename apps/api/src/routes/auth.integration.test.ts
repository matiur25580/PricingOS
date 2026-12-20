import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditEvent } from "../models/AuditEvent.js";
import { Membership, Organization, Session, User } from "../models/index.js";
import { createAccessToken, digestToken, newRefreshToken } from "../security/tokens.js";
import { authRouter } from "./auth.js";

const describeWithMongo = process.env.MONGODB_URI ? describe : describe.skip;

const app = express();
app.use(express.json());
app.use("/api/v1/auth", authRouter);
app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: error instanceof Error ? error.message : "Unknown error" }
  });
});

async function createUser(suffix: string) {
  return User.create({
    email: `${suffix}-${new mongoose.Types.ObjectId().toString()}@example.test`,
    name: suffix,
    passwordHash: "test-password-hash",
    passwordSalt: "test-password-salt"
  });
}

async function createOrganization(ownerId: mongoose.Types.ObjectId) {
  return Organization.create({
    name: "Authorization Test Organization",
    slug: `auth-test-${new mongoose.Types.ObjectId().toString()}`,
    createdBy: ownerId
  });
}

async function accessToken(userId: mongoose.Types.ObjectId) {
  const session = await Session.create({
    userId,
    refreshTokenHash: digestToken(newRefreshToken()),
    expiresAt: new Date(Date.now() + 60_000)
  });
  return createAccessToken(String(userId), String(session._id));
}

async function seedActorAndTarget(actorRole: string, targetRole: string) {
  const actor = await createUser("actor");
  const target = await createUser("target");
  const organization = await createOrganization(actor._id);
  await Membership.create([
    { organizationId: organization._id, userId: actor._id, role: actorRole },
    { organizationId: organization._id, userId: target._id, role: targetRole }
  ]);
  return {
    organizationId: String(organization._id),
    actorId: actor._id,
    targetId: target._id,
    token: await accessToken(actor._id)
  };
}

describeWithMongo("organization member role security integration", () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required for authorization integration tests.");
    await mongoose.connect(uri, { dbName: "pricingos_auth_integration" });
    await Promise.all([User.init(), Organization.init(), Membership.init(), Session.init(), AuditEvent.init()]);
  }, 30_000);

  beforeEach(async () => {
    vi.restoreAllMocks();
    await Promise.all([
      AuditEvent.deleteMany({}),
      Membership.deleteMany({}),
      Session.deleteMany({}),
      Organization.deleteMany({}),
      User.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  }, 30_000);

  it("allows an owner to promote a member and records the role transition", async () => {
    const fixture = await seedActorAndTarget("owner", "viewer");

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/${fixture.targetId}/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "admin" });

    expect(response.status).toBe(200);
    expect(response.body.member).toEqual({ userId: String(fixture.targetId), role: "admin" });
    expect(await Membership.findOne({ organizationId: fixture.organizationId, userId: fixture.targetId }).then((item) => item?.role)).toBe("admin");
    expect(await AuditEvent.countDocuments({
      organizationId: fixture.organizationId,
      actorUserId: fixture.actorId,
      action: "membership.role_changed",
      targetType: "membership"
    })).toBe(1);
    const event = await AuditEvent.findOne({ organizationId: fixture.organizationId, action: "membership.role_changed" }).lean();
    expect(event?.metadata).toMatchObject({
      memberUserId: String(fixture.targetId),
      previousRole: "viewer",
      newRole: "admin"
    });
  });

  it("prevents an administrator from changing another administrator's role", async () => {
    const fixture = await seedActorAndTarget("admin", "admin");

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/${fixture.targetId}/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "viewer" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(await Membership.findOne({ organizationId: fixture.organizationId, userId: fixture.targetId }).then((item) => item?.role)).toBe("admin");
    expect(await AuditEvent.countDocuments({ organizationId: fixture.organizationId })).toBe(0);
  });

  it("prevents an administrator from granting administrator access", async () => {
    const fixture = await seedActorAndTarget("admin", "viewer");

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/${fixture.targetId}/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "admin" });

    expect(response.status).toBe(403);
    expect(await Membership.findOne({ organizationId: fixture.organizationId, userId: fixture.targetId }).then((item) => item?.role)).toBe("viewer");
  });

  it("keeps owner memberships protected from role changes", async () => {
    const fixture = await seedActorAndTarget("owner", "owner");

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/${fixture.targetId}/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "viewer" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("OWNER_PROTECTED");
    expect(await Membership.findOne({ organizationId: fixture.organizationId, userId: fixture.targetId }).then((item) => item?.role)).toBe("owner");
  });

  it("does not commit a role change when its audit event fails", async () => {
    const fixture = await seedActorAndTarget("owner", "viewer");
    vi.spyOn(AuditEvent, "create").mockRejectedValueOnce(new Error("simulated audit failure"));

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/${fixture.targetId}/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "finance" });

    expect(response.status).toBe(500);
    expect(await Membership.findOne({ organizationId: fixture.organizationId, userId: fixture.targetId }).then((item) => item?.role)).toBe("viewer");
    expect(await AuditEvent.countDocuments({ organizationId: fixture.organizationId })).toBe(0);
  });

  it("rejects malformed member identifiers before attempting a database cast", async () => {
    const fixture = await seedActorAndTarget("owner", "viewer");

    const response = await request(app)
      .patch(`/api/v1/auth/organizations/${fixture.organizationId}/members/not-an-object-id/role`)
      .set("Authorization", `Bearer ${fixture.token}`)
      .send({ role: "finance" });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_MEMBER");
  });
});

import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { Organization, Membership, Session, User } from "../models/index.js";
import { createAccessToken, digestToken, newRefreshToken } from "../security/tokens.js";

const describeWithMongo = process.env.MONGODB_URI ? describe : describe.skip;

describeWithMongo("authentication session lifecycle integration", () => {
  beforeAll(async () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("MONGODB_URI is required for session integration tests.");
    await mongoose.connect(uri, { dbName: "pricingos_session_integration" });
    await Promise.all([User.init(), Organization.init(), Membership.init(), Session.init()]);
  }, 30_000);

  beforeEach(async () => {
    await Promise.all([
      Session.deleteMany({}), Membership.deleteMany({}), Organization.deleteMany({}), User.deleteMany({})
    ]);
  });

  afterAll(async () => {
    await mongoose.disconnect();
  }, 30_000);

  async function createActor() {
    const user = await User.create({
      email: `session-${new mongoose.Types.ObjectId().toString()}@example.test`,
      name: "Session Test User", passwordHash: "test-hash", passwordSalt: "test-salt"
    });
    const organization = await Organization.create({
      name: "Session Test Organization",
      slug: `session-${new mongoose.Types.ObjectId().toString()}`,
      createdBy: user._id
    });
    await Membership.create({ organizationId: organization._id, userId: user._id, role: "owner" });
    return user;
  }

  async function createSession(userId: mongoose.Types.ObjectId, expiresAt = new Date(Date.now() + 60_000)) {
    const refreshToken = newRefreshToken();
    const session = await Session.create({
      userId, refreshTokenHash: digestToken(refreshToken), expiresAt
    });
    return {
      session,
      refreshToken,
      accessToken: createAccessToken(String(userId), String(session._id))
    };
  }

  function cookieFrom(response: { headers: Record<string, any> }): string {
    const cookies = response.headers["set-cookie"] as string[] | undefined;
    const cookie = cookies?.find(value => value.startsWith("pricingos_refresh="));
    if (!cookie) throw new Error("Expected refresh cookie was not set.");
    return cookie.split(";")[0];
  }

  it("allows exactly one concurrent refresh-token rotation and rejects replay", async () => {
    const user = await createActor();
    const issued = await createSession(user._id);
    const cookie = `pricingos_refresh=${issued.refreshToken}`;

    const responses = await Promise.all([
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie),
      request(app).post("/api/v1/auth/refresh").set("Cookie", cookie)
    ]);

    expect(responses.map(response => response.status).sort()).toEqual([200, 401]);
    const success = responses.find(response => response.status === 200)!;
    const rotatedCookie = cookieFrom(success);
    const rotatedToken = rotatedCookie.slice("pricingos_refresh=".length);
    const stored = await Session.findById(issued.session._id).select("+refreshTokenHash");
    expect(stored?.refreshTokenHash).toBe(digestToken(rotatedToken));

    const replay = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);
    expect(replay.status).toBe(401);
    const nextRotation = await request(app).post("/api/v1/auth/refresh").set("Cookie", rotatedCookie);
    expect(nextRotation.status).toBe(200);
  });

  it("revokes every active session on logout-all and blocks existing access tokens", async () => {
    const user = await createActor();
    const first = await createSession(user._id);
    const second = await createSession(user._id);

    const response = await request(app)
      .post("/api/v1/auth/logout-all")
      .set("Authorization", `Bearer ${first.accessToken}`);

    expect(response.status).toBe(204);
    const [firstMe, secondMe] = await Promise.all([
      request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${first.accessToken}`),
      request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${second.accessToken}`)
    ]);
    expect(firstMe.status).toBe(401);
    expect(secondMe.status).toBe(401);
    expect(await Session.countDocuments({ userId: user._id, revokedAt: { $ne: null } })).toBe(2);
  });

  it("rejects access tokens backed by expired sessions", async () => {
    const user = await createActor();
    const expired = await createSession(user._id, new Date(Date.now() - 1_000));

    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${expired.accessToken}`);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("SESSION_INVALID");
  });

  it("revokes the refresh session on logout and invalidates its access token", async () => {
    const user = await createActor();
    const issued = await createSession(user._id);

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", `pricingos_refresh=${issued.refreshToken}`);
    const me = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${issued.accessToken}`);

    expect(logout.status).toBe(204);
    expect(me.status).toBe(401);
    expect(await Session.findById(issued.session._id).then(session => session?.revokedAt)).not.toBeNull();
  });
});

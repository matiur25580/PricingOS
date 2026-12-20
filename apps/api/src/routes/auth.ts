import { Router } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { AuditEvent } from "../models/AuditEvent.js";
import { Membership, Organization, Session, User } from "../models/index.js";
import { withMongoTransaction } from "../mongo-transaction.js";
import { createAccessToken, digestToken, hashPassword, newRefreshToken, verifyPassword } from "../security/tokens.js";
import { env } from "../config/env.js";
import { requireAuth, requireOrganizationRole } from "../middleware/auth.js";

export const authRouter = Router();
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(12).max(128) });
const orgInput = z.object({ name: z.string().trim().min(2).max(120) });
const memberRoles = ["admin", "pricing_manager", "sales", "finance", "viewer"] as const;
const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/v1/auth", maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86400000 };
function setRefreshCookie(response: import("express").Response, token: string) { response.cookie("pricingos_refresh", token, cookieOptions); }
function clearRefreshCookie(response: import("express").Response) { response.clearCookie("pricingos_refresh", { ...cookieOptions, maxAge: undefined }); }
function slugify(value: string) { return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70); }
async function issueSession(request: import("express").Request, response: import("express").Response, userId: string) {
  const refresh = newRefreshToken();
  const session = await Session.create({
    userId, refreshTokenHash: digestToken(refresh),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000),
    userAgent: request.get("user-agent")?.slice(0, 500), ipAddress: request.ip
  });
  setRefreshCookie(response, refresh);
  return { accessToken: createAccessToken(userId, String(session._id)), expiresIn: env.ACCESS_TOKEN_TTL_SECONDS };
}
authRouter.post("/register", async (request, response) => {
  const parsed = credentials.extend({ name: z.string().trim().min(2).max(120), organizationName: z.string().trim().min(2).max(120) }).safeParse(request.body);
  if (!parsed.success) { response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Provide a valid name, email, password (at least 12 characters), and organization name." } }); return; }
  const email = parsed.data.email.toLowerCase();
  if (await User.exists({ email })) { response.status(409).json({ error: { code: "EMAIL_IN_USE", message: "An account with this email already exists." } }); return; }
  const password = await hashPassword(parsed.data.password);
  let user: any = null;
  try {
    user = await User.create({ email, name: parsed.data.name, passwordHash: password.hash, passwordSalt: password.salt });
    const organization = await Organization.create({
      name: parsed.data.organizationName,
      slug: `${slugify(parsed.data.organizationName) || "organization"}-${String(user._id).slice(-6)}`,
      createdBy: user._id
    });
    await Membership.create({ organizationId: organization._id, userId: user._id, role: "owner" });
    const session = await issueSession(request, response, String(user._id));
    response.status(201).json({ ...session, user: { id: String(user._id), name: user.name, email: user.email }, organization: { id: String(organization._id), name: organization.name, role: "owner" } });
  } catch (error) {
    if (user) { await Membership.deleteMany({ userId: user._id }); await Organization.deleteMany({ createdBy: user._id }); await User.deleteOne({ _id: user._id }); }
    if (error && typeof error === "object" && "code" in error && error.code === 11000) { response.status(409).json({ error: { code: "EMAIL_IN_USE", message: "An account with this email already exists." } }); return; }
    throw error;
  }
});
authRouter.post("/login", async (request, response) => {
  const parsed = credentials.safeParse(request.body);
  if (!parsed.success) { response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Enter a valid email and password." } }); return; }
  const user = await User.findOne({ email: parsed.data.email.toLowerCase(), status: "active" }).select("+passwordHash +passwordSalt");
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordSalt, user.passwordHash))) {
    response.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect." } }); return;
  }
  const session = await issueSession(request, response, String(user._id));
  response.json({ ...session, user: { id: String(user._id), name: user.name, email: user.email } });
});
authRouter.post("/refresh", async (request, response) => {
  const oldToken = request.cookies?.pricingos_refresh as string | undefined;
  if (!oldToken) { response.status(401).json({ error: { code: "SESSION_INVALID", message: "Sign in again to continue." } }); return; }
  const refresh = newRefreshToken();
  const session = await Session.findOneAndUpdate(
    { refreshTokenHash: digestToken(oldToken), revokedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { refreshTokenHash: digestToken(refresh), expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86400000) } },
    { new: true }
  );
  if (!session) { clearRefreshCookie(response); response.status(401).json({ error: { code: "SESSION_INVALID", message: "Session expired or already rotated. Sign in again." } }); return; }
  setRefreshCookie(response, refresh);
  response.json({ accessToken: createAccessToken(String(session.userId), String(session._id)), expiresIn: env.ACCESS_TOKEN_TTL_SECONDS });
});
authRouter.post("/logout", async (request, response) => {
  const token = request.cookies?.pricingos_refresh as string | undefined;
  if (token) await Session.updateOne({ refreshTokenHash: digestToken(token), revokedAt: null }, { $set: { revokedAt: new Date() } });
  clearRefreshCookie(response);
  response.status(204).end();
});
authRouter.post("/logout-all", requireAuth, async (request, response) => {
  await Session.updateMany({ userId: request.auth!.userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  clearRefreshCookie(response);
  response.status(204).end();
});
authRouter.get("/me", requireAuth, async (request, response) => {
  const user = await User.findById(request.auth!.userId).select("name email");
  const memberships = await Membership.find({ userId: request.auth!.userId, status: "active" }).populate("organizationId", "name slug").lean();
  response.json({ user: { id: String(user!._id), name: user!.name, email: user!.email }, organizations: memberships.map((m: any) => ({ id: String(m.organizationId._id), name: m.organizationId.name, slug: m.organizationId.slug, role: m.role })) });
});
authRouter.post("/organizations", requireAuth, async (request, response) => {
  const parsed = orgInput.safeParse(request.body);
  if (!parsed.success) { response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Organization name must be 2–120 characters." } }); return; }
  const organization = await Organization.create({
    name: parsed.data.name,
    slug: `${slugify(parsed.data.name) || "organization"}-${Math.random().toString(36).slice(2, 8)}`,
    createdBy: request.auth!.userId
  });
  await Membership.create({ organizationId: organization._id, userId: request.auth!.userId, role: "owner" });
  response.status(201).json({ organization: { id: String(organization._id), name: organization.name, slug: organization.slug, role: "owner" } });
});
authRouter.get("/organizations/:organizationId/members", requireAuth, requireOrganizationRole(), async (request, response) => {
  const members = await Membership.find({ organizationId: request.membership!.organizationId, status: "active" }).populate("userId", "name email").lean();
  response.json({ members: members.map((m: any) => ({ userId: String(m.userId._id), name: m.userId.name, email: m.userId.email, role: m.role })) });
});
authRouter.patch("/organizations/:organizationId/members/:userId/role", requireAuth, requireOrganizationRole("owner", "admin"), async (request, response) => {
  const parsed = z.object({ role: z.enum(memberRoles) }).safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Choose a supported organization role." } });
    return;
  }
  if (!mongoose.isObjectIdOrHexString(request.params.userId)) {
    response.status(400).json({ error: { code: "INVALID_MEMBER", message: "Invalid member identifier." } });
    return;
  }

  const organizationId = request.membership!.organizationId;
  const actorUserId = request.auth!.userId;
  const actorRole = request.membership!.role;
  const outcome = await withMongoTransaction(async (session) => {
    const target = await Membership.findOne({
      organizationId,
      userId: request.params.userId,
      status: "active"
    }).session(session);

    if (!target) return { status: 404 as const };
    if (target.role === "owner") return { status: 409 as const, code: "OWNER_PROTECTED" as const };
    if (actorRole === "admin" && target.role === "admin") {
      return { status: 403 as const, code: "ADMIN_PEER_PROTECTED" as const };
    }
    if (actorRole === "admin" && parsed.data.role === "admin") {
      return { status: 403 as const, code: "ADMIN_ASSIGNMENT_RESTRICTED" as const };
    }

    const previousRole = target.role;
    target.role = parsed.data.role;
    await target.save({ session });
    await AuditEvent.create([{
      organizationId,
      actorUserId,
      action: "membership.role_changed",
      targetType: "membership",
      targetId: String(target._id),
      metadata: {
        memberUserId: String(target.userId),
        previousRole,
        newRole: target.role
      }
    }], { session });

    return {
      status: 200 as const,
      member: { userId: String(target.userId), role: target.role }
    };
  });

  if (outcome.status === 404) {
    response.status(404).json({ error: { code: "MEMBER_NOT_FOUND", message: "Member not found." } });
    return;
  }
  if (outcome.status === 409) {
    response.status(409).json({ error: { code: outcome.code, message: "Owner role cannot be changed through member administration." } });
    return;
  }
  if (outcome.status === 403) {
    response.status(403).json({
      error: {
        code: "FORBIDDEN",
        message: outcome.code === "ADMIN_PEER_PROTECTED"
          ? "Only an owner can change an administrator's role."
          : "Only an owner can assign administrator access."
      }
    });
    return;
  }

  response.json({ member: outcome.member });
});

import type { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { Membership, Session, User } from "../models/index.js";
import { verifyAccessToken } from "../security/tokens.js";

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; sessionId: string };
      membership?: { organizationId: string; userId: string; role: string };
    }
  }
}

export function extractBearerToken(header?: string): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? "");
  return match?.[1] ?? null;
}

export async function requireAuth(request: Request, response: Response, next: NextFunction): Promise<void> {
  const token = extractBearerToken(request.header("authorization"));
  const claims = token ? verifyAccessToken(token) : null;
  if (!claims) { response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } }); return; }
  const [session, user] = await Promise.all([
    Session.findOne({ _id: claims.sessionId, userId: claims.userId, revokedAt: null, expiresAt: { $gt: new Date() } }),
    User.findOne({ _id: claims.userId, status: "active" })
  ]);
  if (!session || !user) { response.status(401).json({ error: { code: "SESSION_INVALID", message: "Your session is no longer active." } }); return; }
  request.auth = { userId: claims.userId, sessionId: claims.sessionId };
  next();
}

export function requireOrganizationRole(...roles: string[]) {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    const organizationId = request.params.organizationId;
    if (!request.auth) {
      response.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } });
      return;
    }
    if (!mongoose.isObjectIdOrHexString(organizationId)) {
      response.status(400).json({ error: { code: "INVALID_ORGANIZATION", message: "Invalid organization identifier." } });
      return;
    }

    try {
      const membership = await Membership.findOne({
        organizationId,
        userId: request.auth.userId,
        status: "active"
      }).lean() as unknown as {
        organizationId: unknown;
        userId: unknown;
        role: string;
      } | null;

      if (!membership) {
        response.status(404).json({
          error: { code: "ORGANIZATION_NOT_FOUND", message: "Organization not found." }
        });
        return;
      }
      if (roles.length && !roles.includes(membership.role)) {
        response.status(403).json({
          error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." }
        });
        return;
      }

      request.membership = {
        organizationId: String(membership.organizationId),
        userId: String(membership.userId),
        role: membership.role
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

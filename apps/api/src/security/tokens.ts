import { createHmac, randomBytes, timingSafeEqual, createHash, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { env } from "../config/env.js";
const scrypt = promisify(scryptCallback);
const b64 = (value: string | Buffer) => Buffer.from(value).toString("base64url");
export async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64) as Buffer;
  return { salt, hash: derived.toString("hex") };
}
export async function verifyPassword(password: string, salt: string, expected: string): Promise<boolean> {
  const actual = await scrypt(password, salt, 64) as Buffer;
  const wanted = Buffer.from(expected, "hex");
  return wanted.length === actual.length && timingSafeEqual(actual, wanted);
}
export function createAccessToken(userId: string, sessionId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64(JSON.stringify({ sub: userId, sid: sessionId, iat: now, exp: now + env.ACCESS_TOKEN_TTL_SECONDS }));
  const content = `${header}.${payload}`;
  return `${content}.${createHmac("sha256", env.JWT_SECRET).update(content).digest("base64url")}`;
}
export function verifyAccessToken(token: string): { userId: string; sessionId: string } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;
    if (!header || !payload || !signature) return null;
    if (![header, payload, signature].every(part => /^[A-Za-z0-9_-]+$/.test(part))) return null;
    const headerBytes = Buffer.from(header, "base64url");
    const payloadBytes = Buffer.from(payload, "base64url");
    const actual = Buffer.from(signature, "base64url");
    if (headerBytes.toString("base64url") !== header || payloadBytes.toString("base64url") !== payload || actual.toString("base64url") !== signature) return null;
    const parsedHeader = JSON.parse(headerBytes.toString()) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "JWT") return null;
    const content = `${header}.${payload}`;
    const expected = createHmac("sha256", env.JWT_SECRET).update(content).digest();
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const decoded = JSON.parse(payloadBytes.toString()) as { sub?: unknown; sid?: unknown; iat?: unknown; exp?: unknown };
    const now = Math.floor(Date.now() / 1000);
    if (typeof decoded.sub !== "string" || !decoded.sub || typeof decoded.sid !== "string" || !decoded.sid) return null;
    if (typeof decoded.iat !== "number" || !Number.isFinite(decoded.iat) || decoded.iat > now) return null;
    if (typeof decoded.exp !== "number" || !Number.isFinite(decoded.exp) || decoded.exp <= now || decoded.exp <= decoded.iat) return null;
    return { userId: decoded.sub, sessionId: decoded.sid };
  } catch { return null; }
}
export function newRefreshToken(): string { return randomBytes(48).toString("base64url"); }
export function digestToken(token: string): string { return createHash("sha256").update(token).digest("hex"); }

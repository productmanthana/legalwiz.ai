import type { Request, Response } from "express";
import { ipPrefix } from "./visitor";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, lt, or, isNull } from "drizzle-orm";
import { db, firmsTable, sessionsTable, usersTable, type User } from "@workspace/db";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

const COOKIE = "fintrace_session";
const SESSION_DAYS = 30;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [saltHex, hashHex] = stored.split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}

export async function startSession(req: Request, res: Response, userId: number): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessionsTable).values({
    tokenHash: sha256(token),
    userId,
    expiresAt,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300) || null,
    ipPrefix: ipPrefix(req),
    lastSeenAt: new Date(),
  });
  res.cookie(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: expiresAt });
}

export async function endSession(req: Request, res: Response): Promise<void> {
  const token = readToken(req);
  if (token) await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, sha256(token)));
  res.clearCookie(COOKIE, { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
}

export async function sessionUser(req: Request): Promise<User | null> {
  const token = readToken(req);
  if (!token) return null;
  const [row] = await db
    .select({ user: usersTable, firmStatus: firmsTable.status })
    .from(sessionsTable)
    .innerJoin(usersTable, eq(usersTable.id, sessionsTable.userId))
    .leftJoin(firmsTable, eq(firmsTable.id, usersTable.firmId))
    .where(and(eq(sessionsTable.tokenHash, sha256(token)), gt(sessionsTable.expiresAt, new Date())));
  if (!row || blockedReason(row.user, row.firmStatus)) return null;
  // "Last active" for the signed-in devices list, written at most every 5 minutes.
  const stale = new Date(Date.now() - 5 * 60_000);
  void db.update(sessionsTable).set({ lastSeenAt: new Date() })
    .where(and(eq(sessionsTable.tokenHash, sha256(token)), or(isNull(sessionsTable.lastSeenAt), lt(sessionsTable.lastSeenAt, stale))))
    .catch(() => {});
  return row.user;
}

/** Why an account may not sign in: switched off, or its firm is suspended. Super admins are never blocked. */
export function blockedReason(user: User, firmStatus: string | null | undefined): string | null {
  if (user.isSuperAdmin) return null;
  if (!user.isActive) return "This account has been switched off. Please contact your firm's administrator.";
  if (firmStatus === "suspended") return "Your firm's access is suspended. Please contact the JanataKanoon.ai administrator.";
  return null;
}

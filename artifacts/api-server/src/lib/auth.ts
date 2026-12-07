import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { and, eq, gt, lt } from "drizzle-orm";
import { db, sessionsTable, usersTable, type User } from "@workspace/db";

const COOKIE = "fintrace_session";
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(128)}`;
const SCRYPT_OPTIONS = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

function deriveKey(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, SCRYPT_OPTIONS, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function publicUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    workspace: user.workspace,
    role: user.role,
    organisation: user.organisation,
    onboarded: user.onboarded,
  };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await deriveKey(password, salt);
  return `${salt}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [salt, encoded] = (stored ?? DUMMY_HASH).split(":");
  const hash = await deriveKey(password, salt!);
  return timingSafeEqual(hash, Buffer.from(encoded!, "hex")) && stored !== null;
}

function sessionHash(req: Request): string | null {
  const token = req.headers.cookie?.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token)
    ? createHash("sha256").update(token).digest("hex")
    : null;
}

function cookieOptions(req: Request) {
  return { httpOnly: true, secure: req.secure, sameSite: "lax" as const, path: "/" };
}

export async function sessionUser(req: Request): Promise<User | null> {
  const tokenHash = sessionHash(req);
  if (!tokenHash) return null;
  const [row] = await db.select({ user: usersTable }).from(sessionsTable)
    .innerJoin(usersTable, eq(sessionsTable.userId, usersTable.id))
    .where(and(eq(sessionsTable.tokenHash, tokenHash), gt(sessionsTable.expiresAt, new Date())));
  return row?.user ?? null;
}

export async function startSession(req: Request, res: Response, userId: number): Promise<void> {
  const oldHash = sessionHash(req);
  if (oldHash) await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, oldHash));
  await db.delete(sessionsTable).where(lt(sessionsTable.expiresAt, new Date()));
  const token = randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    tokenHash: createHash("sha256").update(token).digest("hex"),
    userId,
    expiresAt: new Date(Date.now() + SESSION_MS),
  });
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
}

export async function endSession(req: Request, res: Response): Promise<void> {
  const tokenHash = sessionHash(req);
  if (tokenHash) await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, tokenHash));
  res.clearCookie(COOKIE, cookieOptions(req));
}

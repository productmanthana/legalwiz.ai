import { Router, type IRouter } from "express";
import { and, desc, eq, gt, ne } from "drizzle-orm";
import { db, sessionsTable, signInAttemptsTable, usersTable } from "@workspace/db";
import { ChangeMyPasswordBody } from "@workspace/api-zod";
import { currentUser } from "../lib/access";
import { audit } from "../lib/audit";
import { hashPassword, readToken, sha256, verifyPassword } from "../lib/auth";

const router: IRouter = Router();

/** A readable device name from the browser's user-agent string. */
function deviceName(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /curl|node|python/i.test(ua) ? "Script / API client" : "Browser";
  const os = /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Session ids shown to the user are a short prefix of the stored hash, never the cookie itself. */
const publicId = (hash: string) => hash.slice(0, 16);

router.get("/me/sessions", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const token = readToken(req);
  const mine = token ? sha256(token) : "";
  const rows = await db.select().from(sessionsTable)
    .where(and(eq(sessionsTable.userId, user.id), gt(sessionsTable.expiresAt, new Date())))
    .orderBy(desc(sessionsTable.createdAt));
  res.json(rows.map((s) => ({
    id: publicId(s.tokenHash),
    current: s.tokenHash === mine,
    device: deviceName(s.userAgent),
    ipPrefix: s.ipPrefix,
    createdAt: s.createdAt.toISOString(),
    lastSeenAt: s.lastSeenAt?.toISOString() ?? null,
    expiresAt: s.expiresAt.toISOString(),
  })));
});

router.post("/me/sessions/sign-out-others", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const token = readToken(req);
  const removed = await db.delete(sessionsTable)
    .where(and(eq(sessionsTable.userId, user.id), ne(sessionsTable.tokenHash, token ? sha256(token) : "")))
    .returning({ h: sessionsTable.tokenHash });
  await audit(req, { action: "security.signed_out_others", entityType: "user", entityId: user.id, summary: `Signed out ${removed.length} other device(s)` });
  res.json({ removed: removed.length });
});

router.delete("/me/sessions/:sessionId", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const id = String(req.params.sessionId);
  const rows = await db.select({ h: sessionsTable.tokenHash }).from(sessionsTable).where(eq(sessionsTable.userId, user.id));
  const hit = rows.find((r) => publicId(r.h) === id);
  if (!hit) {
    res.status(404).json({ error: "That device is not signed in" });
    return;
  }
  await db.delete(sessionsTable).where(eq(sessionsTable.tokenHash, hit.h));
  await audit(req, { action: "security.signed_out_device", entityType: "user", entityId: user.id, summary: "Signed out one device" });
  res.status(204).end();
});

router.post("/me/password", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const parsed = ChangeMyPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "The new password needs at least 8 characters" });
    return;
  }
  if (!(await verifyPassword(parsed.data.currentPassword, user.passwordHash))) {
    res.status(400).json({ error: "Your current password is not correct" });
    return;
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    res.status(400).json({ error: "Choose a password different from the current one" });
    return;
  }
  await db.update(usersTable).set({ passwordHash: await hashPassword(parsed.data.newPassword) }).where(eq(usersTable.id, user.id));
  // Every other device must sign in again with the new password.
  const token = readToken(req);
  await db.delete(sessionsTable).where(and(eq(sessionsTable.userId, user.id), ne(sessionsTable.tokenHash, token ? sha256(token) : "")));
  await audit(req, { action: "security.password_changed", entityType: "user", entityId: user.id, summary: "Changed own password; other devices signed out" });
  res.status(204).end();
});

router.get("/me/sign-in-activity", async (req, res): Promise<void> => {
  const user = currentUser(req);
  const rows = await db.select().from(signInAttemptsTable)
    .where(eq(signInAttemptsTable.email, user.email.toLowerCase()))
    .orderBy(desc(signInAttemptsTable.createdAt)).limit(20);
  res.json(rows.map((r) => ({ at: r.createdAt.toISOString(), success: r.success })));
});

export default router;

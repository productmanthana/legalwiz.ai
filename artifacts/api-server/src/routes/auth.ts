import { Router, type IRouter } from "express";
import { and, count, eq, gt } from "drizzle-orm";
import { db, firmsTable, signInAttemptsTable, usersTable } from "@workspace/db";
import { ipHash, makeLimiter } from "../lib/visitor";
import { SignInBody, SignUpBody } from "@workspace/api-zod";
import { blockedReason, endSession, hashPassword, startSession, verifyPassword } from "../lib/auth";
import { firmOf, workspaceFor } from "../lib/firms";
import { audit } from "../lib/audit";
import { serializeUser } from "./me";

const router: IRouter = Router();

/** Password guessing is slowed down: per account (8 failures / 15 min) and per connection. */
const LOCK_WINDOW_MS = 15 * 60_000;
const LOCK_FAILURES = 8;
const ipLimiter = makeLimiter(40, LOCK_WINDOW_MS);
const signUpLimiter = makeLimiter(10, 60 * 60_000);

router.post("/auth/sign-up", async (req, res): Promise<void> => {
  const parsed = SignUpBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please fill in your name, firm name, mobile number, profession, a valid email and a password of at least 8 characters" });
    return;
  }
  const b = parsed.data;
  const email = b.email.trim().toLowerCase();
  if (!signUpLimiter(ipHash(req))) {
    res.status(429).json({ error: "Too many accounts were created from this connection. Please try again later." });
    return;
  }
  const [taken] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email));
  if (taken) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }
  // Signing up opens a new firm, and the person who signs up is its admin.
  const passwordHash = await hashPassword(b.password);
  const user = await db.transaction(async (tx) => {
    const [firm] = await tx.insert(firmsTable).values({ name: b.firmName.trim(), city: b.city?.trim() || null, phone: b.mobile.trim(), email }).returning();
    const [u] = await tx
      .insert(usersTable)
      .values({
        email,
        displayName: b.displayName.trim(),
        passwordHash,
        role: b.role,
        workspace: workspaceFor(b.role),
        organisation: b.firmName.trim(),
        mobile: b.mobile.trim(),
        barEnrolment: b.barEnrolment?.trim() || null,
        city: b.city?.trim() || null,
        firmId: firm!.id,
        isFirmAdmin: true,
        onboarded: true,
      })
      .onConflictDoNothing()
      .returning();
    if (!u) throw Object.assign(new Error("taken"), { taken: true });
    return u;
  }).catch((e: { taken?: boolean }) => {
    if (e.taken) return null;
    throw e;
  });
  if (!user) {
    res.status(409).json({ error: "An account with this email already exists" });
    return;
  }
  await startSession(req, res, user.id);
  req.appUser = user;
  await audit(req, { action: "account.created", entityType: "user", entityId: user.id, summary: `Signed up and opened the firm "${b.firmName.trim()}"` });
  res.status(201).json(await serializeUser(user));
});

router.post("/auth/sign-in", async (req, res): Promise<void> => {
  const parsed = SignInBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your email and password" });
    return;
  }
  const email = parsed.data.email.trim().toLowerCase();
  const ip = ipHash(req);
  if (!ipLimiter(ip)) {
    res.status(429).json({ error: "Too many sign-in attempts from this connection. Please wait 15 minutes and try again." });
    return;
  }
  const [{ n: failures } = { n: 0 }] = await db.select({ n: count() }).from(signInAttemptsTable)
    .where(and(eq(signInAttemptsTable.email, email), eq(signInAttemptsTable.success, false), gt(signInAttemptsTable.createdAt, new Date(Date.now() - LOCK_WINDOW_MS))));
  if (Number(failures) >= LOCK_FAILURES) {
    res.status(429).json({ error: "This account is locked for 15 minutes after several wrong passwords. Please try again later." });
    return;
  }
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email));
  const ok = !!user && (await verifyPassword(parsed.data.password, user.passwordHash));
  await db.insert(signInAttemptsTable).values({ email, ipHash: ip, success: ok });
  if (!user || !ok) {
    res.status(401).json({ error: "Incorrect email or password" });
    return;
  }
  const blocked = blockedReason(user, (await firmOf(user))?.status);
  if (blocked) {
    res.status(403).json({ error: blocked });
    return;
  }
  await startSession(req, res, user.id);
  res.json(await serializeUser(user));
});

router.post("/auth/sign-out", async (req, res): Promise<void> => {
  await endSession(req, res);
  res.status(204).end();
});

export default router;

import { Router, type IRouter } from "express";
import { rateLimit } from "express-rate-limit";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { RegisterAccountBody, SignInBody } from "@workspace/api-zod";
import { endSession, hashPassword, publicUser, sessionUser, startSession, verifyPassword } from "../lib/auth";
import { audit } from "../lib/audit";

const router: IRouter = Router();
const attempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again in 15 minutes." },
});
const accountAttempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => String(req.body?.username ?? "").trim().toLowerCase(),
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again in 15 minutes." },
});

router.use("/auth", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.get("/auth/session", async (req, res): Promise<void> => {
  const user = await sessionUser(req);
  res.json({ user: user ? publicUser(user) : null });
});

router.post("/auth/register", attempts, async (req, res): Promise<void> => {
  const parsed = RegisterAccountBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Use a 3–32 character username (letters, numbers, dots, underscores or hyphens) and a 12–128 character password." });
    return;
  }
  const username = parsed.data.username.trim().toLowerCase();
  const passwordHash = await hashPassword(parsed.data.password);
  const [user] = await db.insert(usersTable).values({
    username, passwordHash, email: "", displayName: username,
  }).onConflictDoNothing().returning();
  if (!user) {
    res.status(409).json({ error: "That username is unavailable. Choose another username." });
    return;
  }
  req.appUser = user;
  await startSession(req, res, user.id);
  await audit(req, { action: "account.created", entityType: "user", entityId: user.id, summary: "Created username/password account" });
  res.status(201).json(publicUser(user));
});

router.post("/auth/sign-in", attempts, accountAttempts, async (req, res): Promise<void> => {
  const parsed = SignInBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your username and password." });
    return;
  }
  const username = parsed.data.username.trim().toLowerCase();
  const [user] = await db.select().from(usersTable).where(eq(usersTable.username, username));
  const valid = await verifyPassword(parsed.data.password, user?.passwordHash ?? null);
  if (!user || !valid) {
    res.status(401).json({ error: "Incorrect username or password." });
    return;
  }
  req.appUser = user;
  await startSession(req, res, user.id);
  await audit(req, { action: "account.signed_in", entityType: "user", entityId: user.id, summary: "Signed in with username/password" });
  res.json(publicUser(user));
});

router.post("/auth/sign-out", async (req, res): Promise<void> => {
  const user = await sessionUser(req);
  await endSession(req, res);
  if (user) {
    req.appUser = user;
    await audit(req, { action: "account.signed_out", entityType: "user", entityId: user.id, summary: "Signed out" });
  }
  res.sendStatus(204);
});

export default router;

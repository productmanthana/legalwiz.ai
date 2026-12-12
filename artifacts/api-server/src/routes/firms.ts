import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "node:stream";
import { and, count, eq, inArray } from "drizzle-orm";
import { db, casesTable, firmsTable, sessionsTable, usersTable, type Firm, type User } from "@workspace/db";
import { CreateFirmBody, CreateFirmUserBody, UpdateFirmBody, UpdateFirmUserBody } from "@workspace/api-zod";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { hashPassword } from "../lib/auth";
import { serializeFirm, workspaceFor } from "../lib/firms";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

function serializeFirmUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    mobile: u.mobile,
    barEnrolment: u.barEnrolment,
    city: u.city,
    isFirmAdmin: u.isFirmAdmin,
    isSuperAdmin: u.isSuperAdmin,
    isActive: u.isActive,
    firmId: u.firmId,
    createdAt: u.createdAt.toISOString(),
  };
}

/** Super admins manage every firm; a firm admin manages only their own. Sends 404/403 and returns null otherwise. */
async function loadManagedFirm(req: Request, res: Response, firmId: number): Promise<Firm | null> {
  const user = currentUser(req);
  const [f] = Number.isFinite(firmId) ? await db.select().from(firmsTable).where(eq(firmsTable.id, firmId)) : [];
  if (!f || (!isSuperAdmin(user) && user.firmId !== f.id)) {
    res.status(404).json({ error: "Firm not found" });
    return null;
  }
  if (!isSuperAdmin(user) && !user.isFirmAdmin) {
    res.status(403).json({ error: "Only your firm's administrator can do this" });
    return null;
  }
  return f;
}

function requireSuper(req: Request, res: Response): boolean {
  if (isSuperAdmin(currentUser(req))) return true;
  res.status(403).json({ error: "Only the janatakanoon.ai super admin can do this" });
  return false;
}

async function emailTaken(email: string): Promise<boolean> {
  const [u] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, email));
  return !!u;
}

async function insertUser(firmId: number, b: CreateUserInput) {
  const [u] = await db
    .insert(usersTable)
    .values({
      email: b.email.trim().toLowerCase(),
      displayName: b.displayName.trim(),
      passwordHash: await hashPassword(b.password),
      role: b.role,
      workspace: workspaceFor(b.role),
      mobile: b.mobile?.trim() || null,
      barEnrolment: b.barEnrolment?.trim() || null,
      city: b.city?.trim() || null,
      firmId,
      isFirmAdmin: !!b.isFirmAdmin,
      onboarded: true,
    })
    .onConflictDoNothing()
    .returning();
  return u ?? null;
}
type CreateUserInput = ReturnType<typeof CreateFirmUserBody.parse>;

router.get("/admin/firms", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const firms = await db.select().from(firmsTable).orderBy(firmsTable.name);
  const users = await db.select({ id: usersTable.id, firmId: usersTable.firmId, isFirmAdmin: usersTable.isFirmAdmin, displayName: usersTable.displayName }).from(usersTable);
  const cases = await db.select({ ownerId: casesTable.ownerId, n: count() }).from(casesTable).groupBy(casesTable.ownerId);
  res.json(
    firms.map((f) => {
      const members = users.filter((u) => u.firmId === f.id);
      const ids = new Set(members.map((m) => m.id));
      return {
        ...serializeFirm(f),
        userCount: members.length,
        caseCount: cases.filter((c) => ids.has(c.ownerId)).reduce((a, c) => a + Number(c.n), 0),
        admins: members.filter((m) => m.isFirmAdmin).map((m) => m.displayName),
      };
    }),
  );
});

router.post("/admin/firms", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const parsed = CreateFirmBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the firm name, and the admin's name, profession, a valid email and a password of at least 8 characters" });
    return;
  }
  const b = parsed.data;
  if (await emailTaken(b.admin.email.trim().toLowerCase())) {
    res.status(409).json({ error: `An account with ${b.admin.email} already exists` });
    return;
  }
  const [f] = await db
    .insert(firmsTable)
    .values({ name: b.name.trim(), address: b.address?.trim() || null, phone: b.phone?.trim() || null, email: b.email?.trim() || null, city: b.city?.trim() || null })
    .returning();
  const admin = await insertUser(f!.id, { ...b.admin, isFirmAdmin: true });
  if (!admin) {
    await db.delete(firmsTable).where(eq(firmsTable.id, f!.id));
    res.status(409).json({ error: `An account with ${b.admin.email} already exists` });
    return;
  }
  await db.update(usersTable).set({ organisation: f!.name }).where(eq(usersTable.id, admin.id));
  await audit(req, { action: "firm.created", entityType: "firm", entityId: f!.id, summary: `Created firm "${f!.name}" with admin ${admin.email}` });
  res.status(201).json(serializeFirm(f!));
});

router.get("/firms/:firmId", async (req, res): Promise<void> => {
  const f = await loadManagedFirm(req, res, intParam(req, "firmId"));
  if (f) res.json(serializeFirm(f));
});

router.patch("/firms/:firmId", async (req, res): Promise<void> => {
  const f = await loadManagedFirm(req, res, intParam(req, "firmId"));
  if (!f) return;
  const parsed = UpdateFirmBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { logoObjectPath, status, ...rest } = parsed.data;
  if (status !== undefined && status !== f.status && !requireSuper(req, res)) return;
  const patch: Partial<Firm> = {};
  for (const [k, v] of Object.entries(rest)) (patch as Record<string, unknown>)[k] = typeof v === "string" ? v.trim() || (k === "name" ? f.name : null) : v;
  if (status !== undefined) patch.status = status;
  if (logoObjectPath !== undefined) {
    if (logoObjectPath === null) patch.logoPath = null;
    else {
      const path = storage.normalizeObjectEntityPath(logoObjectPath);
      try {
        const file = await storage.getObjectEntityFile(path);
        const [meta] = await file.getMetadata();
        const type = String(meta.contentType ?? "");
        if (!/^image\/(png|jpe?g|webp|svg\+xml|gif)$/.test(type)) {
          res.status(400).json({ error: "The logo must be a PNG, JPG, WEBP, GIF or SVG image" });
          return;
        }
        if (Number(meta.size ?? 0) > LOGO_MAX_BYTES) {
          res.status(400).json({ error: "The logo must be smaller than 2 MB" });
          return;
        }
      } catch (e) {
        if (e instanceof ObjectNotFoundError) {
          res.status(400).json({ error: "The logo upload was not found; please upload it again" });
          return;
        }
        throw e;
      }
      patch.logoPath = path;
    }
  }
  const [updated] = await db.update(firmsTable).set(patch).where(eq(firmsTable.id, f.id)).returning();
  // The old logo file is removed once replaced.
  if (patch.logoPath !== undefined && f.logoPath && f.logoPath !== patch.logoPath) storage.deleteObjectEntity(f.logoPath).catch(() => {});
  if (patch.name && patch.name !== f.name) await db.update(usersTable).set({ organisation: patch.name }).where(eq(usersTable.firmId, f.id));
  // Suspending a firm signs its people out.
  if (patch.status === "suspended" && f.status !== "suspended") {
    const members = await db.select({ id: usersTable.id }).from(usersTable).where(and(eq(usersTable.firmId, f.id), eq(usersTable.isSuperAdmin, false)));
    if (members.length) await db.delete(sessionsTable).where(inArray(sessionsTable.userId, members.map((m) => m.id)));
  }
  const changed = [...Object.keys(rest), ...(status !== undefined ? ["status"] : []), ...(logoObjectPath !== undefined ? ["logo"] : [])].join(", ");
  await audit(req, { action: "firm.updated", entityType: "firm", entityId: f.id, summary: `Updated firm "${updated!.name}" (${changed})` });
  res.json(serializeFirm(updated!));
});

/** The firm logo, for the sidebar and reports. Any signed-in user may load it. */
router.get("/firms/:firmId/logo", async (req, res): Promise<void> => {
  const [f] = await db.select().from(firmsTable).where(eq(firmsTable.id, intParam(req, "firmId")));
  if (!f?.logoPath) {
    res.status(404).json({ error: "No logo" });
    return;
  }
  try {
    const file = await storage.getObjectEntityFile(f.logoPath);
    const response = await storage.downloadObject(file);
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.setHeader("Cache-Control", "private, max-age=86400");
    if (response.body) Readable.fromWeb(response.body as import("node:stream/web").ReadableStream<Uint8Array>).pipe(res);
    else res.end();
  } catch (e) {
    if (e instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "No logo" });
      return;
    }
    throw e;
  }
});

router.get("/firms/:firmId/users", async (req, res): Promise<void> => {
  const f = await loadManagedFirm(req, res, intParam(req, "firmId"));
  if (!f) return;
  const users = await db.select().from(usersTable).where(eq(usersTable.firmId, f.id)).orderBy(usersTable.displayName);
  res.json(users.map(serializeFirmUser));
});

router.post("/firms/:firmId/users", async (req, res): Promise<void> => {
  const f = await loadManagedFirm(req, res, intParam(req, "firmId"));
  if (!f) return;
  const parsed = CreateFirmUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the name, profession, a valid email and a password of at least 8 characters" });
    return;
  }
  const u = await insertUser(f.id, parsed.data);
  if (!u) {
    res.status(409).json({ error: `An account with ${parsed.data.email} already exists` });
    return;
  }
  await db.update(usersTable).set({ organisation: f.name }).where(eq(usersTable.id, u.id));
  await audit(req, { action: "firm.user_created", entityType: "user", entityId: u.id, summary: `Added ${u.email} to "${f.name}"${u.isFirmAdmin ? " as firm admin" : ""}` });
  res.status(201).json(serializeFirmUser(u));
});

router.patch("/firm-users/:userId", async (req, res): Promise<void> => {
  const me = currentUser(req);
  const [u] = await db.select().from(usersTable).where(eq(usersTable.id, intParam(req, "userId")));
  if (!u || (!isSuperAdmin(me) && (!u.firmId || u.firmId !== me.firmId))) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  if (!isSuperAdmin(me) && !me.isFirmAdmin) {
    res.status(403).json({ error: "Only your firm's administrator can do this" });
    return;
  }
  const parsed = UpdateFirmUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Check the details: passwords need at least 8 characters" });
    return;
  }
  const { password, isSuperAdmin: makeSuper, ...rest } = parsed.data;
  if (makeSuper !== undefined && makeSuper !== u.isSuperAdmin && !requireSuper(req, res)) return;
  if (u.id === me.id && (rest.isActive === false || rest.isFirmAdmin === false || makeSuper === false)) {
    res.status(400).json({ error: "You cannot switch off your own account or remove your own admin rights" });
    return;
  }
  const patch: Partial<User> = {};
  for (const [k, v] of Object.entries(rest)) (patch as Record<string, unknown>)[k] = typeof v === "string" ? v.trim() || (k === "displayName" ? u.displayName : null) : v;
  if (rest.role) patch.workspace = workspaceFor(rest.role);
  if (makeSuper !== undefined) patch.isSuperAdmin = makeSuper;
  if (password) patch.passwordHash = await hashPassword(password);
  const [updated] = await db.update(usersTable).set(patch).where(eq(usersTable.id, u.id)).returning();
  // A switched-off account or a new password ends the person's open sessions.
  if (u.id !== me.id && (password || (rest.isActive === false && u.isActive))) await db.delete(sessionsTable).where(eq(sessionsTable.userId, u.id));
  const what = [...Object.keys(rest), ...(makeSuper !== undefined ? ["super admin"] : []), ...(password ? ["password reset"] : [])].join(", ");
  await audit(req, { action: "firm.user_updated", entityType: "user", entityId: u.id, summary: `Updated ${u.email} (${what})` });
  res.json(serializeFirmUser(updated!));
});

export default router;

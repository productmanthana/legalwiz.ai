import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, firmsTable, userDeclarationsTable, usersTable, type UserDeclaration } from "@workspace/db";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { clientIp } from "../lib/visitor";
import { DECLARATION_VERSION, bodyHash, declarationBody, renderDeclarationPdf, roleLabel, type DeclarationBody } from "../lib/declaration";

const router: IRouter = Router();

async function firmName(firmId: number | null): Promise<string | null> {
  if (!firmId) return null;
  const [f] = await db.select({ name: firmsTable.name }).from(firmsTable).where(eq(firmsTable.id, firmId));
  return f?.name ?? null;
}

async function current(userId: number) {
  const [row] = await db.select().from(userDeclarationsTable)
    .where(and(eq(userDeclarationsTable.userId, userId), eq(userDeclarationsTable.version, DECLARATION_VERSION)));
  return row ?? null;
}

const summary = (r: UserDeclaration) => ({ id: r.id, version: r.version, signedName: r.signedName, acceptedAt: r.acceptedAt.toISOString() });

function sendPdf(res: Response, pdf: Buffer, name: string, inline: boolean) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${name}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.send(pdf);
}

const fileName = (r: Pick<UserDeclaration, "id" | "signedName">) =>
  `declaration-${r.signedName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "user"}-VG${r.id}.pdf`;

/** The current declaration, filled in with this user's details, and whether they have signed it. */
router.get("/declaration", async (req, res): Promise<void> => {
  const u = currentUser(req);
  const signed = await current(u.id);
  const body = signed ? (JSON.parse(signed.body) as DeclarationBody) : declarationBody({ name: u.displayName, role: u.role, firm: await firmName(u.firmId) ?? u.organisation });
  res.json({ version: DECLARATION_VERSION, body, signed: signed ? summary(signed) : null, name: u.displayName, email: u.email });
});

router.post("/declaration", async (req: Request, res): Promise<void> => {
  const u = currentUser(req);
  const { agree, signedName, version } = (req.body ?? {}) as { agree?: unknown; signedName?: unknown; version?: unknown };
  const name = typeof signedName === "string" ? signedName.trim().replace(/\s+/g, " ") : "";
  if (agree !== true) { res.status(400).json({ error: "Please tick the box to confirm you have read and agree." }); return; }
  if (name.length < 3 || name.length > 120) { res.status(400).json({ error: "Please type your full name as your signature." }); return; }
  if (version !== DECLARATION_VERSION) { res.status(409).json({ error: "The declaration was updated. Please reload the page and read it again." }); return; }
  const existing = await current(u.id);
  if (existing) { res.json(summary(existing)); return; }

  const firm = (await firmName(u.firmId)) ?? u.organisation;
  // The declaration names the person who signs it.
  const body = declarationBody({ name, role: u.role, firm });
  const json = JSON.stringify(body);
  const [row] = await db.insert(userDeclarationsTable).values({
    userId: u.id, version: DECLARATION_VERSION, signedName: name, email: u.email, role: u.role, firmName: firm, mobile: u.mobile,
    body: json, bodySha256: bodyHash(json), ipAddress: clientIp(req).replace(/^::ffff:/, "") || null,
    userAgent: String(req.headers["user-agent"] ?? "").slice(0, 300) || null,
  }).onConflictDoNothing().returning();
  const saved = row ?? (await current(u.id))!;
  await audit(req, { action: "declaration.signed", entityType: "user", entityId: u.id, summary: `Signed the user declaration (version ${DECLARATION_VERSION}) as "${name}"` });
  res.status(201).json(summary(saved));
});

/** Own copy: signed if signed, otherwise an unsigned preview. */
router.get("/declaration/pdf", async (req, res): Promise<void> => {
  const u = currentUser(req);
  const signed = await current(u.id);
  if (signed) { sendPdf(res, await renderDeclarationPdf(JSON.parse(signed.body), signed), fileName(signed), req.query.download !== "1"); return; }
  const body = declarationBody({ name: u.displayName, role: u.role, firm: (await firmName(u.firmId)) ?? u.organisation });
  sendPdf(res, await renderDeclarationPdf(body, null), "declaration-preview.pdf", req.query.download !== "1");
});

// ── Super admin ───────────────────────────────────────────────

router.get("/admin/declarations", async (req, res): Promise<void> => {
  if (!isSuperAdmin(currentUser(req))) { res.status(403).json({ error: "Super admins only" }); return; }
  const rows = await db.select({ d: userDeclarationsTable }).from(userDeclarationsTable).orderBy(desc(userDeclarationsTable.acceptedAt));
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(usersTable).where(eq(usersTable.isActive, true));
  res.json({
    currentVersion: DECLARATION_VERSION,
    totalUsers: total,
    items: rows.map(({ d }) => ({
      id: d.id, userId: d.userId, signedName: d.signedName, email: d.email, role: roleLabel(d.role), firmName: d.firmName, mobile: d.mobile,
      version: d.version, acceptedAt: d.acceptedAt.toISOString(), ipAddress: d.ipAddress, userAgent: d.userAgent,
    })),
  });
});

router.get("/admin/declarations/:id/pdf", async (req, res): Promise<void> => {
  const u = currentUser(req);
  if (!isSuperAdmin(u)) { res.status(403).json({ error: "Super admins only" }); return; }
  const [row] = await db.select().from(userDeclarationsTable).where(eq(userDeclarationsTable.id, intParam(req, "id")));
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  sendPdf(res, await renderDeclarationPdf(JSON.parse(row.body), row), fileName(row), req.query.download !== "1");
});

export default router;

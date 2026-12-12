import { Router, type IRouter, type Request, type Response } from "express";
import { desc, eq } from "drizzle-orm";
import { db, latestBriefsTable } from "@workspace/db";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { latestFeed, STATE_NAMES } from "../lib/latestFeed";

/** Public: the home-page feed (latest Indian Kanoon judgments + the state's briefs). */
export const briefsPublicRouter: IRouter = Router();

/** Super admin only: writing those briefs. */
export const briefsAdminRouter: IRouter = Router();

briefsPublicRouter.get("/briefs", async (req, res): Promise<void> => {
  const state = typeof req.query["state"] === "string" ? String(req.query["state"]) : null;
  try {
    res.json(await latestFeed(state));
  } catch (e) {
    req.log?.error({ err: e }, "Latest feed failed");
    res.status(502).json({ error: "The latest judgments could not be loaded right now." });
  }
});

briefsPublicRouter.get("/briefs/states", (_req, res): void => {
  res.json({ states: STATE_NAMES });
});

function requireSuperAdmin(req: Request, res: Response): boolean {
  if (!isSuperAdmin(currentUser(req))) {
    res.status(403).json({ error: "Only a super admin can edit the home-page briefs" });
    return false;
  }
  return true;
}

type BriefInput = { title: string; summary: string | null; url: string | null; court: string | null; state: string | null; publishedOn: string | null; active: boolean };

function readBrief(body: Record<string, unknown>): BriefInput | string {
  const title = String(body["title"] ?? "").trim();
  if (!title) return "A title is required";
  const url = String(body["url"] ?? "").trim();
  if (url && !/^https?:\/\//i.test(url)) return "The link must start with http:// or https://";
  const publishedOn = String(body["publishedOn"] ?? "").trim();
  if (publishedOn && !/^\d{4}-\d{2}-\d{2}$/.test(publishedOn)) return "The date must be YYYY-MM-DD";
  const state = String(body["state"] ?? "").trim();
  if (state && !STATE_NAMES.includes(state)) return "Unknown state";
  return {
    title,
    summary: String(body["summary"] ?? "").trim() || null,
    url: url || null,
    court: String(body["court"] ?? "").trim() || null,
    state: state || null,
    publishedOn: publishedOn || null,
    active: body["active"] === undefined ? true : !!body["active"],
  };
}

briefsAdminRouter.get("/briefs/admin", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const rows = await db.select().from(latestBriefsTable).orderBy(desc(latestBriefsTable.id));
  res.json(rows);
});

briefsAdminRouter.post("/briefs", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const input = readBrief(req.body ?? {});
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  const [row] = await db.insert(latestBriefsTable).values({ ...input, createdBy: currentUser(req).id }).returning();
  await audit(req, { action: "brief.created", entityType: "latest_brief", entityId: row!.id, summary: `Added home-page brief "${input.title}"` });
  res.status(201).json(row);
});

briefsAdminRouter.patch("/briefs/:id", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const input = readBrief(req.body ?? {});
  if (typeof input === "string") {
    res.status(400).json({ error: input });
    return;
  }
  const [row] = await db
    .update(latestBriefsTable)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(latestBriefsTable.id, intParam(req, "id")))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Brief not found" });
    return;
  }
  await audit(req, { action: "brief.updated", entityType: "latest_brief", entityId: row.id, summary: `Edited home-page brief "${input.title}"` });
  res.json(row);
});

briefsAdminRouter.delete("/briefs/:id", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const [row] = await db.delete(latestBriefsTable).where(eq(latestBriefsTable.id, intParam(req, "id"))).returning();
  if (!row) {
    res.status(404).json({ error: "Brief not found" });
    return;
  }
  await audit(req, { action: "brief.deleted", entityType: "latest_brief", entityId: row.id, summary: `Removed home-page brief "${row.title}"` });
  res.json({ ok: true });
});

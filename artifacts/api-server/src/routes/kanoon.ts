import { Router, type IRouter, type Request, type Response } from "express";
import { eq } from "drizzle-orm";
import { db, caseLegalWatchesTable } from "@workspace/db";
import { currentUser, intParam, isSuperAdmin, loadCase } from "../lib/access";
import { audit } from "../lib/audit";
import {
  getKanoonCitations,
  getKanoonDocument,
  getKanoonFragments,
  getKanoonOriginal,
  kanoonConfigured,
  kanoonFiltersFrom,
  kanoonHtmlToText,
  kanoonUsage,
  searchKanoon,
} from "../lib/indianKanoon";
import { hearingPack, listAlerts, runWatch } from "../lib/legalWatch";
import { renderJudgmentPdf } from "../lib/judgmentPdf";

const router: IRouter = Router();

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function notConfigured(res: Response): boolean {
  if (kanoonConfigured()) return false;
  res.status(503).json({ error: "Indian Kanoon is not configured" });
  return true;
}

// Search Indian Kanoon with court/tribunal (doctypes), date range, citation,
// judge (author/bench) and title filters. Cached for 24 hours per filter set.
router.get("/legal-kanoon/search", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  const filters = kanoonFiltersFrom(req.query as Record<string, unknown>);
  const typed = String(req.query["q"] ?? "").trim();
  const q = typed || filters.cite || "";
  if (q.length < 3) {
    res.status(400).json({ error: "Enter at least 3 characters, or a citation to look up" });
    return;
  }
  const page = Number(req.query["page"] ?? 0) || 0;
  const maxCites = Number(req.query["maxCites"] ?? 0) || 0;
  try {
    const r = await searchKanoon(q, { page, userId: currentUser(req).id, filters, maxCites });
    res.json({ ...r, page, source: "indiankanoon" });
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon search failed");
    res.status(502).json({ error: "Indian Kanoon search is unavailable right now. Try again shortly." });
  }
});

// Opens one judgment (full text + its cited/citing judgments). Stored once.
router.get("/legal-kanoon/doc/:tid", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  try {
    const r = await getKanoonDocument(String(req.params.tid), currentUser(req).id, { withCites: true });
    res.json(r);
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon document failed");
    res.status(502).json({ error: "This judgment could not be opened right now. Try again shortly." });
  }
});

// Only the paragraphs matching a query, so the AI can quote the holding fast.
router.get("/legal-kanoon/doc/:tid/fragments", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  const q = String(req.query["q"] ?? "").trim();
  if (q.length < 2) {
    res.status(400).json({ error: "Enter the words to find in this judgment" });
    return;
  }
  try {
    res.json(await getKanoonFragments(String(req.params.tid), q, currentUser(req).id));
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon fragments failed");
    res.status(502).json({ error: "The matching paragraphs could not be read right now. Try again shortly." });
  }
});

// The original court copy (origdoc): metadata first, then the document itself.
router.get("/legal-kanoon/doc/:tid/original", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  try {
    const r = await getKanoonOriginal(String(req.params.tid), currentUser(req).id);
    res.json({ type: r.type, cached: r.cached, costPaise: r.costPaise });
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon original copy failed");
    res.status(502).json({ error: "The court copy could not be opened right now. Try again shortly." });
  }
});

// Serves the stored court copy inline, so the browser's PDF viewer can show it.
router.get("/legal-kanoon/doc/:tid/original.pdf", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  try {
    const r = await getKanoonOriginal(String(req.params.tid), currentUser(req).id);
    if (r.type.includes("pdf")) {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="judgment-${String(req.params.tid).replace(/[^0-9a-z]/gi, "")}.pdf"`);
      res.send(Buffer.from(r.base64, "base64"));
      return;
    }
    res.type("text/plain").send(kanoonHtmlToText(Buffer.from(r.base64, "base64").toString("utf8")));
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon original copy failed");
    res.status(502).json({ error: "The court copy could not be opened right now. Try again shortly." });
  }
});

// A print-ready A4 PDF of the judgment, downloaded directly from any answer or result.
router.get("/legal-kanoon/doc/:tid/pdf", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  try {
    const r = await getKanoonDocument(String(req.params.tid), currentUser(req).id);
    const buf = await renderJudgmentPdf(r.doc);
    const name = (r.doc.title || `judgment-${r.doc.tid}`).replace(/[^A-Za-z0-9-_ ]+/g, "_").trim().slice(0, 80) || `judgment-${r.doc.tid}`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${name}.pdf"`);
    res.send(buf);
  } catch (e) {
    req.log?.error({ err: e }, "Judgment PDF failed");
    res.status(502).json({ error: "The judgment PDF could not be prepared right now. Try again shortly." });
  }
});

// Citation map: the top judgments this one cites and the top that cite it.
router.get("/legal-kanoon/doc/:tid/citations", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  try {
    res.json(await getKanoonCitations(String(req.params.tid), currentUser(req).id));
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon citations failed");
    res.status(502).json({ error: "The citation map could not be read right now. Try again shortly." });
  }
});

// Running cost meter: calls made, rupees spent and rupees saved by caching.
/** Spend is visible to super admins only; everyone else gets nothing back. */
router.get("/legal-kanoon/usage", async (req, res): Promise<void> => {
  if (!isSuperAdmin(currentUser(req))) {
    res.status(403).json({ error: "Only a super admin can view legal-search spend" });
    return;
  }
  res.json(await kanoonUsage());
});

// --- Case watch: one automatic search a day per case legal issue ---

router.get("/cases/:caseId/legal-watch", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const watches = await db.select().from(caseLegalWatchesTable).where(eq(caseLegalWatchesTable.caseId, ctx.c.id)).orderBy(caseLegalWatchesTable.id);
  res.json({ watches, alerts: await listAlerts(ctx.c.id), configured: kanoonConfigured() });
});

router.post("/cases/:caseId/legal-watch", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  if (ctx.role === "reviewer") {
    res.status(403).json({ error: "Reviewers cannot set up a case watch" });
    return;
  }
  const query = String(req.body?.query ?? "").trim();
  if (query.length < 3) {
    res.status(400).json({ error: "Describe the legal issues to watch (at least 3 characters)" });
    return;
  }
  const doctypes = String(req.body?.doctypes ?? "").trim() || null;
  const hearing = String(req.body?.lastHearingDate ?? "").trim();
  const [w] = await db
    .insert(caseLegalWatchesTable)
    .values({ caseId: ctx.c.id, query, doctypes, lastHearingDate: DATE.test(hearing) ? hearing : null, createdBy: currentUser(req).displayName })
    .returning();
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "legal_watch.created", entityType: "legal_watch", entityId: w!.id, summary: `Set up a case watch for “${query}”`, next: { query, doctypes } });
  res.status(201).json(w);
});

async function loadWatch(req: Request, res: Response, id: number) {
  const [w] = await db.select().from(caseLegalWatchesTable).where(eq(caseLegalWatchesTable.id, id));
  if (!w) {
    res.status(404).json({ error: "Watch not found" });
    return undefined;
  }
  const ctx = await loadCase(req, res, w.caseId);
  if (!ctx) return undefined;
  return { watch: w, ctx };
}

router.patch("/legal-watch/:watchId", async (req, res): Promise<void> => {
  const found = await loadWatch(req, res, intParam(req, "watchId"));
  if (!found) return;
  if (found.ctx.role === "reviewer") {
    res.status(403).json({ error: "Reviewers cannot change a case watch" });
    return;
  }
  const patch: Partial<typeof caseLegalWatchesTable.$inferInsert> = {};
  if (typeof req.body?.query === "string" && req.body.query.trim().length >= 3) patch.query = req.body.query.trim();
  if (typeof req.body?.doctypes === "string") patch.doctypes = req.body.doctypes.trim() || null;
  if (typeof req.body?.lastHearingDate === "string") patch.lastHearingDate = DATE.test(req.body.lastHearingDate) ? req.body.lastHearingDate : null;
  if (typeof req.body?.enabled === "boolean") patch.enabled = req.body.enabled;
  if (!Object.keys(patch).length) {
    res.status(400).json({ error: "Nothing to change" });
    return;
  }
  const [w] = await db.update(caseLegalWatchesTable).set(patch).where(eq(caseLegalWatchesTable.id, found.watch.id)).returning();
  await audit(req, { caseId: found.ctx.c.id, caseTitle: found.ctx.c.title, action: "legal_watch.updated", entityType: "legal_watch", entityId: found.watch.id, summary: "Updated a case watch", previous: { query: found.watch.query, doctypes: found.watch.doctypes, enabled: found.watch.enabled }, next: patch });
  res.json(w);
});

router.delete("/legal-watch/:watchId", async (req, res): Promise<void> => {
  const found = await loadWatch(req, res, intParam(req, "watchId"));
  if (!found) return;
  if (found.ctx.role === "reviewer") {
    res.status(403).json({ error: "Reviewers cannot remove a case watch" });
    return;
  }
  await db.delete(caseLegalWatchesTable).where(eq(caseLegalWatchesTable.id, found.watch.id));
  await audit(req, { caseId: found.ctx.c.id, caseTitle: found.ctx.c.title, action: "legal_watch.deleted", entityType: "legal_watch", entityId: found.watch.id, summary: `Removed the case watch for “${found.watch.query}”` });
  res.sendStatus(204);
});

// Check now: the same daily search, run on demand.
router.post("/legal-watch/:watchId/run", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  const found = await loadWatch(req, res, intParam(req, "watchId"));
  if (!found) return;
  try {
    res.json(await runWatch(found.watch, currentUser(req).id));
  } catch (e) {
    req.log?.error({ err: e }, "Case watch run failed");
    res.status(502).json({ error: "The watch could not run right now. Try again shortly." });
  }
});

// Night-before hearing pack: judgments since the last hearing date.
router.post("/legal-watch/:watchId/hearing-pack", async (req, res): Promise<void> => {
  if (notConfigured(res)) return;
  const found = await loadWatch(req, res, intParam(req, "watchId"));
  if (!found) return;
  try {
    res.json(await hearingPack(found.watch, currentUser(req).id));
  } catch (e) {
    req.log?.error({ err: e }, "Hearing pack failed");
    res.status(502).json({ error: "The hearing pack could not be prepared right now. Try again shortly." });
  }
});

export default router;

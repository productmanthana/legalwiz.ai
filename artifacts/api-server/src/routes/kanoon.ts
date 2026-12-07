import { Router, type IRouter } from "express";
import { currentUser } from "../lib/access";
import { getKanoonDocument, kanoonConfigured, kanoonUsage, searchKanoon } from "../lib/indianKanoon";

const router: IRouter = Router();

// Search Indian Kanoon (Supreme Court, High Courts, tribunals). Cached for 24 hours.
router.get("/legal-kanoon/search", async (req, res): Promise<void> => {
  if (!kanoonConfigured()) {
    res.status(503).json({ error: "Indian Kanoon is not configured" });
    return;
  }
  const q = String(req.query["q"] ?? "").trim();
  if (q.length < 3) {
    res.status(400).json({ error: "Enter at least 3 characters" });
    return;
  }
  const page = Number(req.query["page"] ?? 0) || 0;
  try {
    const r = await searchKanoon(q, { page, userId: currentUser(req).id });
    res.json({ ...r, source: "indiankanoon" });
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon search failed");
    res.status(502).json({ error: "Indian Kanoon search is unavailable right now. Try again shortly." });
  }
});

// Opens one judgment. Downloaded once, then served from the database for free.
router.get("/legal-kanoon/doc/:tid", async (req, res): Promise<void> => {
  if (!kanoonConfigured()) {
    res.status(503).json({ error: "Indian Kanoon is not configured" });
    return;
  }
  try {
    const r = await getKanoonDocument(String(req.params.tid), currentUser(req).id);
    res.json(r);
  } catch (e) {
    req.log?.error({ err: e }, "Indian Kanoon document failed");
    res.status(502).json({ error: "This judgment could not be opened right now. Try again shortly." });
  }
});

// Running cost meter: calls made, rupees spent and rupees saved by caching.
router.get("/legal-kanoon/usage", async (_req, res): Promise<void> => {
  res.json(await kanoonUsage());
});

export default router;

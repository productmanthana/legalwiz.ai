import { Router, type IRouter, type Request, type Response } from "express";
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, lte, or, type SQL } from "drizzle-orm";
import { db, newsAudioTable, newsStoriesTable, type NewsStoryRow } from "@workspace/db";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { courtByKey, NEWS_HIGH_COURTS, NEWS_TOPICS, runNewsDesk, SUPREME_COURT } from "../lib/newsDesk";

/** Public: Janata Kanoon News, readable without signing in. */
export const newsPublicRouter: IRouter = Router();
/** Super admin only: hide / pin stories and run the news desk. */
export const newsAdminRouter: IRouter = Router();

type Card = Omit<NewsStoryRow, "body" | "tid" | "createdAt" | "brief"> & { readMinutes: number; hasAudio?: boolean };
type Full = NewsStoryRow & { readMinutes: number; hasAudio: boolean };

const minutes = (body: string) => Math.max(2, Math.round(body.split(/\s+/).length / 200));
const toCard = (s: NewsStoryRow, withAudio?: Set<number>): Card => {
  const { body, tid: _tid, createdAt: _c, brief: _b, ...rest } = s;
  return { ...rest, readMinutes: minutes(body), ...(withAudio ? { hasAudio: withAudio.has(s.id) } : {}) };
};
/** Ids (among these stories) that have a recorded audio chat. */
async function audioSet(rows: NewsStoryRow[]): Promise<Set<number>> {
  if (!rows.length) return new Set();
  const a = await db.select({ id: newsAudioTable.storyId }).from(newsAudioTable).where(inArray(newsAudioTable.storyId, rows.map((r) => r.id)));
  return new Set(a.map((x) => x.id));
}
const order = [desc(newsStoriesTable.pinned), desc(newsStoriesTable.judgmentDate), desc(newsStoriesTable.publishedAt)];
const visible = eq(newsStoriesTable.hidden, false);

/** Everything the news home page needs in one call. */
newsPublicRouter.get("/news/home", async (_req, res): Promise<void> => {
  const [rows, audioRows] = await Promise.all([
    db.select().from(newsStoriesTable).where(visible).orderBy(...order).limit(400),
    db.select({ id: newsAudioTable.storyId }).from(newsAudioTable),
  ]);
  const withAudio = new Set(audioRows.map((a) => a.id));
  const card = (s: NewsStoryRow) => toCard(s, withAudio);
  const sc = rows.filter((r) => r.courtType === "sc");
  const lead = sc.find((r) => r.pinned) ?? rows.find((r) => r.pinned) ?? sc[0] ?? rows[0] ?? null;
  const byCourt: Record<string, Card[]> = {};
  for (const c of NEWS_HIGH_COURTS) byCourt[c.key] = rows.filter((r) => r.courtKey === c.key).slice(0, 12).map(card);
  byCourt["all"] = rows.filter((r) => r.courtType === "hc").slice(0, 24).map(card);
  const byTopic: Record<string, Card[]> = {};
  for (const t of NEWS_TOPICS) byTopic[t] = rows.filter((r) => r.topic === t).slice(0, 4).map(card);
  res.json({
    lead: lead ? card(lead) : null,
    latest: rows.filter((r) => r.id !== lead?.id).slice(0, 60).map(card),
    supremeCourt: sc.filter((r) => r.id !== lead?.id).slice(0, 4).map(card),
    highCourts: NEWS_HIGH_COURTS.map((c) => ({ key: c.key, name: c.name, short: c.short, count: rows.filter((r) => r.courtKey === c.key).length })),
    byCourt,
    byTopic,
    total: rows.length,
  });
});

/** Escapes a user string for a LIKE pattern. */
const likeOf = (v: string) => `%${v.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
/** A date filter is only used when it is a real YYYY-MM-DD. */
const dayOf = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

/**
 * A list of stories: by court, topic or a search, narrowed by any of the filters the
 * listing pages offer — court, topic, outcome, Act/section, judgment dates, audio and order.
 */
newsPublicRouter.get("/news/list", async (req, res): Promise<void> => {
  const str = (k: string) => (typeof req.query[k] === "string" ? (req.query[k] as string).trim() : "");
  const court = str("court");
  const topic = str("topic");
  const q = str("q").slice(0, 100);
  const outcome = str("outcome");
  const law = str("law");
  const from = dayOf(str("from"));
  const to = dayOf(str("to"));
  const audioOnly = str("audio") === "1";
  const oldest = str("sort") === "oldest";
  const page = Math.max(0, Number(req.query["page"]) || 0);

  const conds: SQL[] = [visible];
  if (court === "high-courts") conds.push(eq(newsStoriesTable.courtType, "hc"));
  else if (court) conds.push(eq(newsStoriesTable.courtKey, court));
  if (topic) conds.push(eq(newsStoriesTable.topic, topic));
  if (outcome) conds.push(eq(newsStoriesTable.outcome, outcome));
  if (law) conds.push(ilike(newsStoriesTable.law, likeOf(law)));
  if (from) conds.push(gte(newsStoriesTable.judgmentDate, from));
  if (to) conds.push(lte(newsStoriesTable.judgmentDate, to));
  if (audioOnly) conds.push(inArray(newsStoriesTable.id, db.select({ id: newsAudioTable.storyId }).from(newsAudioTable)));
  if (q) {
    const like = likeOf(q);
    conds.push(or(ilike(newsStoriesTable.headline, like), ilike(newsStoriesTable.standfirst, like), ilike(newsStoriesTable.court, like),
      ilike(newsStoriesTable.law, like), ilike(newsStoriesTable.topic, like), ilike(newsStoriesTable.body, like))!);
  }
  const where = and(...conds);
  const [rows, [n], facetRows] = await Promise.all([
    db.select().from(newsStoriesTable).where(where).orderBy(...(oldest ? [asc(newsStoriesTable.judgmentDate), asc(newsStoriesTable.publishedAt)] : order)).limit(24).offset(page * 24),
    db.select({ n: count() }).from(newsStoriesTable).where(where),
    // The choices every filter offers, taken from the reports themselves.
    db.select({ courtType: newsStoriesTable.courtType, courtKey: newsStoriesTable.courtKey, topic: newsStoriesTable.topic, outcome: newsStoriesTable.outcome, law: newsStoriesTable.law }).from(newsStoriesTable).where(visible),
  ]);

  const courtCounts = new Map<string, number>();
  let sc = 0, hc = 0;
  for (const r of facetRows) {
    if (r.courtType === "sc") { sc++; continue; }
    hc++;
    courtCounts.set(r.courtKey, (courtCounts.get(r.courtKey) ?? 0) + 1);
  }
  const unique = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort();
  const facets = {
    courts: [
      { key: SUPREME_COURT.key, name: SUPREME_COURT.name, short: SUPREME_COURT.short, count: sc },
      { key: "high-courts", name: "All High Courts", short: "All High Courts", count: hc },
      ...NEWS_HIGH_COURTS.map((c) => ({ key: c.key, name: c.name, short: c.short, count: courtCounts.get(c.key) ?? 0 })),
    ],
    topics: NEWS_TOPICS.map((t) => ({ name: t, count: facetRows.filter((r) => r.topic === t).length })),
    outcomes: unique(facetRows.map((r) => r.outcome)),
    laws: unique(facetRows.map((r) => r.law)).slice(0, 200),
  };

  const c = court && court !== "high-courts" ? courtByKey(court) : null;
  const withAudio = await audioSet(rows);
  res.json({ stories: rows.map((s) => toCard(s, withAudio)), total: Number(n?.n ?? 0), page, pageSize: 24, courtName: c?.name ?? (court === "high-courts" ? "High Courts" : null), facets });
});

/** Law Firms: firms and advocates who appeared in the judgments we report, each with their cases. */
newsPublicRouter.get("/news/law-firms", async (_req, res): Promise<void> => {
  const rows = await db.select().from(newsStoriesTable).where(and(visible, isNotNull(newsStoriesTable.brief))).orderBy(...order).limit(400);
  type Entry = { key: string; name: string; kind: "firm" | "advocate"; senior: boolean; government: boolean; members: string[];
    cases: { slug: string; headline: string; court: string; courtKey: string; imageKey: string; judgmentDate: string | null; side: string; outcome: string | null; hasAudio: boolean }[] };
  const map = new Map<string, Entry>();
  const withAudio = await audioSet(rows);
  const keyOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  for (const s of rows) for (const c of s.brief?.counsel ?? []) {
    const kind = c.firm ? "firm" : "advocate";
    const key = `${kind}-${keyOf(c.firm ?? c.name)}`;
    const e: Entry = map.get(key) ?? { key, name: c.firm ?? c.name, kind, senior: false, government: false, members: [], cases: [] };
    e.senior ||= c.senior;
    e.government ||= c.government;
    if (c.firm && !e.members.includes(c.name)) e.members.push(c.name);
    if (!e.cases.some((x) => x.slug === s.slug)) {
      e.cases.push({ slug: s.slug, headline: s.headline, court: s.court, courtKey: s.courtKey, imageKey: s.imageKey, judgmentDate: s.judgmentDate, side: c.side, outcome: s.outcome, hasAudio: withAudio.has(s.id) });
    }
    map.set(key, e);
  }
  const entries = [...map.values()].sort((a, b) => b.cases.length - a.cases.length || (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "firm" ? -1 : 1));
  res.json({ entries, stories: rows.filter((s) => s.brief?.counsel?.length).length });
});

/** The story's two-host conversation, streamed for listening on the page (inline, never as an attachment). */
newsPublicRouter.get("/news/stories/:slug/audio", async (req, res): Promise<void> => {
  const [row] = await db.select({ audio: newsAudioTable.audio }).from(newsAudioTable)
    .innerJoin(newsStoriesTable, eq(newsStoriesTable.id, newsAudioTable.storyId))
    .where(and(eq(newsStoriesTable.slug, String(req.params.slug)), visible));
  if (!row) {
    res.status(404).json({ error: "No audio for this story yet." });
    return;
  }
  const buf = row.audio;
  res.setHeader("Content-Type", "audio/mpeg");
  res.setHeader("Content-Disposition", "inline");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=3600");
  // Browsers seek with Range requests.
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
  if (m && (m[1] || m[2])) {
    const start = m[1] ? Number(m[1]) : Math.max(0, buf.length - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    if (start >= buf.length || start > end) {
      res.status(416).setHeader("Content-Range", `bytes */${buf.length}`).end();
      return;
    }
    res.status(206).setHeader("Content-Range", `bytes ${start}-${end}/${buf.length}`);
    res.setHeader("Content-Length", String(end - start + 1));
    res.end(buf.subarray(start, end + 1));
    return;
  }
  res.setHeader("Content-Length", String(buf.length));
  res.end(buf);
});

newsPublicRouter.get("/news/stories/:slug", async (req, res): Promise<void> => {
  const [s] = await db.select().from(newsStoriesTable).where(and(eq(newsStoriesTable.slug, String(req.params.slug)), visible));
  if (!s) {
    res.status(404).json({ error: "This story is not available." });
    return;
  }
  const related = await db.select().from(newsStoriesTable)
    .where(and(visible, or(eq(newsStoriesTable.courtKey, s.courtKey), eq(newsStoriesTable.topic, s.topic))))
    .orderBy(...order).limit(5);
  const withAudio = await audioSet([s, ...related]);
  const full: Full = { ...s, readMinutes: minutes(s.body), hasAudio: withAudio.has(s.id) };
  res.json({ story: full, related: related.filter((r) => r.id !== s.id).slice(0, 4).map((r) => toCard(r, withAudio)) });
});

/* ------------------------------------------------------------------ sharing */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const origin = (req: Request) => `${String(req.headers["x-forwarded-proto"] ?? req.protocol).split(",")[0]}://${req.get("host")}`;

/** WhatsApp, LinkedIn and X do not run JavaScript: shared story links land here first for the title and photo. */
newsPublicRouter.get("/share/news/:slug", async (req, res): Promise<void> => {
  const [s] = await db.select().from(newsStoriesTable).where(and(eq(newsStoriesTable.slug, String(req.params.slug)), visible));
  const base = origin(req);
  if (!s) {
    res.redirect(302, `${base}/`);
    return;
  }
  const url = `${base}/news/${s.slug}`;
  const image = `${base}/images/news/${s.imageKey}.jpg`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src * data:; script-src 'unsafe-inline'");
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(s.headline)} · Janata Kanoon News</title>
<meta name="description" content="${esc(s.standfirst)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="Janata Kanoon News">
<meta property="og:title" content="${esc(s.headline)}"><meta property="og:description" content="${esc(s.standfirst)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(s.headline)}">
<meta name="twitter:description" content="${esc(s.standfirst)}"><meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(url)}">
</head><body><p><a href="${esc(url)}">${esc(s.headline)}</a></p><script>location.replace(${JSON.stringify(url)})</script></body></html>`);
});

/** For the sitemap. */
export async function newsSitemapEntries(base: string): Promise<{ loc: string; lastmod: string | null }[]> {
  const rows = await db.select({ slug: newsStoriesTable.slug, publishedAt: newsStoriesTable.publishedAt }).from(newsStoriesTable)
    .where(visible).orderBy(desc(newsStoriesTable.publishedAt)).limit(5000);
  return [
    { loc: `${base}/about`, lastmod: null },
    { loc: `${base}/news/court/${SUPREME_COURT.key}`, lastmod: null },
    ...NEWS_HIGH_COURTS.map((c) => ({ loc: `${base}/news/court/${c.key}`, lastmod: null })),
    ...rows.map((r) => ({ loc: `${base}/news/${r.slug}`, lastmod: r.publishedAt.toISOString() })),
  ];
}

/* ------------------------------------------------------------------ super admin */

function requireSuperAdmin(req: Request, res: Response): boolean {
  if (!isSuperAdmin(currentUser(req))) {
    res.status(403).json({ error: "Only a super admin can manage Janata Kanoon News" });
    return false;
  }
  return true;
}

newsAdminRouter.get("/admin/news", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const rows = await db.select().from(newsStoriesTable).orderBy(desc(newsStoriesTable.publishedAt)).limit(300);
  res.json({ stories: rows.map((s) => toCard(s)) });
});

newsAdminRouter.patch("/admin/news/:id", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const body = (req.body ?? {}) as { hidden?: unknown; pinned?: unknown };
  const set: Partial<{ hidden: boolean; pinned: boolean }> = {};
  if (typeof body.hidden === "boolean") set.hidden = body.hidden;
  if (typeof body.pinned === "boolean") set.pinned = body.pinned;
  if (!Object.keys(set).length) {
    res.status(400).json({ error: "Nothing to change" });
    return;
  }
  const [s] = await db.update(newsStoriesTable).set(set).where(eq(newsStoriesTable.id, intParam(req, "id"))).returning();
  if (!s) {
    res.status(404).json({ error: "Story not found" });
    return;
  }
  await audit(req, { action: "news.story_updated", entityType: "news_story", entityId: s.id, summary: `${set.hidden !== undefined ? (set.hidden ? "Hid" : "Showed") : set.pinned ? "Pinned" : "Unpinned"} news story: ${s.headline}` });
  res.json(toCard(s));
});

newsAdminRouter.post("/admin/news/run", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  // The run can take several minutes; answer at once and let it finish in the background.
  runNewsDesk().catch((e) => req.log.error({ err: e }, "News desk run failed"));
  await audit(req, { action: "news.desk_run", entityType: "news_story", entityId: 0, summary: "Asked the news desk to write new stories" });
  res.status(202).json({ message: "The news desk is writing new stories. They will appear here over the next few minutes." });
});

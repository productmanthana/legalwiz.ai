import { Router, type IRouter, type Request, type Response } from "express";
import { Readable } from "node:stream";
import { and, count, desc, eq, inArray } from "drizzle-orm";
import { db, podcastCommentsTable, podcastEpisodesTable, podcastLikesTable, type PodcastComment, type PodcastEpisode } from "@workspace/db";
import { AddPodcastCommentBody, CreatePodcastBody, ModeratePodcastCommentBody, UpdatePodcastBody } from "@workspace/api-zod";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { ipHash, makeLimiter, visitorId } from "../lib/visitor";
import { makePodcastVideo } from "../lib/podcastVideo";
import { newsSitemapEntries } from "./news";

/** Public: listing, playing, liking and commenting. */
export const podcastsPublicRouter: IRouter = Router();
/** Super admin: publishing episodes and moderating comments. */
export const podcastsAdminRouter: IRouter = Router();

const storage = new ObjectStorageService();
const commentLimiter = makeLimiter(5, 10 * 60 * 1000);
const likeLimiter = makeLimiter(60, 10 * 60 * 1000);
const viewSeen = new Map<string, number>();

/** Accepts any normal YouTube link (watch, youtu.be, shorts, embed, live) or a bare 11-character id. */
export function youtubeIdFrom(input: string | null | undefined): string | null {
  const v = (input ?? "").trim();
  if (!v) return null;
  if (/^[\w-]{11}$/.test(v)) return v;
  try {
    const u = new URL(v.startsWith("http") ? v : `https://${v}`);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be") return u.pathname.slice(1, 12) || null;
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      const id = u.searchParams.get("v") ?? u.pathname.match(/\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

function slugify(title: string): string {
  return title.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").slice(0, 70).replace(/-$/, "") || "episode";
}

async function uniqueSlug(title: string, exceptId?: number): Promise<string> {
  const base = slugify(title);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [hit] = await db.select({ id: podcastEpisodesTable.id }).from(podcastEpisodesTable).where(eq(podcastEpisodesTable.slug, slug));
    if (!hit || hit.id === exceptId) return slug;
  }
}

async function counts(ids: number[]) {
  if (!ids.length) return { likes: new Map<number, number>(), comments: new Map<number, number>() };
  const [l, c] = await Promise.all([
    db.select({ id: podcastLikesTable.episodeId, n: count() }).from(podcastLikesTable).where(inArray(podcastLikesTable.episodeId, ids)).groupBy(podcastLikesTable.episodeId),
    db.select({ id: podcastCommentsTable.episodeId, n: count() }).from(podcastCommentsTable)
      .where(and(inArray(podcastCommentsTable.episodeId, ids), eq(podcastCommentsTable.hidden, false))).groupBy(podcastCommentsTable.episodeId),
  ]);
  return { likes: new Map(l.map((r) => [r.id, Number(r.n)])), comments: new Map(c.map((r) => [r.id, Number(r.n)])) };
}

async function likedBy(visitor: string, ids: number[]): Promise<Set<number>> {
  if (!ids.length) return new Set();
  const rows = await db.select({ id: podcastLikesTable.episodeId }).from(podcastLikesTable)
    .where(and(eq(podcastLikesTable.visitorId, visitor), inArray(podcastLikesTable.episodeId, ids)));
  return new Set(rows.map((r) => r.id));
}

function serialize(e: PodcastEpisode, c: Awaited<ReturnType<typeof counts>>, liked: Set<number>) {
  const v = (p: string | null) => (p ? encodeURIComponent(p.slice(-8)) : "");
  return {
    id: e.id,
    slug: e.slug,
    title: e.title,
    description: e.description,
    question: e.question,
    youtubeId: e.youtubeId,
    mediaUrl: e.mediaPath ? `podcasts/${e.id}/media?v=${v(e.mediaPath)}` : null,
    mediaType: e.mediaType,
    coverUrl: e.coverPath ? `podcasts/${e.id}/cover?v=${v(e.coverPath)}` : e.youtubeId ? `https://i.ytimg.com/vi/${e.youtubeId}/hqdefault.jpg` : null,
    videoStatus: e.videoStatus,
    videoError: e.videoError,
    guests: e.guests,
    category: e.category,
    durationMinutes: e.durationMinutes,
    published: e.published,
    publishedAt: e.publishedAt?.toISOString() ?? null,
    views: e.views,
    likes: c.likes.get(e.id) ?? 0,
    comments: c.comments.get(e.id) ?? 0,
    liked: liked.has(e.id),
    createdAt: e.createdAt.toISOString(),
  };
}

const serializeComment = (c: PodcastComment) => ({
  id: c.id, episodeId: c.episodeId, name: c.name, body: c.body, reply: c.reply, pinned: c.pinned, hidden: c.hidden, createdAt: c.createdAt.toISOString(),
});

async function listEpisodes(req: Request, res: Response, onlyPublished: boolean, limit?: number, exceptId?: number) {
  const visitor = visitorId(req, res);
  let rows = await db.select().from(podcastEpisodesTable)
    .where(onlyPublished ? eq(podcastEpisodesTable.published, true) : undefined)
    .orderBy(desc(podcastEpisodesTable.publishedAt), desc(podcastEpisodesTable.id));
  if (exceptId) rows = rows.filter((r) => r.id !== exceptId);
  if (limit) rows = rows.slice(0, limit);
  const ids = rows.map((r) => r.id);
  const [c, liked] = await Promise.all([counts(ids), likedBy(visitor, ids)]);
  return rows.map((r) => serialize(r, c, liked));
}

async function publishedEpisode(id: number): Promise<PodcastEpisode | null> {
  if (!Number.isFinite(id)) return null;
  const [e] = await db.select().from(podcastEpisodesTable).where(and(eq(podcastEpisodesTable.id, id), eq(podcastEpisodesTable.published, true)));
  return e ?? null;
}

/* ------------------------------------------------------------------ public */

podcastsPublicRouter.get("/podcasts", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await listEpisodes(req, res, true));
});

/** Streams an uploaded episode file, with byte ranges so the player can seek. */
async function streamObject(req: Request, res: Response, path: string): Promise<void> {
  try {
    const file = await storage.getObjectEntityFile(path);
    const [meta] = await file.getMetadata();
    const size = Number(meta.size ?? 0);
    const type = String(meta.contentType ?? "application/octet-stream");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "public, max-age=3600");
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
    if (m && size) {
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Number(m[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(size - 1, end);
      if (start > end) {
        res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
        return;
      }
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
      res.setHeader("Content-Length", String(end - start + 1));
      (file.createReadStream({ start, end }) as Readable).on("error", () => res.destroy()).pipe(res);
      return;
    }
    if (size) res.setHeader("Content-Length", String(size));
    (file.createReadStream() as Readable).on("error", () => res.destroy()).pipe(res);
  } catch (e) {
    if (e instanceof ObjectNotFoundError) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    throw e;
  }
}

podcastsPublicRouter.get("/podcasts/:episodeId/media", async (req, res): Promise<void> => {
  const e = await publishedEpisode(intParam(req, "episodeId"));
  if (!e?.mediaPath) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  await streamObject(req, res, e.mediaPath);
});

podcastsPublicRouter.get("/podcasts/:episodeId/cover", async (req, res): Promise<void> => {
  const e = await publishedEpisode(intParam(req, "episodeId"));
  if (!e?.coverPath) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  await streamObject(req, res, e.coverPath);
});

podcastsPublicRouter.get("/podcasts/:slug", async (req, res): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const [e] = await db.select().from(podcastEpisodesTable)
    .where(and(eq(podcastEpisodesTable.slug, String(req.params.slug)), eq(podcastEpisodesTable.published, true)));
  if (!e) {
    res.status(404).json({ error: "Episode not found" });
    return;
  }
  const visitor = visitorId(req, res);
  // A view counts once per visitor every 6 hours.
  const key = `${visitor}:${e.id}`;
  const now = Date.now();
  if ((viewSeen.get(key) ?? 0) < now - 6 * 3600_000) {
    viewSeen.set(key, now);
    if (viewSeen.size > 100_000) viewSeen.clear();
    const [u] = await db.update(podcastEpisodesTable).set({ views: e.views + 1 }).where(eq(podcastEpisodesTable.id, e.id)).returning({ views: podcastEpisodesTable.views });
    e.views = u?.views ?? e.views;
  }
  const [c, liked, comments, more] = await Promise.all([
    counts([e.id]),
    likedBy(visitor, [e.id]),
    db.select().from(podcastCommentsTable).where(and(eq(podcastCommentsTable.episodeId, e.id), eq(podcastCommentsTable.hidden, false)))
      .orderBy(desc(podcastCommentsTable.pinned), desc(podcastCommentsTable.createdAt)).limit(300),
    listEpisodes(req, res, true, 4, e.id),
  ]);
  res.json({ ...serialize(e, c, liked), commentList: comments.map(serializeComment), more });
});

podcastsPublicRouter.post("/podcasts/:episodeId/like", async (req, res): Promise<void> => {
  const e = await publishedEpisode(intParam(req, "episodeId"));
  if (!e) {
    res.status(404).json({ error: "Episode not found" });
    return;
  }
  if (!likeLimiter(ipHash(req))) {
    res.status(429).json({ error: "Too many likes from this connection. Please wait a few minutes." });
    return;
  }
  const visitor = visitorId(req, res);
  const removed = await db.delete(podcastLikesTable)
    .where(and(eq(podcastLikesTable.episodeId, e.id), eq(podcastLikesTable.visitorId, visitor))).returning({ id: podcastLikesTable.id });
  if (!removed.length) await db.insert(podcastLikesTable).values({ episodeId: e.id, visitorId: visitor }).onConflictDoNothing();
  const c = await counts([e.id]);
  res.json({ liked: !removed.length, likes: c.likes.get(e.id) ?? 0 });
});

podcastsPublicRouter.post("/podcasts/:episodeId/comments", async (req, res): Promise<void> => {
  const e = await publishedEpisode(intParam(req, "episodeId"));
  if (!e) {
    res.status(404).json({ error: "Episode not found" });
    return;
  }
  const parsed = AddPodcastCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter your name and a comment (up to 1,500 characters)" });
    return;
  }
  const name = parsed.data.name.replace(/\s+/g, " ").trim();
  const body = parsed.data.body.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  // Spam trap: real people never fill the hidden "website" field.
  if (parsed.data.website) {
    res.status(400).json({ error: "Comment rejected" });
    return;
  }
  if (!name || !body) {
    res.status(400).json({ error: "Please enter your name and a comment" });
    return;
  }
  if ((body.match(/https?:\/\/|www\./gi) ?? []).length > 2) {
    res.status(400).json({ error: "Comments may contain at most two links" });
    return;
  }
  const ip = ipHash(req);
  if (!commentLimiter(ip)) {
    res.status(429).json({ error: "You have posted several comments just now. Please wait a few minutes." });
    return;
  }
  const visitor = visitorId(req, res);
  const [c] = await db.insert(podcastCommentsTable).values({ episodeId: e.id, name, body, visitorId: visitor, ipHash: ip }).returning();
  res.status(201).json(serializeComment(c!));
});

/* ------------------------------------------------------------------ super admin */

function requireSuper(req: Request, res: Response): boolean {
  if (isSuperAdmin(currentUser(req))) return true;
  res.status(403).json({ error: "Only a super admin can manage podcasts" });
  return false;
}

async function checkObject(path: string | null | undefined, kind: "media" | "cover"): Promise<string | null | { error: string }> {
  if (!path) return null;
  const p = storage.normalizeObjectEntityPath(path);
  try {
    const file = await storage.getObjectEntityFile(p);
    const [meta] = await file.getMetadata();
    const type = String(meta.contentType ?? "");
    if (kind === "media" && !/^(audio|video)\//.test(type)) return { error: "The episode file must be audio (MP3, M4A…) or video (MP4, WEBM)" };
    if (kind === "cover" && !/^image\//.test(type)) return { error: "The cover must be an image" };
    return p;
  } catch (e) {
    if (e instanceof ObjectNotFoundError) return { error: "The uploaded file was not found; please upload it again" };
    throw e;
  }
}

async function buildPatch(body: unknown, existing: PodcastEpisode | null): Promise<{ patch: Partial<PodcastEpisode> } | { error: string }> {
  const parsed = (existing ? UpdatePodcastBody : CreatePodcastBody).safeParse(body);
  if (!parsed.success) return { error: "Check the episode details: a title is needed and texts must not be too long" };
  const d = parsed.data;
  const patch: Partial<PodcastEpisode> = {};
  const txt = (v: string | null | undefined) => (v == null ? null : v.trim() || null);
  if (d.title !== undefined) patch.title = d.title.trim();
  for (const k of ["description", "question", "guests", "category"] as const) if (d[k] !== undefined) patch[k] = txt(d[k]);
  if (d.durationMinutes !== undefined) patch.durationMinutes = d.durationMinutes;
  if (d.youtubeUrl !== undefined) {
    const id = youtubeIdFrom(d.youtubeUrl);
    if (d.youtubeUrl && !id) return { error: "That does not look like a YouTube link" };
    patch.youtubeId = id;
  }
  if (d.mediaObjectPath !== undefined) {
    const r = await checkObject(d.mediaObjectPath, "media");
    if (r && typeof r === "object") return r;
    patch.mediaPath = r;
    patch.audioPath = null; // a new episode file replaces any earlier merged video and its audio
    if (r) {
      const [meta] = await (await storage.getObjectEntityFile(r)).getMetadata();
      patch.mediaType = String(meta.contentType ?? "").startsWith("video/") ? "video" : "audio";
    } else patch.mediaType = null;
  }
  if (d.coverObjectPath !== undefined) {
    const r = await checkObject(d.coverObjectPath, "cover");
    if (r && typeof r === "object") return r;
    patch.coverPath = r;
  }
  if (d.published !== undefined) {
    patch.published = d.published;
    if (d.published && !existing?.publishedAt) patch.publishedAt = new Date();
  }
  const youtube = patch.youtubeId !== undefined ? patch.youtubeId : existing?.youtubeId;
  const media = patch.mediaPath !== undefined ? patch.mediaPath : existing?.mediaPath;
  const willPublish = patch.published ?? existing?.published ?? false;
  if (willPublish && !youtube && !media) return { error: "Add a YouTube link or upload the audio/video file before publishing" };
  if (!existing && !patch.title) return { error: "A title is needed" };
  // Cover picture + audio → a video is made in the background (see lib/podcastVideo).
  const mediaType = patch.mediaType !== undefined ? patch.mediaType : existing?.mediaType;
  const audioPath = patch.audioPath !== undefined ? patch.audioPath : existing?.audioPath;
  const cover = patch.coverPath !== undefined ? patch.coverPath : existing?.coverPath;
  const coverChanged = patch.coverPath !== undefined && patch.coverPath !== existing?.coverPath;
  if (audioPath && !cover) {
    // Cover removed from a merged episode: go back to the plain audio.
    Object.assign(patch, { mediaPath: audioPath, mediaType: "audio", audioPath: null, videoStatus: null, videoError: null });
  } else if (cover && ((mediaType === "audio" && (patch.mediaPath !== undefined || coverChanged || existing?.videoStatus !== "making")) || (audioPath && coverChanged))) {
    Object.assign(patch, { videoStatus: "making", videoError: null });
  } else if (!(mediaType === "audio" || audioPath)) {
    Object.assign(patch, { videoStatus: null, videoError: null });
  }
  return { patch };
}

/** Deletes stored files the episode no longer uses. */
function dropUnused(before: PodcastEpisode, after: PodcastEpisode) {
  const keep = new Set([after.mediaPath, after.coverPath, after.audioPath].filter(Boolean));
  for (const p of [before.mediaPath, before.coverPath, before.audioPath]) if (p && !keep.has(p)) storage.deleteObjectEntity(p).catch(() => {});
}

podcastsAdminRouter.get("/admin/podcasts", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  res.json(await listEpisodes(req, res, false));
});

podcastsAdminRouter.post("/admin/podcasts", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const r = await buildPatch(req.body, null);
  if ("error" in r) {
    res.status(400).json({ error: r.error });
    return;
  }
  const [e] = await db.insert(podcastEpisodesTable)
    .values({ ...r.patch, title: r.patch.title!, slug: await uniqueSlug(r.patch.title!), createdBy: currentUser(req).id })
    .returning();
  if (e!.videoStatus === "making") makePodcastVideo(e!.id);
  await audit(req, { action: "podcast.created", entityType: "podcast", entityId: e!.id, summary: `Created episode "${e!.title}"${e!.published ? " (published)" : " (draft)"}` });
  res.status(201).json(serialize(e!, await counts([e!.id]), new Set()));
});

podcastsAdminRouter.patch("/admin/podcasts/:episodeId", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const [e] = await db.select().from(podcastEpisodesTable).where(eq(podcastEpisodesTable.id, intParam(req, "episodeId")));
  if (!e) {
    res.status(404).json({ error: "Episode not found" });
    return;
  }
  const r = await buildPatch(req.body, e);
  if ("error" in r) {
    res.status(400).json({ error: r.error });
    return;
  }
  // The link keeps working once published; drafts take a new address when their title changes.
  if (r.patch.title && r.patch.title !== e.title && !e.publishedAt) r.patch.slug = await uniqueSlug(r.patch.title, e.id);
  const [u] = await db.update(podcastEpisodesTable).set({ ...r.patch, updatedAt: new Date() }).where(eq(podcastEpisodesTable.id, e.id)).returning();
  dropUnused(e, u!);
  if (r.patch.videoStatus === "making") makePodcastVideo(e.id);
  await audit(req, { action: "podcast.updated", entityType: "podcast", entityId: e.id, summary: `Updated episode "${u!.title}" (${Object.keys(r.patch).join(", ")})` });
  res.json(serialize(u!, await counts([e.id]), new Set()));
});

/** Download of the episode file (e.g. the merged video, to post on YouTube or WhatsApp). Drafts too. */
podcastsAdminRouter.get("/admin/podcasts/:episodeId/download", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const [e] = await db.select().from(podcastEpisodesTable).where(eq(podcastEpisodesTable.id, intParam(req, "episodeId")));
  if (!e?.mediaPath) {
    res.status(404).json({ error: "No file for this episode" });
    return;
  }
  const ext = e.mediaType === "video" ? "mp4" : "audio";
  res.setHeader("Content-Disposition", `attachment; filename="${e.slug}.${ext}"`);
  await streamObject(req, res, e.mediaPath);
});

podcastsAdminRouter.delete("/admin/podcasts/:episodeId", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const [e] = await db.delete(podcastEpisodesTable).where(eq(podcastEpisodesTable.id, intParam(req, "episodeId"))).returning();
  if (!e) {
    res.status(404).json({ error: "Episode not found" });
    return;
  }
  for (const p of [e.mediaPath, e.coverPath, e.audioPath]) if (p) storage.deleteObjectEntity(p).catch(() => {});
  await audit(req, { action: "podcast.deleted", entityType: "podcast", entityId: e.id, summary: `Deleted episode "${e.title}"` });
  res.status(204).end();
});

podcastsAdminRouter.get("/admin/podcasts/:episodeId/comments", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const rows = await db.select().from(podcastCommentsTable).where(eq(podcastCommentsTable.episodeId, intParam(req, "episodeId")))
    .orderBy(desc(podcastCommentsTable.createdAt));
  res.json(rows.map(serializeComment));
});

podcastsAdminRouter.patch("/admin/podcast-comments/:commentId", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const parsed = ModeratePodcastCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid change" });
    return;
  }
  const patch = { ...parsed.data, ...(parsed.data.reply !== undefined ? { reply: parsed.data.reply?.trim() || null } : {}) };
  const [c] = await db.update(podcastCommentsTable).set(patch).where(eq(podcastCommentsTable.id, intParam(req, "commentId"))).returning();
  if (!c) {
    res.status(404).json({ error: "Comment not found" });
    return;
  }
  await audit(req, { action: "podcast.comment_moderated", entityType: "podcast_comment", entityId: c.id, summary: `Comment by ${c.name}: ${Object.keys(patch).join(", ")}` });
  res.json(serializeComment(c));
});

podcastsAdminRouter.delete("/admin/podcast-comments/:commentId", async (req, res): Promise<void> => {
  if (!requireSuper(req, res)) return;
  const [c] = await db.delete(podcastCommentsTable).where(eq(podcastCommentsTable.id, intParam(req, "commentId"))).returning();
  if (!c) {
    res.status(404).json({ error: "Comment not found" });
    return;
  }
  await audit(req, { action: "podcast.comment_deleted", entityType: "podcast_comment", entityId: c.id, summary: `Deleted a comment by ${c.name}` });
  res.status(204).end();
});

/* ------------------------------------------------------------------ sharing & search engines */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const origin = (req: Request) => `${String(req.headers["x-forwarded-proto"] ?? req.protocol).split(",")[0]}://${req.get("host")}`;

/**
 * WhatsApp, LinkedIn and X do not run the app's JavaScript, so shared links point here: a tiny page
 * carrying the episode's title, description and picture, which then sends people on to the episode.
 */
podcastsPublicRouter.get("/share/podcast/:slug", async (req, res): Promise<void> => {
  const [e] = await db.select().from(podcastEpisodesTable)
    .where(and(eq(podcastEpisodesTable.slug, String(req.params.slug)), eq(podcastEpisodesTable.published, true)));
  const base = origin(req);
  if (!e) {
    res.redirect(302, `${base}/podcasts`);
    return;
  }
  const url = `${base}/podcasts/${e.slug}`;
  const image = e.coverPath ? `${base}/api/podcasts/${e.id}/cover` : e.youtubeId ? `https://i.ytimg.com/vi/${e.youtubeId}/hqdefault.jpg` : `${base}/hero-ledger.jpg`;
  const desc = (e.question ? `${e.question} — ` : "") + (e.description ?? "A JanataKanoon.ai podcast episode on Indian law.");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src * data:; script-src 'unsafe-inline'");
  res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(e.title)} · JanataKanoon.ai Podcast</title>
<meta name="description" content="${esc(desc.slice(0, 200))}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="video.episode"><meta property="og:site_name" content="JanataKanoon.ai">
<meta property="og:title" content="${esc(e.title)}"><meta property="og:description" content="${esc(desc.slice(0, 200))}">
<meta property="og:image" content="${esc(image)}"><meta property="og:url" content="${esc(url)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(e.title)}">
<meta name="twitter:description" content="${esc(desc.slice(0, 200))}"><meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0;url=${esc(url)}">
</head><body><p><a href="${esc(url)}">${esc(e.title)}</a></p><script>location.replace(${JSON.stringify(url)})</script></body></html>`);
});

/** Lists the public pages and every published episode for Google. */
podcastsPublicRouter.get("/sitemap.xml", async (req, res): Promise<void> => {
  const base = origin(req);
  const rows = await db.select({ slug: podcastEpisodesTable.slug, updatedAt: podcastEpisodesTable.updatedAt }).from(podcastEpisodesTable)
    .where(eq(podcastEpisodesTable.published, true)).orderBy(desc(podcastEpisodesTable.publishedAt));
  const urls = [
    { loc: `${base}/`, lastmod: new Date().toISOString() as string | null },
    { loc: `${base}/podcasts`, lastmod: rows[0]?.updatedAt.toISOString() ?? null },
    { loc: `${base}/security`, lastmod: null },
    { loc: `${base}/terms`, lastmod: null },
    ...rows.map((r) => ({ loc: `${base}/podcasts/${r.slug}`, lastmod: r.updatedAt.toISOString() })),
    ...(await newsSitemapEntries(base).catch(() => [])),
  ];
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`);
});

import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import { logger } from "./logger";
import {
  db,
  kanoonDocumentsTable,
  kanoonSearchesTable,
  kanoonFragmentsTable,
  kanoonApiCallsTable,
  aiAnswerCacheTable,
  type KanoonCiteRef,
  type KanoonStoredResult,
} from "@workspace/db";

const BASE = "https://api.indiankanoon.org";

/** Published Indian Kanoon rates, in paise (₹0.50 = 50). */
export const KANOON_COST_PAISE = {
  search: 50,
  document: 20,
  documentMeta: 2,
  fragment: 5,
  original: 50,
} as const;

/** Search results are reused for a day; documents are kept forever. */
export const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
export const ANSWER_TTL_MS = 24 * 60 * 60 * 1000;

export type KanoonResult = KanoonStoredResult;
export type KanoonDocument = { tid: string; title: string; court: string | null; date: string | null; url: string; text: string };
export type KanoonCitations = { citeList: KanoonCiteRef[]; citedbyList: KanoonCiteRef[] };

/**
 * Structured search filters, exactly as the Indian Kanoon API names them.
 * `doctypes` narrows to courts/tribunals/statutes, `cite` looks up a citation,
 * `author`/`bench` find a judge's judgments, `title` matches title words only.
 */
export type KanoonFilters = {
  doctypes?: string;
  fromDate?: string;
  toDate?: string;
  title?: string;
  cite?: string;
  author?: string;
  bench?: string;
  /** "mostrecent" lists the latest judgments first; omitted means relevance order. */
  sortBy?: "mostrecent";
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads the structured filters off a query string, ignoring empty/invalid values. */
export function kanoonFiltersFrom(q: Record<string, unknown>): KanoonFilters {
  const s = (k: string) => String(q[k] ?? "").trim() || undefined;
  const date = (k: string) => {
    const v = s(k);
    return v && ISO_DATE.test(v) ? v : undefined;
  };
  const sort = s("sort");
  return {
    doctypes: s("doctypes"), fromDate: date("from"), toDate: date("to"), title: s("title"), cite: s("cite"), author: s("author"), bench: s("bench"),
    ...(sort === "mostrecent" ? { sortBy: "mostrecent" as const } : {}),
  };
}

/** The secret is stored as `indiankanoon`; the conventional name is accepted too. */
function apiKey(): string | null {
  const k = process.env.INDIAN_KANOON_API_KEY?.trim() || process.env.indiankanoon?.trim();
  return k || null;
}

export function kanoonConfigured(): boolean {
  return !!apiKey();
}

/** Indian Kanoon takes POST with form fields; a bare GET is rejected with 405. */
async function call(path: string, form: Record<string, string> = {}, opts: { raw?: boolean } = {}): Promise<Record<string, unknown>> {
  const key = apiKey();
  if (!key) throw new Error("Indian Kanoon API is not configured");
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${BASE}${path}`, {
        method: "POST",
        headers: {
          Authorization: `Token ${key}`,
          Accept: opts.raw ? "text/html" : "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(form).toString(),
        signal: AbortSignal.timeout(18_000),
      });
      if (!res.ok) {
        const retryable = res.status === 429 || res.status >= 500;
        logger.warn({ path, status: res.status, attempt }, "Indian Kanoon API non-OK response");
        if (retryable && attempt < 2) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        throw new Error(`Indian Kanoon API returned ${res.status}`);
      }
      const type = res.headers.get("content-type") ?? "";
      if (opts.raw || !type.includes("json")) return { raw: await res.text() };
      return (await res.json()) as Record<string, unknown>;
    } catch (err) {
      lastErr = err;
      logger.warn({ path, attempt, err: err instanceof Error ? err.message : String(err) }, "Indian Kanoon API request failed");
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 400));
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Indian Kanoon API request failed");
}

/** `found` comes back as "1 - 10 of 3066"; take the total. */
function foundCount(v: unknown, fallback: number): number {
  if (typeof v === "number") return v;
  const m = String(v ?? "").match(/(\d[\d,]*)\s*$/);
  return m ? Number(m[1]!.replace(/,/g, "")) : fallback;
}

/** Records one call so the cost meter reflects both money spent and money saved. */
async function recordCall(o: { userId?: number; endpoint: string; query?: string; cached: boolean; costPaise: number; savedPaise: number }) {
  try {
    await db.insert(kanoonApiCallsTable).values({
      userId: o.userId ?? null,
      endpoint: o.endpoint,
      query: o.query?.slice(0, 300) ?? null,
      cached: o.cached,
      costPaise: o.costPaise,
      savedPaise: o.savedPaise,
    });
  } catch {
    // Metering must never break a search.
  }
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function kanoonHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function isoDate(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** The API wants DD-MM-YYYY with no leading zeros. */
export function toKanoonDate(iso: string | null | undefined): string | undefined {
  const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return undefined;
  return `${Number(m[3])}-${Number(m[2])}-${m[1]}`;
}

/** Normalises a citeList / citedbyList entry into a link we can render. */
function citeRef(d: Record<string, unknown>): KanoonCiteRef | null {
  const tid = String(d.tid ?? "").trim();
  if (!tid) return null;
  const title = kanoonHtmlToText(String(d.title ?? "")).replace(/\s+/g, " ").trim();
  return { tid, title: title || `Judgment ${tid}`, court: d.docsource ? String(d.docsource) : null, url: `https://indiankanoon.org/doc/${tid}/` };
}

function citeList(v: unknown): KanoonCiteRef[] {
  return Array.isArray(v) ? (v as Record<string, unknown>[]).map(citeRef).filter((x): x is KanoonCiteRef => !!x) : [];
}

/**
 * Searches Indian Kanoon (Supreme Court, High Courts and tribunals).
 * A repeated query with the same filters within 24 hours is served from the
 * database at no cost, so the filter set is part of the cache key.
 */
export async function searchKanoon(query: string, opts: { page?: number; userId?: number; filters?: KanoonFilters; maxCites?: number } = {}): Promise<{
  results: KanoonResult[];
  found: number;
  cached: boolean;
  costPaise: number;
}> {
  const page = Math.max(0, Math.floor(opts.page ?? 0));
  const f = opts.filters ?? {};
  const maxCites = opts.maxCites ? Math.min(50, Math.max(1, Math.floor(opts.maxCites))) : 0;
  const queryKey = `search:${norm(query)}:${page}:${f.doctypes ?? ""}:${f.fromDate ?? ""}:${f.toDate ?? ""}:${norm(f.title ?? "")}:${norm(f.cite ?? "")}:${norm(f.author ?? "")}:${norm(f.bench ?? "")}:${f.sortBy ?? ""}:${maxCites}`;

  const [hit] = await db
    .select()
    .from(kanoonSearchesTable)
    .where(and(eq(kanoonSearchesTable.queryKey, queryKey), gte(kanoonSearchesTable.fetchedAt, new Date(Date.now() - SEARCH_TTL_MS))));
  if (hit) {
    await recordCall({ userId: opts.userId, endpoint: "search", query, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.search });
    return { results: hit.results, found: hit.found, cached: true, costPaise: 0 };
  }

  // Indian Kanoon takes every filter inline in the query text as `key:value`.
  // Sending them as separate form fields is silently ignored by the API.
  const parts = [query];
  const doctypes = f.doctypes
    ? f.doctypes.split(",").map((s) => s.trim()).filter(Boolean).join(",")
    : undefined;
  if (doctypes) parts.push(`doctypes:${doctypes}`);
  const from = toKanoonDate(f.fromDate);
  const to = toKanoonDate(f.toDate);
  if (from) parts.push(`fromdate:${from}`);
  if (to) parts.push(`todate:${to}`);
  if (f.title) parts.push(`title:${f.title}`);
  if (f.cite) parts.push(`cite:${f.cite}`);
  if (f.author) parts.push(`author:${f.author}`);
  if (f.bench) parts.push(`bench:${f.bench}`);
  if (f.sortBy) parts.push(`sortby:${f.sortBy}`);

  const params = new URLSearchParams({ pagenum: String(page) });
  if (maxCites) params.set("maxcites", String(maxCites));
  const data = await call(`/search/?${params.toString()}`, { formInput: parts.join(" ") });
  const docs = Array.isArray(data.docs) ? (data.docs as Record<string, unknown>[]) : [];
  const results: KanoonResult[] = docs
    .map((d) => ({
      tid: String(d.tid ?? ""),
      title: kanoonHtmlToText(String(d.title ?? "")).replace(/\s+/g, " ").trim(),
      court: d.docsource ? String(d.docsource) : null,
      date: isoDate(d.publishdate),
      url: `https://indiankanoon.org/doc/${String(d.tid ?? "")}/`,
      summary: d.headline ? kanoonHtmlToText(String(d.headline)).replace(/\s+/g, " ").trim() || null : null,
      ...(maxCites ? { citeList: citeList(d.citeList) } : {}),
    }))
    .filter((r) => r.tid && r.title);
  const found = foundCount(data.found, results.length);

  await db
    .insert(kanoonSearchesTable)
    .values({ queryKey, query, page, results, found })
    .onConflictDoUpdate({ target: kanoonSearchesTable.queryKey, set: { results, found, fetchedAt: new Date() } });
  await recordCall({ userId: opts.userId, endpoint: "search", query, cached: false, costPaise: KANOON_COST_PAISE.search, savedPaise: 0 });

  return { results, found, cached: false, costPaise: KANOON_COST_PAISE.search };
}

/**
 * Downloads a judgment once and keeps it forever, together with the top 50
 * judgments it cites and the top 50 that cite it. Opening it again is free.
 */
export async function getKanoonDocument(tid: string, userId?: number, opts: { withCites?: boolean } = {}): Promise<{ doc: KanoonDocument; cached: boolean; costPaise: number; citations: KanoonCitations }> {
  const [hit] = await db.select().from(kanoonDocumentsTable).where(eq(kanoonDocumentsTable.tid, tid));
  if (hit && (!opts.withCites || hit.citesFetchedAt)) {
    await recordCall({ userId, endpoint: "document", query: tid, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.document });
    return {
      doc: { tid: hit.tid, title: hit.title, court: hit.court, date: hit.publishDate, url: hit.url, text: hit.textContent },
      cached: true,
      costPaise: 0,
      citations: { citeList: hit.citeList, citedbyList: hit.citedbyList },
    };
  }

  const data = await call(`/doc/${encodeURIComponent(tid)}/?maxcites=50&maxcitedby=50`);
  const text = kanoonHtmlToText(String(data.doc ?? ""));
  if (!text) throw new Error("Indian Kanoon returned an empty judgment");
  const cites = { citeList: citeList(data.cites ?? data.citeList), citedbyList: citeList(data.citedby ?? data.citedbyList) };
  const row = {
    tid,
    title: String(data.title ?? hit?.title ?? `Judgment ${tid}`),
    court: data.docsource ? String(data.docsource) : hit?.court ?? null,
    publishDate: isoDate(data.publishdate) ?? hit?.publishDate ?? null,
    url: `https://indiankanoon.org/doc/${tid}/`,
    textContent: text,
    ...cites,
    citesFetchedAt: new Date(),
    ...(hit?.originalHtml ? { originalHtml: hit.originalHtml } : {}),
  };
  await db.insert(kanoonDocumentsTable).values(row).onConflictDoUpdate({ target: kanoonDocumentsTable.tid, set: { ...row, fetchedAt: new Date() } });
  await recordCall({ userId, endpoint: "document", query: tid, cached: false, costPaise: KANOON_COST_PAISE.document, savedPaise: 0 });

  return {
    doc: { tid, title: row.title, court: row.court, date: row.publishDate, url: row.url, text },
    cached: false,
    costPaise: KANOON_COST_PAISE.document,
    citations: cites,
  };
}

/** The top cited / citing judgments. Free when the judgment is already stored. */
export async function getKanoonCitations(tid: string, userId?: number): Promise<{ citations: KanoonCitations; cached: boolean; costPaise: number }> {
  const r = await getKanoonDocument(tid, userId, { withCites: true });
  return { citations: r.citations, cached: r.cached, costPaise: r.costPaise };
}

/**
 * Only the paragraphs that match a query (docfragment), so an answer can quote
 * the holding without reading the whole judgment. Reused for 24 hours.
 */
export async function getKanoonFragments(tid: string, query: string, userId?: number): Promise<{ fragments: string[]; cached: boolean; costPaise: number }> {
  const q = query.trim();
  if (q.length < 2) throw new Error("Enter the words to find in this judgment");
  const queryKey = `fragment:${tid}:${norm(q)}`;

  const [hit] = await db
    .select()
    .from(kanoonFragmentsTable)
    .where(and(eq(kanoonFragmentsTable.queryKey, queryKey), gte(kanoonFragmentsTable.fetchedAt, new Date(Date.now() - SEARCH_TTL_MS))));
  if (hit) {
    await recordCall({ userId, endpoint: "fragment", query: q, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.fragment });
    return { fragments: hit.fragments, cached: true, costPaise: 0 };
  }

  const data = await call(`/docfragment/${encodeURIComponent(tid)}/`, { formInput: q });
  // The API returns the matching paragraphs as `headline` (an array of HTML fragments).
  const raw = data.headline ?? data.docfragment ?? data.fragments ?? data.doc ?? "";
  const list = Array.isArray(raw) ? raw.map((x) => kanoonHtmlToText(String(x))) : [kanoonHtmlToText(String(raw))];
  const fragments = list.map((s) => s.trim()).filter(Boolean);
  await db
    .insert(kanoonFragmentsTable)
    .values({ queryKey, tid, query: q, fragments })
    .onConflictDoUpdate({ target: kanoonFragmentsTable.queryKey, set: { fragments, fetchedAt: new Date() } });
  await recordCall({ userId, endpoint: "fragment", query: q, cached: false, costPaise: KANOON_COST_PAISE.fragment, savedPaise: 0 });

  return { fragments, cached: false, costPaise: KANOON_COST_PAISE.fragment };
}

/**
 * The original court copy (origdoc). Indian Kanoon returns it as a base64 PDF
 * (sometimes HTML), so it is stored once and served as a real document.
 */
export async function getKanoonOriginal(tid: string, userId?: number): Promise<{ type: string; base64: string; cached: boolean; costPaise: number }> {
  const [hit] = await db.select().from(kanoonDocumentsTable).where(eq(kanoonDocumentsTable.tid, tid));
  if (hit?.originalHtml) {
    await recordCall({ userId, endpoint: "original", query: tid, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.original });
    try {
      const parsed = JSON.parse(hit.originalHtml) as { type?: string; data?: string };
      if (parsed.data) return { type: parsed.type ?? "application/pdf", base64: parsed.data, cached: true, costPaise: 0 };
    } catch {
      // A plain base64 payload stored by an earlier version.
      return { type: "application/pdf", base64: hit.originalHtml, cached: true, costPaise: 0 };
    }
  }

  const data = await call(`/origdoc/${encodeURIComponent(tid)}/`);
  const isRaw = typeof data.raw === "string";
  const type = isRaw ? "text/html" : String(data["Content-Type"] ?? "application/pdf");
  const payload = (isRaw ? String(data.raw) : String(data.doc ?? "")).slice(0, 4_000_000);
  if (!payload.trim()) throw new Error("Indian Kanoon returned an empty court copy");
  const stored = JSON.stringify({ type, data: payload });
  await db
    .insert(kanoonDocumentsTable)
    .values({ tid, title: hit?.title ?? `Judgment ${tid}`, court: hit?.court ?? null, publishDate: hit?.publishDate ?? null, url: `https://indiankanoon.org/doc/${tid}/`, textContent: hit?.textContent ?? "", originalHtml: stored })
    .onConflictDoUpdate({ target: kanoonDocumentsTable.tid, set: { originalHtml: stored } });
  await recordCall({ userId, endpoint: "original", query: tid, cached: false, costPaise: KANOON_COST_PAISE.original, savedPaise: 0 });

  return { type, base64: payload, cached: false, costPaise: KANOON_COST_PAISE.original };
}

/** Today's (last 24 hours) call count, spend and cache savings. */
export async function kanoonUsage() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({
      calls: sql<number>`count(*)::int`,
      paidCalls: sql<number>`coalesce(sum(case when ${kanoonApiCallsTable.cached} then 0 else 1 end), 0)::int`,
      cachedCalls: sql<number>`coalesce(sum(case when ${kanoonApiCallsTable.cached} then 1 else 0 end), 0)::int`,
      costPaise: sql<number>`coalesce(sum(${kanoonApiCallsTable.costPaise}), 0)::int`,
      savedPaise: sql<number>`coalesce(sum(${kanoonApiCallsTable.savedPaise}), 0)::int`,
    })
    .from(kanoonApiCallsTable)
    .where(gte(kanoonApiCallsTable.createdAt, since));
  return {
    configured: kanoonConfigured(),
    hours: 24,
    calls: row?.calls ?? 0,
    paidCalls: row?.paidCalls ?? 0,
    cachedCalls: row?.cachedCalls ?? 0,
    costPaise: row?.costPaise ?? 0,
    savedPaise: row?.savedPaise ?? 0,
  };
}

/** Hard ceiling on paid judgment calls per assistant answer. */
export type KanoonBudget = { remaining: number; userId?: number };

export function newKanoonBudget(userId?: number, limit = 5): KanoonBudget {
  return { remaining: limit, userId };
}

/** Returns a cached AI answer for `key`, otherwise produces and stores one. */
export async function cachedAnswer<T>(key: string, kind: string, produce: () => Promise<T>): Promise<T> {
  const cacheKey = createHash("sha256").update(key).digest("hex");
  const [hit] = await db
    .select()
    .from(aiAnswerCacheTable)
    .where(and(eq(aiAnswerCacheTable.cacheKey, cacheKey), gte(aiAnswerCacheTable.createdAt, new Date(Date.now() - ANSWER_TTL_MS))));
  if (hit) return hit.payload as T;

  const value = await produce();
  await db
    .insert(aiAnswerCacheTable)
    .values({ cacheKey, kind, payload: value as object })
    .onConflictDoUpdate({ target: aiAnswerCacheTable.cacheKey, set: { payload: value as object, createdAt: new Date() } });
  return value;
}

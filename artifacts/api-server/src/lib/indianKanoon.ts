import { createHash } from "node:crypto";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  db,
  kanoonDocumentsTable,
  kanoonSearchesTable,
  kanoonApiCallsTable,
  aiAnswerCacheTable,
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

/** The secret is stored as `indiankanoon`; the conventional name is accepted too. */
function apiKey(): string | null {
  const k = process.env.INDIAN_KANOON_API_KEY?.trim() || process.env.indiankanoon?.trim();
  return k || null;
}

export function kanoonConfigured(): boolean {
  return !!apiKey();
}

/** Indian Kanoon takes POST with form fields; a bare GET is rejected with 405. */
async function call(path: string, form: Record<string, string> = {}): Promise<Record<string, unknown>> {
  const key = apiKey();
  if (!key) throw new Error("Indian Kanoon API is not configured");
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${key}`,
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Indian Kanoon API returned ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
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

function htmlToText(html: string): string {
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

/**
 * Searches Indian Kanoon (Supreme Court, High Courts and tribunals).
 * A repeated query within 24 hours is served from the database at no cost.
 */
export async function searchKanoon(query: string, opts: { page?: number; userId?: number } = {}): Promise<{
  results: KanoonResult[];
  found: number;
  cached: boolean;
  costPaise: number;
}> {
  const page = Math.max(0, Math.floor(opts.page ?? 0));
  const queryKey = `search:${norm(query)}:${page}`;

  const [hit] = await db
    .select()
    .from(kanoonSearchesTable)
    .where(and(eq(kanoonSearchesTable.queryKey, queryKey), gte(kanoonSearchesTable.fetchedAt, new Date(Date.now() - SEARCH_TTL_MS))));
  if (hit) {
    await recordCall({ userId: opts.userId, endpoint: "search", query, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.search });
    return { results: hit.results, found: hit.found, cached: true, costPaise: 0 };
  }

  const data = await call("/search/", { formInput: query, pagenum: String(page) });
  const docs = Array.isArray(data.docs) ? (data.docs as Record<string, unknown>[]) : [];
  const results: KanoonResult[] = docs
    .map((d) => ({
      tid: String(d.tid ?? ""),
      title: htmlToText(String(d.title ?? "")).replace(/\s+/g, " ").trim(),
      court: d.docsource ? String(d.docsource) : null,
      date: isoDate(d.publishdate),
      url: `https://indiankanoon.org/doc/${String(d.tid ?? "")}/`,
      summary: d.headline ? htmlToText(String(d.headline)).replace(/\s+/g, " ").trim() || null : null,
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
 * Downloads a judgment once and keeps it forever. Opening the same judgment again
 * is free, however many times it is viewed.
 */
export async function getKanoonDocument(tid: string, userId?: number): Promise<{ doc: KanoonDocument; cached: boolean; costPaise: number }> {
  const [hit] = await db.select().from(kanoonDocumentsTable).where(eq(kanoonDocumentsTable.tid, tid));
  if (hit) {
    await recordCall({ userId, endpoint: "document", query: tid, cached: true, costPaise: 0, savedPaise: KANOON_COST_PAISE.document });
    return {
      doc: { tid: hit.tid, title: hit.title, court: hit.court, date: hit.publishDate, url: hit.url, text: hit.textContent },
      cached: true,
      costPaise: 0,
    };
  }

  const data = await call(`/doc/${encodeURIComponent(tid)}/`);
  const text = htmlToText(String(data.doc ?? ""));
  if (!text) throw new Error("Indian Kanoon returned an empty judgment");
  const row = {
    tid,
    title: String(data.title ?? `Judgment ${tid}`),
    court: data.docsource ? String(data.docsource) : null,
    publishDate: isoDate(data.publishdate),
    url: `https://indiankanoon.org/doc/${tid}/`,
    textContent: text,
  };
  await db.insert(kanoonDocumentsTable).values(row).onConflictDoUpdate({ target: kanoonDocumentsTable.tid, set: { ...row, fetchedAt: new Date() } });
  await recordCall({ userId, endpoint: "document", query: tid, cached: false, costPaise: KANOON_COST_PAISE.document, savedPaise: 0 });

  return {
    doc: { tid, title: row.title, court: row.court, date: row.publishDate, url: row.url, text },
    cached: false,
    costPaise: KANOON_COST_PAISE.document,
  };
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

/** Hard ceiling on paid judgment searches per assistant answer. */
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

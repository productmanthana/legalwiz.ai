import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db, latestBriefsTable } from "@workspace/db";
import { aiConfigured, completeJson } from "./ai";
import { cachedAnswer, getKanoonDocument, kanoonConfigured, searchKanoon } from "./indianKanoon";

/**
 * The home-page feed: the latest judgment of the visitor's own High Court, the latest
 * Supreme Court judgment, and the briefs a super admin has written for that state.
 * Judgments always come from Indian Kanoon, and the exact query used is returned so
 * the page can show what was searched.
 */

export type StateCourt = { state: string; court: string; doctypes: string };

/** State / Union Territory to its Indian Kanoon court code. */
export const STATE_COURTS: StateCourt[] = [
  { state: "Andhra Pradesh", court: "Andhra Pradesh High Court", doctypes: "andhra" },
  { state: "Arunachal Pradesh", court: "Gauhati High Court", doctypes: "gauhati" },
  { state: "Assam", court: "Gauhati High Court", doctypes: "gauhati" },
  { state: "Bihar", court: "Patna High Court", doctypes: "patna" },
  { state: "Chhattisgarh", court: "Chhattisgarh High Court", doctypes: "chattisgarh" },
  { state: "Delhi", court: "Delhi High Court", doctypes: "delhi" },
  { state: "Goa", court: "Bombay High Court", doctypes: "bombay" },
  { state: "Gujarat", court: "Gujarat High Court", doctypes: "gujarat" },
  { state: "Haryana", court: "Punjab & Haryana High Court", doctypes: "punjab" },
  { state: "Himachal Pradesh", court: "Himachal Pradesh High Court", doctypes: "himachal_pradesh" },
  { state: "Jammu & Kashmir", court: "Jammu & Kashmir High Court", doctypes: "jammu" },
  { state: "Jharkhand", court: "Jharkhand High Court", doctypes: "jharkhand" },
  { state: "Karnataka", court: "Karnataka High Court", doctypes: "karnataka" },
  { state: "Kerala", court: "Kerala High Court", doctypes: "kerala" },
  { state: "Madhya Pradesh", court: "Madhya Pradesh High Court", doctypes: "madhyapradesh" },
  { state: "Maharashtra", court: "Bombay High Court", doctypes: "bombay" },
  { state: "Meghalaya", court: "Meghalaya High Court", doctypes: "meghalaya" },
  { state: "Odisha", court: "Orissa High Court", doctypes: "orissa" },
  { state: "Punjab", court: "Punjab & Haryana High Court", doctypes: "punjab" },
  { state: "Rajasthan", court: "Rajasthan High Court", doctypes: "rajasthan" },
  { state: "Sikkim", court: "Sikkim High Court", doctypes: "sikkim" },
  { state: "Tamil Nadu", court: "Madras High Court", doctypes: "chennai" },
  { state: "Uttar Pradesh", court: "Allahabad High Court", doctypes: "allahabad" },
  { state: "Uttarakhand", court: "Uttarakhand High Court", doctypes: "uttaranchal" },
  { state: "West Bengal", court: "Calcutta High Court", doctypes: "kolkata" },
];

export const STATE_NAMES = STATE_COURTS.map((s) => s.state);

export function courtForState(state?: string | null): StateCourt | null {
  const s = (state ?? "").trim().toLowerCase();
  if (!s) return null;
  return STATE_COURTS.find((c) => c.state.toLowerCase() === s) ?? null;
}

export type FeedJudgment = {
  court: string;
  title: string;
  date: string | null;
  url: string;
  summary: string | null;
  outcome: string | null;
  issue: string | null;
  holding: string | null;
  law: string | null;
  /** The exact Indian Kanoon query that produced this judgment. */
  query: string;
};

export type FeedBrief = {
  id: number;
  title: string;
  summary: string | null;
  url: string | null;
  court: string | null;
  state: string | null;
  publishedOn: string | null;
};

export type LatestFeed = {
  state: string | null;
  court: StateCourt | null;
  judgments: FeedJudgment[];
  news: FeedBrief[];
  queries: string[];
  fetchedAt: string;
  notice: string | null;
};

const CACHE_MS = 30 * 60 * 1000;
/** A feed built while a summary was still being written is kept only briefly, so the summary shows soon. */
const PENDING_CACHE_MS = 45 * 1000;
const SUMMARY_WAIT_MS = 2500;
const cache = new Map<string, { at: number; ttl: number; data: LatestFeed }>();

export type JudgmentBrief = {
  outcome: string | null;
  issue: string | null;
  holding: string | null;
  law: string | null;
};

/** Takes the opening (facts/issue) and closing (holding/operative order) of a judgment for summarisation. */
function excerptForSummary(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 9500) return clean;
  return `${clean.slice(0, 5000)}\n...\n${clean.slice(-4500)}`;
}

/** Produces a one-glance summary (outcome, issue, holding, key provision) cached per judgment. */
export async function summarizeJudgment(tid: string, title: string, court: string): Promise<JudgmentBrief | null> {
  if (!aiConfigured()) return null;
  try {
    return await cachedAnswer<JudgmentBrief>(`latest-feed-brief:v1:${tid}`, "feed_judgment_summary", async () => {
      const { doc } = await getKanoonDocument(tid);
      const out = await completeJson<{ outcome?: string; issue?: string; holding?: string; law?: string | null }>(
        `You write ultra-concise, plain-English legal summaries for a small homepage card so a reader understands a court judgment in one glance.
Return ONLY valid JSON with these exact keys:
- "outcome": 2 to 4 words stating the court's final order (e.g. "Appeal Dismissed", "Bail Granted", "Petition Allowed", "FIR Quashed", "Conviction Upheld", "Matter Remanded", "Order Passed").
- "issue": One crisp sentence (max 18 words) explaining what the dispute or petition is about.
- "holding": One or two crisp sentences (max 32 words) stating what the court decided and the main reason.
- "law": Short statute or section label if central (max 28 chars, e.g. "S. 482 CrPC", "Art. 226 · Service", "S. 138 NI Act"), or null.

Rules:
- Use ONLY facts explicitly present in the judgment text. Never invent facts, outcomes, or sections.
- Never copy court header boilerplate ("THIS APPEAL HAVING BEEN HEARD AND RESERVED FOR JUDGMENT...").
- Plain English, sentence case, no markdown, no bullet symbols.`,
        `Case: ${title}\nCourt: ${court}\n\nJudgment text:\n${excerptForSummary(doc.text)}`,
      );
      const trim = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
      return {
        outcome: trim(out.outcome, 40),
        issue: trim(out.issue, 180),
        holding: trim(out.holding, 280),
        law: trim(out.law, 40),
      };
    });
  } catch {
    return null;
  }
}

/** One latest judgment for a court code, newest first. */
async function latestFor(doctypes: string, court: string, fallbackCourt: string): Promise<{ j: FeedJudgment; pending: boolean } | null> {
  const query = `judgment doctypes:${doctypes} sortby:mostrecent`;
  const r = await searchKanoon("judgment", { filters: { doctypes, sortBy: "mostrecent" } });
  const first = r.results.find((x) => x.date) ?? r.results[0];
  if (!first) return null;
  const resolvedCourt = first.court || fallbackCourt || court;
  // The card must appear quickly: wait briefly for the summary, otherwise show the judgment now and
  // let the summary finish in the background (it is cached, so the next load has it).
  const summary = summarizeJudgment(first.tid, first.title, resolvedCourt);
  const brief = await Promise.race([summary, new Promise<undefined>((r) => setTimeout(() => r(undefined), SUMMARY_WAIT_MS))]);
  return { pending: brief === undefined, j: {
    court: resolvedCourt,
    title: first.title,
    date: first.date,
    url: first.url,
    summary: brief?.holding ?? first.summary,
    outcome: brief?.outcome ?? null,
    issue: brief?.issue ?? null,
    holding: brief?.holding ?? null,
    law: brief?.law ?? null,
    query,
  } };
}

export async function latestFeed(state?: string | null): Promise<LatestFeed> {
  const match = courtForState(state);
  // Keyed by state, not court code: Maharashtra and Goa share the Bombay High Court
  // but not the briefs written for them.
  const key = (match?.state ?? "all").toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return { ...hit.data, state: match?.state ?? null };
  const running = inflight.get(key);
  if (running) return running;
  const p = buildFeed(match, key, hit?.data ?? null).finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

const inflight = new Map<string, Promise<LatestFeed>>();

async function buildFeed(match: ReturnType<typeof courtForState>, key: string, stale: LatestFeed | null): Promise<LatestFeed> {
  let pending = false;

  const judgments: FeedJudgment[] = [];
  const queries: string[] = [];
  let notice: string | null = null;

  if (!kanoonConfigured()) {
    notice = "Indian Kanoon is not configured, so live judgments cannot be listed right now.";
  } else {
    try {
      // Each court is fetched on its own, so one slow or failed court does not blank the card.
      const [hc, sc] = await Promise.allSettled([
        match
          ? latestFor(match.doctypes, match.court, match.court)
          : latestFor("highcourts", "High Courts", "High Courts"),
        latestFor("supremecourt", "Supreme Court of India", "Supreme Court of India"),
      ]);
      for (const r of [hc, sc]) {
        if (r.status !== "fulfilled" || !r.value) continue;
        judgments.push(r.value.j);
        queries.push(r.value.j.query);
        if (r.value.pending) pending = true;
      }
      if (hc.status === "rejected" || sc.status === "rejected") {
        pending = true;
        // Keep the last good judgments for this state rather than showing nothing.
        if (!judgments.length && stale?.judgments.length) judgments.push(...stale.judgments);
        else if (!judgments.length) notice = "The latest judgments could not be fetched from Indian Kanoon right now.";
      }
    } catch {
      pending = true;
      if (stale?.judgments.length) judgments.push(...stale.judgments);
      else notice = "The latest judgments could not be fetched from Indian Kanoon right now.";
    }
  }

  // A public page must never fail because the briefs table is not there yet.
  let news: (typeof latestBriefsTable.$inferSelect)[] = [];
  try {
    news = await db
      .select()
      .from(latestBriefsTable)
      .where(and(eq(latestBriefsTable.active, true), match ? or(isNull(latestBriefsTable.state), eq(latestBriefsTable.state, match.state)) : isNull(latestBriefsTable.state)))
      .orderBy(desc(latestBriefsTable.publishedOn), desc(latestBriefsTable.id))
      .limit(5);
  } catch {
    news = [];
  }

  const data: LatestFeed = {
    state: match?.state ?? null,
    court: match,
    judgments,
    news: news.map((n) => ({ id: n.id, title: n.title, summary: n.summary, url: n.url, court: n.court, state: n.state, publishedOn: n.publishedOn })),
    queries,
    fetchedAt: new Date().toISOString(),
    notice,
  };
  cache.set(key, { at: Date.now(), ttl: pending ? PENDING_CACHE_MS : CACHE_MS, data });
  return data;
}

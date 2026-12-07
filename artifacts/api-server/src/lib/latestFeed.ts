import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db, latestBriefsTable } from "@workspace/db";
import { kanoonConfigured, searchKanoon } from "./indianKanoon";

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
const cache = new Map<string, { at: number; data: LatestFeed }>();

/** One latest judgment for a court code, newest first. */
async function latestFor(doctypes: string, court: string, fallbackCourt: string): Promise<FeedJudgment | null> {
  const query = `judgment doctypes:${doctypes} sortby:mostrecent`;
  const r = await searchKanoon("judgment", { filters: { doctypes, sortBy: "mostrecent" } });
  const first = r.results.find((x) => x.date) ?? r.results[0];
  if (!first) return null;
  return {
    court: first.court || fallbackCourt || court,
    title: first.title,
    date: first.date,
    url: first.url,
    summary: first.summary,
    query,
  };
}

export async function latestFeed(state?: string | null): Promise<LatestFeed> {
  const match = courtForState(state);
  // Keyed by state, not court code: Maharashtra and Goa share the Bombay High Court
  // but not the briefs written for them.
  const key = (match?.state ?? "all").toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return { ...hit.data, state: match?.state ?? null };

  const judgments: FeedJudgment[] = [];
  const queries: string[] = [];
  let notice: string | null = null;

  if (!kanoonConfigured()) {
    notice = "Indian Kanoon is not configured, so live judgments cannot be listed right now.";
  } else {
    try {
      if (match) {
        const hc = await latestFor(match.doctypes, match.court, match.court);
        if (hc) { judgments.push(hc); queries.push(hc.query); }
      } else {
        // No state chosen or detected: lead with the newest judgment from any High Court.
        const hc = await latestFor("highcourts", "High Courts", "High Courts");
        if (hc) { judgments.push(hc); queries.push(hc.query); }
      }
      const sc = await latestFor("supremecourt", "Supreme Court of India", "Supreme Court of India");
      if (sc) { judgments.push(sc); queries.push(sc.query); }
    } catch {
      notice = "The latest judgments could not be fetched from Indian Kanoon right now.";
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
  cache.set(key, { at: Date.now(), data });
  return data;
}

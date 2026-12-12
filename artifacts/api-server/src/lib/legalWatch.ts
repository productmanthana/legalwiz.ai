import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { db, caseLegalWatchesTable, caseLegalAlertsTable } from "@workspace/db";
import { kanoonConfigured, searchKanoon } from "./indianKanoon";
import { logger } from "./logger";

type WatchRow = typeof caseLegalWatchesTable.$inferSelect;
export type WatchAlert = typeof caseLegalAlertsTable.$inferSelect;

const DAY_MS = 24 * 60 * 60 * 1000;

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** `iso` shifted by `days`, as YYYY-MM-DD. */
export function isoAdd(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Date(d.getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** A case-watch searches only what is new since it last looked. */
function windowFor(watch: WatchRow): { from: string; to: string } {
  const to = todayIso();
  const from = watch.lastSeenDate ? isoAdd(watch.lastSeenDate, 1) : watch.lastHearingDate ?? isoAdd(to, -30);
  return { from, to };
}

export type WatchRun = { watchId: number; caseId: number; from: string; to: string; found: number; added: number; skipped?: boolean };

/**
 * Runs one watch: a single Indian Kanoon search limited to judgments published
 * since the last check, with new judgments stored as alerts. Costs one search.
 */
export async function runWatch(watch: WatchRow, userId?: number): Promise<WatchRun> {
  const { from, to } = windowFor(watch);
  if (from > to) {
    return { watchId: watch.id, caseId: watch.caseId, from, to, found: 0, added: 0, skipped: true };
  }
  const r = await searchKanoon(watch.query, { userId, filters: { doctypes: watch.doctypes ?? undefined, fromDate: from, toDate: to } });
  const rows = r.results.map((x) => ({
    watchId: watch.id,
    caseId: watch.caseId,
    tid: x.tid,
    title: x.title,
    court: x.court,
    publishDate: x.date,
    url: x.url,
    summary: x.summary,
  }));
  const inserted = rows.length
    ? await db.insert(caseLegalAlertsTable).values(rows).onConflictDoNothing().returning()
    : [];

  const newest = r.results.map((x) => x.date).filter((d): d is string => !!d).sort().pop();
  const lastSeenDate = newest && (!watch.lastSeenDate || newest > watch.lastSeenDate) ? newest : watch.lastSeenDate;
  await db
    .update(caseLegalWatchesTable)
    .set({ lastCheckedAt: new Date(), lastSeenDate })
    .where(eq(caseLegalWatchesTable.id, watch.id));

  return { watchId: watch.id, caseId: watch.caseId, from, to, found: r.found, added: inserted.length };
}

/** Every enabled watch that has not been checked in the last 23 hours. */
export async function runDueWatches(): Promise<WatchRun[]> {
  if (!kanoonConfigured()) return [];
  const due = await db
    .select()
    .from(caseLegalWatchesTable)
    .where(and(eq(caseLegalWatchesTable.enabled, true), or(isNull(caseLegalWatchesTable.lastCheckedAt), lt(caseLegalWatchesTable.lastCheckedAt, new Date(Date.now() - 23 * 60 * 60 * 1000)))))
    .limit(25);
  const out: WatchRun[] = [];
  for (const w of due) {
    try {
      out.push(await runWatch(w));
    } catch (e) {
      logger.warn({ err: e, watchId: w.id }, "Case legal watch failed");
    }
  }
  return out;
}

/** Alerts for a case, newest judgment first. */
export async function listAlerts(caseId: number, limit = 50): Promise<WatchAlert[]> {
  return db
    .select()
    .from(caseLegalAlertsTable)
    .where(eq(caseLegalAlertsTable.caseId, caseId))
    .orderBy(desc(caseLegalAlertsTable.publishDate), desc(caseLegalAlertsTable.createdAt))
    .limit(limit);
}

/**
 * The night-before hearing pack (research part): one search over the case's
 * legal issues, limited to judgments published since the last hearing date.
 */
export async function hearingPack(watch: WatchRow, userId?: number): Promise<{ from: string; to: string; results: Awaited<ReturnType<typeof searchKanoon>>["results"]; found: number; cached: boolean }> {
  const to = todayIso();
  const from = watch.lastHearingDate ?? isoAdd(to, -30);
  const r = await searchKanoon(watch.query, { userId, filters: { doctypes: watch.doctypes ?? undefined, fromDate: from, toDate: to } });
  return { from, to, results: r.results, found: r.found, cached: r.cached };
}

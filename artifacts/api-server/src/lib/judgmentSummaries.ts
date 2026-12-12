import { sameCase, tidFromUrl, type OnlineJudgment } from "./judgmentLinks";
import { summarizeJudgment, type JudgmentBrief } from "./latestFeed";
import { logger } from "./logger";

type LibraryJudgment = { title: string; sourceUrl: string | null; court?: string | null };

/** At most this many judgments are summarised per answer (each needs the judgment's text). */
const MAX_SUMMARIES = 8;
/** The answer is not held back longer than this for summaries; slower ones are left out. */
const SUMMARY_WAIT_MS = 45_000;

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/\|/g, "/").trim();

/** The note lines placed under one judgment bullet: outcome and provision, the issue, and what was held. */
export function briefLines(b: JudgmentBrief): string[] {
  const head = [b.outcome ? `**Outcome:** ${clean(b.outcome)}` : "", b.law ? `**Law:** ${clean(b.law)}` : ""].filter(Boolean).join(" · ");
  return [head, b.issue ? `**Issue:** ${clean(b.issue)}` : "", b.holding ? `**Held:** ${clean(b.holding)}` : ""].filter(Boolean).map((l) => `  > ${l}`);
}

/**
 * Puts a one-glance summary of each judgment (outcome, provision, issue, holding — the same summary
 * the dashboard feed shows) under its bullet in the answer's final precedents section. Only
 * judgments whose text can be read on Indian Kanoon are summarised; summaries are cached per judgment.
 */
export async function addJudgmentSummaries(answer: string, library: LibraryJudgment[], online: OnlineJudgment[]): Promise<string> {
  const lines = answer.split("\n");
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^#{1,6}\s/.test(lines[i]!)) { start = i; break; }
  if (start < 0) return answer;
  const targets: { line: number; tid: string; title: string; court: string }[] = [];
  for (let i = start + 1; i < lines.length && targets.length < MAX_SUMMARIES; i++) {
    const m = lines[i]!.match(/^\s*[-*]\s+\*\*([^*]+?)\*\*\s*(?:\(([^)]*)\))?/);
    if (!m || /^\s*>/.test(lines[i + 1] ?? "")) continue;
    const name = m[1]!.trim();
    const hit = online.find((j) => sameCase(j.title, name));
    const lib = hit ? null : library.find((j) => j.sourceUrl && tidFromUrl(j.sourceUrl) && sameCase(j.title, name));
    const tid = hit?.tid ?? tidFromUrl(lib?.sourceUrl ?? null);
    if (!tid || targets.some((t) => t.tid === tid)) continue;
    const court = (m[2] ?? lib?.court ?? "").split(",")[0]!.trim();
    targets.push({ line: i, tid, title: hit?.title ?? lib?.title ?? name, court });
  }
  if (!targets.length) return answer;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), SUMMARY_WAIT_MS));
  const briefs = await Promise.all(
    targets.map((t) =>
      Promise.race([summarizeJudgment(t.tid, t.title, t.court), timeout]).catch((err) => {
        logger.warn({ tid: t.tid, err: err instanceof Error ? err.message : String(err) }, "judgment summary failed");
        return null;
      }),
    ),
  );
  // Insert from the bottom up so earlier line numbers stay valid.
  for (let k = targets.length - 1; k >= 0; k--) {
    const b = briefs[k];
    if (!b || (!b.issue && !b.holding)) continue;
    lines.splice(targets[k]!.line + 1, 0, ...briefLines(b));
  }
  return lines.join("\n");
}

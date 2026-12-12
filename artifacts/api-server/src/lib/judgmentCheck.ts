import { sameCase } from "./judgmentLinks";
import { searchKanoon } from "./indianKanoon";
import { logger } from "./logger";

/** At most this many judgments named only from the web are looked up on Indian Kanoon per answer. */
const MAX_LOOKUPS = 10;

/** The decision date written in a bullet's "(Court, 4 December 2026)" or at the end of a Kanoon title ("... on 4 December, 2026"). */
function dateIn(text: string): { day: number | null; year: number | null } {
  const m = text.match(/(\d{1,2}\s+[A-Za-z]+,?\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})/);
  if (m) {
    const t = Date.parse(m[1]!.replace(",", ""));
    if (!Number.isNaN(t)) return { day: Math.round(t / 86_400_000), year: new Date(t).getUTCFullYear() };
  }
  const y = text.match(/\b(19|20)\d{2}\b/);
  return { day: null, year: y ? Number(y[0]) : null };
}

/**
 * Same case name is not enough — many cases share a name ("Satish Kumar v. State"). When the answer
 * gives a date, the Indian Kanoon judgment must carry the same date (within 3 days) or year.
 */
const parties = (s: string) =>
  s
    .replace(/\s+on\s+\d{1,2}\s+[A-Za-z]+,?\s+\d{4}\s*$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s(?:v|vs|versus)\s/)
    .map((p) => p.replace(/\b(the|and|ors|others|anr|another|smt|sri|shri|mr|mrs|dr)\b/g, " ").replace(/\s+/g, " ").trim());

/** First party the same; second party the same or sharing a word ("State of U.P." / "State of Uttar Pradesh"). */
function similarParties(a: string, b: string): boolean {
  const [a1 = "", a2 = ""] = parties(a);
  const [b1 = "", b2 = ""] = parties(b);
  if (!a1 || !b1 || !(a1.includes(b1) || b1.includes(a1))) return false;
  if (!a2 || !b2 || a2.includes(b2) || b2.includes(a2)) return true;
  const words = new Set(a2.split(" ").filter((w) => w.length >= 4));
  return b2.split(" ").some((w) => words.has(w));
}

function sameJudgment(kanoonTitle: string, kanoonDate: string | null, name: string, claimed: ReturnType<typeof dateIn>): boolean {
  const k = dateIn(kanoonDate ?? kanoonTitle);
  // Loose party matching only when an exact decision date confirms it.
  if (!sameCase(kanoonTitle, name) && !(claimed.day !== null && k.day !== null && similarParties(kanoonTitle, name))) return false;
  if (claimed.day !== null && k.day !== null) return Math.abs(claimed.day - k.day) <= 3;
  if (claimed.year !== null && k.year !== null) return claimed.year === k.year;
  return true;
}

/**
 * The court named in a bullet's "(Court, date)", as a check on the result's court. Not used as a search
 * filter: Supreme Court daily orders sit outside Indian Kanoon's "supremecourt" doctype.
 */
function courtIn(text: string): { matches: (court: string | null) => boolean } {
  if (/supreme\s+court/i.test(text)) return { matches: (c) => !c || /supreme/i.test(c) };
  const hc = text.match(/([A-Za-z]+(?:\s+[A-Za-z]+)?)\s+High\s+Court/i);
  if (hc) {
    const place = hc[1]!.split(/\s+/).pop()!.toLowerCase();
    return { matches: (c) => !c || c.toLowerCase().includes(place) };
  }
  return { matches: () => true };
}


/**
 * Checks every judgment listed in the answer's final section ("- **Case name** (Court, date) – ...")
 * against Indian Kanoon. A judgment the answer already found there is verified; any other is searched
 * by its name. A match is added to `found` (so it gets the PDF copy and summary) and linked;
 * the names of judgments that cannot be found are returned so they get no link or copy.
 */
export async function checkJudgmentsOnKanoon(answer: string, found: Map<string, string>, userId?: number): Promise<{ answer: string; unverified: Set<string> }> {
  const lines = answer.split("\n");
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^#{1,6}\s/.test(lines[i]!)) { start = i; break; }
  const unverified = new Set<string>();
  if (start < 0) return { answer, unverified };
  let listed = 0;
  let verified = 0;
  let lookups = 0;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i]!.match(/^\s*[-*]\s+\*\*([^*]+?)\*\*/);
    if (!m || !/\b(v|vs|versus)\b\.?/i.test(m[1]!)) continue;
    listed++;
    const name = m[1]!.trim();
    const after = lines[i]!.slice(m.index! + m[0].length);
    const paren = after.match(/^\s*\(([^)]*)\)/)?.[1] ?? "";
    const claimed = dateIn(paren);
    const court = courtIn(paren);
    let tid: string | null = null;
    // Every listed judgment is looked up afresh (cached for a day), matching name, date AND court:
    // many cases share a name, so a judgment the answer found earlier is not trusted on its name alone.
    if (lookups < MAX_LOOKUPS) {
      lookups++;
      try {
        // A plain full-name search ranks poorly; search the case title by the first party, newest first.
        const first = name
          .split(/\s+(?:v|vs|versus)\.?\s+/i)[0]!
          .split("@")[0]!
          .replace(/\b(and|ors|others|anr|another|etc)\b\.?/gi, " ")
          .replace(/[^A-Za-z0-9 .]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const r = await searchKanoon(first, { userId, filters: { title: first, sortBy: "mostrecent" } });
        const hit = r.results.find((x) => sameJudgment(x.title, x.date, name, claimed) && court.matches(x.court));
        if (hit) {
          tid = hit.tid;
          found.set(hit.tid, hit.title);
        }
      } catch (e) {
        logger.warn({ name, err: e instanceof Error ? e.message : String(e) }, "Indian Kanoon check failed");
      }
    }
    if (tid) {
      verified++;
      // Record it under the name used in the answer, so the PDF copy and summary attach to this line.
      found.set(tid, name);
      const link = /indiankanoon\.org\/doc\//.test(lines[i]!) ? "" : ` [Indian Kanoon](https://indiankanoon.org/doc/${tid}/)`;
      lines[i] = `${lines[i]!.trimEnd()}${link}`;
    } else {
      // Not on Indian Kanoon: shown as the website reported it, with no judgment link or copy.
      unverified.add(name);
    }
  }
  // No summary line about the check: each judgment carries its own mark.
  return { answer: listed ? lines.join("\n") : answer, unverified };
}

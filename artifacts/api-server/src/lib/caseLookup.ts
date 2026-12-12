import { getKanoonDocument, searchKanoon } from "./indianKanoon";
import { logger } from "./logger";

/**
 * A judgment identified from the case number or party name written in a question.
 * `text` is the complete judgment as Indian Kanoon holds it, so the answer can digest
 * the whole thing instead of the opening few paragraphs.
 */
export type FoundCase = { tid: string; title: string; court: string | null; date: string | null; url: string; text: string };

/** At most this many searches and judgment downloads are spent looking for the case in a question. */
const MAX_SEARCHES = 3;
const MAX_DOCS = 2;

const STOP = new Set([
  "the", "of", "and", "or", "for", "with", "from", "case", "cases", "appeal", "appeals", "petition", "petitions",
  "matter", "court", "high", "hon", "honble", "honourable", "no", "nos", "number", "numbers", "smt", "sri", "shri",
  "mr", "mrs", "ms", "dr", "w", "o", "s", "d", "r", "vs", "v", "versus", "other", "others", "another", "anr",
  "still", "pending", "order", "orders", "judgment", "judgement", "advocate", "advocates", "list", "what", "which",
  "give", "tell", "please", "about", "this", "that", "same", "said", "above", "below", "copy", "details", "detail",
]);

/**
 * Case numbers written in a question, normalised to "101040/2014". A slash pair is only a case
 * number when the second half is a year (so "12/12/2026" and "w/o" are not taken for one).
 */
export function caseNumbersIn(question: string): string[] {
  const out: string[] = [];
  for (const m of question.matchAll(/(^|[^\d/])(\d{1,6})\s*\/\s*(\d{2,4})(?![\d/])/g)) {
    const year = Number(m[3]!);
    const serial = Number(m[2]!);
    if (year < 1900 || year > 2100) continue;
    if (serial < 1) continue;
    const n = `${serial}/${year}`;
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

/** The party names written in a question, one group per party: ["Ushadevi","Revanasiddappa","Aradhyamath"], ["Apmc","Secretary","Ranebennur"]. */
export function partyGroupsIn(question: string): string[][] {
  const keep = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w));
  const groups: string[][] = [];
  const add = (a: string, b: string) => {
    const g = [...keep(a), ...keep(b)];
    if (g.length) groups.push(g);
  };
  for (const m of question.matchAll(/\b([a-z][a-z.]{2,}(?:\s+[a-z][a-z.]{2,}){0,2})\s+(?:w\s*\/\s*o|s\s*\/\s*o|d\s*\/\s*o|w\.\s*o\.?|s\.\s*o\.?|d\.\s*o\.?|wife\s+of|son\s+of|daughter\s+of)\s+([a-z][a-z.]{2,}(?:\s+[a-z][a-z.]{2,}){0,3})/gi)) add(m[1]!, m[2]!);
  for (const m of question.matchAll(/\b([a-z][a-z.]{3,}(?:\s+[a-z][a-z.]{3,}){0,3})\s+(?:v\.?s\.?|versus)\s+([a-z][a-z.]{3,}(?:\s+[a-z][a-z.]{3,}){0,3})/gi)) add(m[1]!, m[2]!);
  return groups;
}

/** Every party word in the question, in the order written. */
export const partyTokensIn = (question: string): string[] => [...new Set(partyGroupsIn(question).flat())];

/**
 * Spelling variants of an Indian name as the parties write it. Court staff transliterate the same
 * name differently ("Aradhyamath" / "Aradyamath", "Revanasidduaa" / "Revansiddayya"), so each
 * dropped "h" and each collapsed doubled letter is tried.
 */
export function nameVariants(name: string): string[] {
  const out = new Set<string>([name]);
  const hs = [...name].map((c, i) => (c === "h" ? i : -1)).filter((i) => i > 0);
  for (const i of hs) out.add(name.slice(0, i) + name.slice(i + 1));
  if (hs.length > 1) out.add(name.replace(/h/g, ""));
  for (const v of [...out]) out.add(v.replace(/(.)\1+/g, "$1"));
  return [...out].filter((v) => v.length >= 4);
}

const looksLike = (text: string, token: string) => nameVariants(token).some((v) => text.includes(v));

/**
 * Is this judgment the one the question is about? The case number must be in its text, and the
 * party's distinctive surname too — a common first name alone ("Ushadevi") appears in many
 * judgments, so one word in common is not proof of the same case.
 */
function confirms(text: string, numbers: string[], parties: string[]): boolean {
  const t = text.toLowerCase();
  if (numbers.length && !numbers.some((n) => t.includes(n.toLowerCase()))) return false;
  const strong = parties.filter((p) => p.length >= 8);
  if (strong.length) return strong.some((p) => looksLike(t, p));
  if (parties.length) return parties.some((p) => looksLike(t, p));
  return numbers.length > 0;
}

/**
 * Finds the judgment a question is about, from the case number or the party name in it, and reads
 * its complete text. Searches by case number first (the reliable route: a party's name is in the
 * judgment's body but not in its title, so a name search on its own often finds nothing), then by
 * the party's name with its spelling variants. Returns null when the question names no case.
 */
export async function findCaseInQuestion(question: string, userId?: number): Promise<FoundCase | null> {
  const numbers = caseNumbersIn(question);
  const parties = partyTokensIn(question);
  if (!numbers.length && !parties.length) return null;
  let searches = 0;
  let docs = 0;
  const tryHits = async (hits: { tid: string; title: string; court: string | null; date: string | null; url: string }[]): Promise<FoundCase | null> => {
    for (const hit of hits.slice(0, MAX_DOCS - docs)) {
      if (docs >= MAX_DOCS) return null;
      docs++;
      try {
        const r = await getKanoonDocument(hit.tid, userId, { withCites: false });
        if (confirms(r.doc.text, numbers, parties)) {
          return { tid: r.doc.tid, title: r.doc.title, court: r.doc.court, date: r.doc.date, url: r.doc.url, text: r.doc.text };
        }
      } catch (err) {
        logger.warn({ tid: hit.tid, err: err instanceof Error ? err.message : String(err) }, "case lookup: judgment could not be read");
      }
    }
    return null;
  };
  const search = async (q: string) => {
    if (searches >= MAX_SEARCHES) return [];
    searches++;
    try {
      // No sortBy: Indian Kanoon's own relevance order is what finds a case by its number or name.
      const r = await searchKanoon(q, { userId });
      return r.results;
    } catch (err) {
      logger.warn({ q, err: err instanceof Error ? err.message : String(err) }, "case lookup: search failed");
      return [];
    }
  };

  // 1. The case number, quoted first so Indian Kanoon matches it as written, then bare.
  // The longest serial is tried first: "101040/2014" finds one case, a short "5/2006" is on thousands.
  const bySpecificity = [...numbers].sort((a, b) => Number(b.split("/")[0]) - Number(a.split("/")[0]));
  for (const n of bySpecificity.slice(0, 2)) {
    const quoted = await search(`"${n}"`);
    const hits = quoted.length ? quoted : await search(n);
    if (!hits.length) continue;
    const hit = await tryHits(hits);
    if (hit) return hit;
  }
  // 2. The party's name: the first name with the surname (written last), trying its spelling variants.
  const person = partyGroupsIn(question)[0] ?? [];
  if (person.length) {
    const first = person[0]!;
    const surname = person.length > 1 ? person[person.length - 1]! : "";
    const queries = surname
      ? [surname, ...nameVariants(surname).slice(1)].map((v) => `${first} ${v}`)
      : [first, ...nameVariants(first).slice(1, 2)];
    for (const q of queries) {
      if (searches >= MAX_SEARCHES) break;
      const hits = await search(q);
      if (!hits.length) continue;
      const hit = await tryHits(hits);
      if (hit) return hit;
    }
  }
  return null;
}

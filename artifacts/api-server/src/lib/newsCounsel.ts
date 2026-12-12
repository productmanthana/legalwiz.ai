import { and, isNotNull, sql } from "drizzle-orm";
import { db, newsStoriesTable, type NewsCounsel } from "@workspace/db";
import { completeJson } from "./ai";
import { getKanoonDocument } from "./indianKanoon";
import { logger } from "./logger";

/**
 * Counsel appearances for the Law Firms page: the advocates (and their firms, when printed) who
 * appeared in a judgment we report. Taken only from the judgment's own "appearances" lines; every
 * name is checked against the judgment text so nothing invented reaches the public page.
 */

const COUNSEL_SYSTEM = `From the opening of ONE Indian court judgment, list the advocates who appeared, exactly as printed in the appearance lines (e.g. "For Petitioner: Mr. A. Kumar, Advocate", "Sri X for M/s Y Associates", "Advocates for the Respondent").

Return ONLY valid JSON: {"counsel":[{"name": the advocate's name without honorifics like Mr./Ms./Sri/Smt./Shri/Dr. and without "Advocate"/"Sr. Adv." (keep initials), "firm": the law firm name ONLY if printed (e.g. "M/s Kochhar & Co." -> "Kochhar & Co."), else null, "side": "petitioner" for appellant/petitioner/applicant/complainant, "respondent" for respondent/State/opposite party, else "other", "senior": true if described as Senior Advocate/Sr. Adv./Senior Counsel, "government": true if a public prosecutor, AG, ASG, AAG, Government Advocate, Standing Counsel or Panel Counsel}]}

If no appearance lines are printed, return {"counsel":[]}. Never guess or add names not printed. Max 12 entries.`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const HONORIFIC = /^(mr|mrs|ms|miss|sri|smt|shri|shrimati|kum|dr|adv|advocate)\.?\s+/i;

/** Extracts counsel from a judgment text; keeps only names whose surname really appears in it. */
export async function extractCounsel(text: string): Promise<NewsCounsel[]> {
  const head = text.replace(/\s+/g, " ").trim().slice(0, 7000);
  const out = await completeJson<{ counsel?: unknown }>(COUNSEL_SYSTEM, head);
  const hay = norm(head);
  const seen = new Set<string>();
  const rows: NewsCounsel[] = [];
  for (const raw of Array.isArray(out.counsel) ? out.counsel : []) {
    const c = raw as Record<string, unknown>;
    let name = typeof c.name === "string" ? c.name.trim() : "";
    while (HONORIFIC.test(name)) name = name.replace(HONORIFIC, "");
    name = name.replace(/,?\s*(sr\.?|senior)?\s*(adv(ocate)?|counsel)\.?$/i, "").trim().slice(0, 80);
    const last = norm(name).split(" ").filter((w) => w.length > 1).pop();
    if (!last || !hay.includes(last) || seen.has(norm(name))) continue;
    const firm = typeof c.firm === "string" && c.firm.trim() && c.firm.trim().toLowerCase() !== "null"
      ? c.firm.trim().replace(/^m\/s\.?\s*/i, "").slice(0, 100) : null;
    seen.add(norm(name));
    rows.push({
      name,
      firm: firm && hay.includes(norm(firm).split(" ")[0] ?? "") ? firm : null,
      side: c.side === "petitioner" || c.side === "respondent" ? c.side : "other",
      senior: c.senior === true,
      government: c.government === true,
    });
    if (rows.length >= 12) break;
  }
  return rows;
}

/** Stories whose views were written before counsel was collected get it now (judgment text is cached, so only the AI is paid). */
export async function backfillCounsel(limit = 40): Promise<number> {
  const rows = await db.select({ id: newsStoriesTable.id, tid: newsStoriesTable.tid, brief: newsStoriesTable.brief }).from(newsStoriesTable)
    .where(and(isNotNull(newsStoriesTable.brief), sql`${newsStoriesTable.brief} -> 'counsel' is null`)).limit(limit);
  let n = 0;
  for (let i = 0; i < rows.length; i += 4) {
    await Promise.all(rows.slice(i, i + 4).map(async (r) => {
      try {
        const { doc } = await getKanoonDocument(r.tid);
        const counsel = await extractCounsel(doc.text);
        await db.update(newsStoriesTable).set({ brief: { ...r.brief!, counsel } }).where(sql`${newsStoriesTable.id} = ${r.id}`);
        n++;
      } catch (e) {
        logger.warn({ err: e, id: r.id }, "News desk could not read a story's counsel");
      }
    }));
  }
  return n;
}

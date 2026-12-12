import { and, asc, desc, eq } from "drizzle-orm";
import { db, casesTable, documentsTable, caseHearingsTable, caseLimitationsTable, caseLegalLinksTable, legalReferencesTable } from "@workspace/db";
import { weaviateConfigured } from "./weaviate";
import { documentPassages } from "./assistantContext";

type CaseRow = typeof casesTable.$inferSelect;

/** Document text sent with hearing-prep prompts (~30k tokens): the whole file when small, else the best matches. */
const PREP_DOC_BUDGET = 120_000;

/**
 * The case as the model sees it for hearing preparation: case details, hearing diary,
 * open limitation dates, linked authorities and document passages (cited by document + page).
 */
export async function caseContext(c: CaseRow, focus: string): Promise<{ text: string; docCount: number; pageCount: number }> {
  const [docs, hearings, limits, links] = await Promise.all([
    db.select().from(documentsTable).where(and(eq(documentsTable.caseId, c.id), eq(documentsTable.isArchived, false))),
    db.select().from(caseHearingsTable).where(eq(caseHearingsTable.caseId, c.id)).orderBy(asc(caseHearingsTable.hearingDate), asc(caseHearingsTable.id)),
    db.select().from(caseLimitationsTable).where(and(eq(caseLimitationsTable.caseId, c.id), eq(caseLimitationsTable.status, "open"))),
    db.select({ ref: legalReferencesTable }).from(caseLegalLinksTable)
      .innerJoin(legalReferencesTable, eq(legalReferencesTable.id, caseLegalLinksTable.legalReferenceId))
      .where(eq(caseLegalLinksTable.caseId, c.id)).orderBy(desc(caseLegalLinksTable.id)).limit(20),
  ]);
  const live = new Set(docs.map((d) => d.id));
  let pages: { documentName: string; pageNumber: number; content: string }[] = [];
  if (weaviateConfigured() && docs.length) {
    const r = await documentPassages(c.id, focus, live).catch(() => ({ pages: [] as { documentName: string; pageNumber: number; content: string }[] }));
    let used = 0;
    for (const p of r.pages) {
      if (used + p.content.length > PREP_DOC_BUDGET) break;
      pages.push(p); used += p.content.length;
    }
  }
  const lines: string[] = [];
  lines.push(`CASE: ${c.title}`);
  const f = (k: string, v: string | null | undefined) => { if (v) lines.push(`${k}: ${v}`); };
  f("Reference / case number", c.referenceNumber); f("Type", c.caseType); f("Court / authority", c.investigatingAuthority); f("Jurisdiction", c.jurisdiction);
  f("Party / subject", c.subjectName); f("Provisions / legislation", c.legislation); f("Notice", c.noticeDetails); f("Status", c.status);
  f("Advocate", c.assignedAdvocate); f("Next date on file", c.submissionDeadline);
  if (hearings.length) {
    lines.push("\nHEARING DIARY (oldest first):");
    for (const h of hearings) lines.push(`- ${h.hearingDate}${h.court ? ` | ${h.court}` : ""}${h.bench ? ` | Bench: ${h.bench}` : ""}${h.stage ? ` | Stage: ${h.stage}` : ""}${h.outcome ? ` | Order/what happened: ${h.outcome}` : ""}${h.nextDate ? ` | Next: ${h.nextDate}${h.nextPurpose ? ` (${h.nextPurpose})` : ""}` : ""}`);
  }
  if (limits.length) {
    lines.push("\nOPEN LIMITATION DATES:");
    for (const l of limits) lines.push(`- ${l.label}${l.provision ? ` (${l.provision})` : ""}: last date ${l.deadline}`);
  }
  if (links.length) {
    lines.push("\nAUTHORITIES LINKED TO THIS CASE (verification status in brackets):");
    for (const { ref } of links) lines.push(`- ${ref.title}${ref.citation ? `, ${ref.citation}` : ""}${ref.court ? `, ${ref.court}` : ""} [${ref.verificationStatus}]`);
  }
  if (docs.length) lines.push(`\nDOCUMENTS ON FILE: ${docs.map((d) => d.name).join("; ")}`);
  if (pages.length) {
    lines.push("\nDOCUMENT PASSAGES (cite as [document name, p. N]):");
    for (const p of pages) lines.push(`\n[${p.documentName}, p. ${p.pageNumber}]\n${p.content}`);
  }
  return { text: lines.join("\n"), docCount: docs.length, pageCount: pages.length };
}

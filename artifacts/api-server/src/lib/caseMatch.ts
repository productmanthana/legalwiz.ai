import { and, eq, inArray } from "drizzle-orm";
import { db, bankAccountsTable, documentsTable, familyMembersTable } from "@workspace/db";
import { fuzzyNameMatch } from "./statementRows";
import type { accessibleCases } from "./access";

type Accessible = Awaited<ReturnType<typeof accessibleCases>>[number];

/**
 * Words in case titles, account holders and file names that never identify a person on their own.
 * A question that contains them ("bank statement", "pension") must not open every case.
 */
const GENERIC = new Set([
  "demo", "fictitious", "person", "enquiry", "inquiry", "case", "cases", "matter", "income", "tax", "scrutiny", "lokayukta",
  "state", "karnataka", "bengaluru", "bangalore", "india", "indian", "union", "custom", "general", "file", "files", "client",
  "petition", "appeal", "criminal", "civil", "court", "high", "supreme", "district", "with", "from", "that", "this", "versus",
  "shri", "sri", "sree", "shree", "smt", "mr", "mrs", "ms", "dr", "adv", "advocate", "bank", "banks", "statement", "statements",
  "account", "accounts", "savings", "current", "copy", "scan", "scanned", "final", "page", "pages", "document", "documents",
  "details", "transaction", "transactions", "pension", "salary", "deed", "sale", "notice", "return", "returns", "form",
  "assessment", "order", "orders", "report", "letter", "receipt", "passbook", "ledger", "credit", "credits", "debit", "debits",
  "traders", "trader", "enterprises", "limited", "private", "branch", "main", "cooperative", "society", "finance", "chits",
  "property", "house", "land", "survey", "affidavit", "itr", "pdf", "xlsx", "xls", "csv", "jpeg", "png", "image", "photo",
  "self", "wife", "husband", "son", "daughter", "father", "mother", "family", "members", "member", "year", "years", "new", "old",
]);

/** Distinctive name words (5+ letters, not generic) in a label such as a case subject or a file name. */
function nameWords(label: string | null | undefined): string[] {
  if (!label) return [];
  const base = label.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\(.*?\)/g, " ");
  return [...new Set(base.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter((w) => w.length >= 5 && !GENERIC.has(w)))];
}

export type CaseMatch = { caseId: number; title: string; subjectName: string | null; matchedOn: string };

/**
 * Cases whose people appear in a question: the case subject and title, family members, bank account
 * holders and the names of uploaded documents (a statement is often filed under the holder's name,
 * e.g. "parvatemma BANK.pdf" in a case titled after someone else). Spelling variants and OCR-style
 * misreads are tolerated ("parvathemma" finds "parvatemma").
 */
export async function matchCasesByName(question: string, cases: Accessible[]): Promise<CaseMatch[]> {
  if (!cases.length || !question.trim()) return [];
  const ids = cases.map((x) => x.c.id);
  const [members, accounts, docs] = await Promise.all([
    db.select({ caseId: familyMembersTable.caseId, name: familyMembersTable.name }).from(familyMembersTable).where(inArray(familyMembersTable.caseId, ids)),
    db.select({ caseId: bankAccountsTable.caseId, name: bankAccountsTable.accountHolder }).from(bankAccountsTable).where(inArray(bankAccountsTable.caseId, ids)),
    db.select({ caseId: documentsTable.caseId, name: documentsTable.name }).from(documentsTable).where(and(inArray(documentsTable.caseId, ids), eq(documentsTable.isArchived, false))),
  ]);
  const labels = new Map<number, { label: string; source: string }[]>();
  const add = (caseId: number, label: string | null | undefined, source: string) => {
    if (!label) return;
    const list = labels.get(caseId) ?? [];
    list.push({ label, source });
    labels.set(caseId, list);
  };
  for (const { c } of cases) {
    add(c.id, c.subjectName, "the case subject");
    add(c.id, c.title, "the case title");
  }
  for (const m of members) add(m.caseId, m.name, "a family member");
  for (const a of accounts) add(a.caseId, a.name, "a bank account holder");
  for (const d of docs) add(d.caseId, d.name, "an uploaded document");

  const out: CaseMatch[] = [];
  for (const { c } of cases) {
    for (const { label, source } of labels.get(c.id) ?? []) {
      const hit = nameWords(label).find((w) => fuzzyNameMatch(question, w) && questionHasName(question, w));
      if (hit) {
        out.push({ caseId: c.id, title: c.title, subjectName: c.subjectName ?? null, matchedOn: `"${label}" (${source})` });
        break;
      }
    }
  }
  return out;
}

/**
 * fuzzyNameMatch also accepts a question word that is merely a part of the name; for choosing a
 * case the question word must be about as long as the name word, so "patil" in a question does not
 * open the case of "patilkulkarni".
 */
function questionHasName(question: string, name: string): boolean {
  const words = question.toLowerCase().split(/[^\p{L}\p{M}]+/u).filter((w) => w.length >= 5 && !GENERIC.has(w));
  return words.some((w) => Math.abs(w.length - name.length) <= Math.max(2, Math.floor(name.length / 4)) && fuzzyNameMatch(w, name));
}

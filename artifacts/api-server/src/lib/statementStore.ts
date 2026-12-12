import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db, bankAccountsTable, bankStatementsTable, casesTable, documentsTable, familyMembersTable, statementRowsTable, statementTalliesTable, transactionsTable } from "@workspace/db";
import { auditAs, type Actor } from "./audit";
import { aiConfigured } from "./ai";
import { financialYearOf, round2 } from "./finance";
import { dedupeKeyFor, parseDate } from "./statementImport";
import { isStateNote, needsReview, recheckStatement, type CheckedRow, type ReadRow, type Reader, type TallyData } from "./statementCheck";
import { mapAllRows, mappingTables, modelClassifier, type Classifier, type Coverage, type MappingTables } from "./statementMapping";
import { parseStoredRows, renderCheckedRows, TABLE_MARKER, type RowCheck, type RowKind, type StoredRow } from "./statementRows";
import type { PagePassage } from "./assistantContext";

/**
 * The database home of rows read from statement documents. Everything that searches, totals,
 * maps or imports statement rows reads them from here, so a correction made on the review
 * screen reaches every answer.
 */
export type DbRow = typeof statementRowsTable.$inferSelect;
export type DbTally = typeof statementTalliesTable.$inferSelect;
type DocRow = typeof documentsTable.$inferSelect;

const toRead = (r: DbRow): ReadRow & { rowNo: number | null; isConfirmed: boolean } => ({
  date: r.dateText,
  ref: r.ref,
  particulars: r.particulars,
  debit: r.debit,
  credit: r.credit,
  balance: r.balance,
  kind: r.kind as RowKind,
  page: r.page,
  reader: r.reader as Reader,
  flag: r.flag,
  rowNo: r.rowNo,
  isConfirmed: r.isConfirmed,
});

const tallyColumns = (t: TallyData) => ({
  status: t.status,
  openingBalance: t.openingBalance,
  closingBalance: t.closingBalance,
  rowCount: t.rowCount,
  totalDebit: t.totalDebit,
  totalCredit: t.totalCredit,
  printedTotalDebit: t.printedTotalDebit,
  printedTotalCredit: t.printedTotalCredit,
  breaks: t.breaks,
  flaggedRows: t.flaggedRows,
  editedRows: t.editedRows,
  readers: t.readers,
  warnings: t.warnings,
  separatePages: t.separatePages,
  updatedAt: new Date(),
});

const asRead = (r: { page: number; origDateText: string; origDebit: number | null; origCredit: number | null; origBalance: number | null }) =>
  `${r.page}|${r.origDateText}|${r.origDebit ?? ""}|${r.origCredit ?? ""}|${r.origBalance ?? ""}`;

/**
 * Stores a freshly read statement, replacing any earlier reading of the same document
 * (null = no statement rows). A row that reads the same as before keeps its link to the
 * transaction it was sent to and its suggested head, so a re-read never sends it twice.
 * Corrections made by hand are not carried over: the new reading replaces them.
 */
export async function saveStatement(caseId: number, documentId: number, statement: { rows: CheckedRow[]; tally: TallyData } | null): Promise<void> {
  await db.transaction(async (tx) => {
    const old = await tx.select().from(statementRowsTable).where(eq(statementRowsTable.documentId, documentId)).orderBy(asc(statementRowsTable.seq));
    const keep = new Map<string, DbRow[]>();
    for (const r of old) {
      if (r.kind !== "txn" || r.isAdded || (r.transactionId == null && !r.suggestedCategory)) continue;
      const list = keep.get(asRead(r));
      if (list) list.push(r);
      else keep.set(asRead(r), [r]);
    }
    await tx.delete(statementRowsTable).where(eq(statementRowsTable.documentId, documentId));
    await tx.delete(statementTalliesTable).where(eq(statementTalliesTable.documentId, documentId));
    if (!statement) return;
    const values = statement.rows.map((r, i) => {
      const prior = r.kind === "txn" ? keep.get(asRead({ page: r.page, origDateText: r.date, origDebit: r.debit, origCredit: r.credit, origBalance: r.balance }))?.shift() : undefined;
      return {
        caseId,
        documentId,
        page: r.page,
        seq: i + 1,
        rowNo: r.rowNo,
        kind: r.kind,
        dateText: r.date,
        txnDate: r.kind === "txn" ? parseDate(r.date) : null,
        ref: r.ref,
        particulars: r.particulars,
        debit: r.debit,
        credit: r.credit,
        balance: r.balance,
        check: r.check,
        reader: r.reader,
        flag: r.flag ?? null,
        origDateText: r.date,
        origRef: r.ref,
        origParticulars: r.particulars,
        origDebit: r.debit,
        origCredit: r.credit,
        origBalance: r.balance,
        transactionId: prior?.transactionId ?? null,
        suggestedCategory: prior?.suggestedCategory ?? null,
        suggestedParty: prior?.suggestedParty ?? null,
        suggestionReason: prior?.suggestionReason ?? null,
      };
    });
    for (let i = 0; i < values.length; i += 500) await tx.insert(statementRowsTable).values(values.slice(i, i + 500));
    await tx.insert(statementTalliesTable).values({ caseId, documentId, ...tallyColumns(statement.tally) });
  });
}

export async function loadStatementRows(documentId: number): Promise<DbRow[]> {
  return db.select().from(statementRowsTable).where(eq(statementRowsTable.documentId, documentId)).orderBy(asc(statementRowsTable.seq));
}

export async function loadTally(documentId: number): Promise<DbTally | null> {
  const [t] = await db.select().from(statementTalliesTable).where(eq(statementTalliesTable.documentId, documentId));
  return t ?? null;
}

/** Re-checks a document's rows after a person corrected, added or removed one, and stores the new tally. */
export async function recomputeTally(documentId: number): Promise<DbTally | null> {
  const prior = await loadTally(documentId);
  if (!prior) return null;
  const all = await loadStatementRows(documentId);
  const live = all.filter((r) => !r.isRemoved);
  const { checks, tally } = recheckStatement(live.map(toRead), {
    readers: prior.readers,
    warnings: prior.warnings.filter((w) => !isStateNote(w)),
    editedRows: all.filter((r) => r.isEdited || r.isAdded || r.isRemoved).length,
    resetAtPage: prior.separatePages,
  });
  await db.transaction(async (tx) => {
    for (let i = 0; i < live.length; i++) {
      const row = live[i]!;
      // A column swap made when the page was read stays visible as such.
      const next = checks[i] === "ok" && row.check === "corrected" && !row.isEdited ? "corrected" : checks[i]!;
      if (next !== row.check) await tx.update(statementRowsTable).set({ check: next }).where(eq(statementRowsTable.id, row.id));
    }
    await tx.update(statementTalliesTable).set(tallyColumns(tally)).where(eq(statementTalliesTable.documentId, documentId));
  });
  return loadTally(documentId);
}

/** Short statement result shown with each document. */
export type StatementSummary = {
  status: string;
  rowCount: number;
  totalDebit: number;
  totalCredit: number;
  openingBalance: number | null;
  closingBalance: number | null;
  gaps: number;
  flaggedRows: number;
  editedRows: number;
  sentRows: number;
};

export async function statementSummaries(documentIds: number[]): Promise<Map<number, StatementSummary>> {
  const out = new Map<number, StatementSummary>();
  if (!documentIds.length) return out;
  const [tallies, sent] = await Promise.all([
    db.select().from(statementTalliesTable).where(inArray(statementTalliesTable.documentId, documentIds)),
    db
      .select({ documentId: statementRowsTable.documentId, n: sql<number>`count(*)::int` })
      .from(statementRowsTable)
      .where(and(inArray(statementRowsTable.documentId, documentIds), sql`${statementRowsTable.transactionId} is not null`, eq(statementRowsTable.isRemoved, false)))
      .groupBy(statementRowsTable.documentId),
  ]);
  const sentBy = new Map(sent.map((s) => [s.documentId, s.n]));
  for (const t of tallies) {
    out.set(t.documentId, {
      status: t.status,
      rowCount: t.rowCount,
      totalDebit: t.totalDebit,
      totalCredit: t.totalCredit,
      openingBalance: t.openingBalance,
      closingBalance: t.closingBalance,
      gaps: t.breaks.length,
      flaggedRows: t.flaggedRows,
      editedRows: t.editedRows,
      sentRows: sentBy.get(t.documentId) ?? 0,
    });
  }
  return out;
}

/** Adds the statement result to serialized documents. */
export async function withStatements<T extends { id: number }>(docs: T[]): Promise<(T & { statement: StatementSummary | null })[]> {
  const map = await statementSummaries(docs.map((d) => d.id));
  return docs.map((d) => ({ ...d, statement: map.get(d.id) ?? null }));
}

/* ───────────────────────── For the assistant ───────────────────────── */

export type CaseStatements = {
  /** Every transaction row of every live statement document, for the exact search and total tools. */
  rows: StoredRow[];
  /** Per-document tally, stated in answers. */
  tallies: {
    documentId: number;
    document: string;
    result: string;
    rows: number;
    openingBalance: number | null;
    closingBalance: number | null;
    totalDebit: number;
    totalCredit: number;
    gaps: { page: number; beforeRow: number | null; amountUnaccounted: number; side: string }[];
    rowsToCheckAgainstOriginal: number;
    rowsCorrectedByUser: number;
    readBy: string[];
    notes: string[];
  }[];
  /** Page text with the current row tables (after any correction), plus pages that exist only as stored rows. */
  passages: PagePassage[];
};

const RESULT_TEXT: Record<string, string> = {
  ties: "ties to the closing balance",
  does_not_tie: "does NOT tie",
  not_checkable: "cannot be checked (no running balance or totals printed)",
};

/**
 * Statement rows, tallies and page text for one case. `passages` are the indexed pages (may be
 * empty when document search is not configured); documents read before rows were stored fall
 * back to the row tables inside their page text.
 */
export async function loadCaseStatements(caseId: number, docs: Pick<DocRow, "id" | "name">[], passages: PagePassage[]): Promise<CaseStatements> {
  const names = new Map(docs.map((d) => [d.id, d.name]));
  const ids = [...names.keys()];
  if (!ids.length) return { rows: [], tallies: [], passages };
  const [dbRows, tallies] = await Promise.all([
    db.select().from(statementRowsTable).where(and(eq(statementRowsTable.caseId, caseId), inArray(statementRowsTable.documentId, ids), eq(statementRowsTable.isRemoved, false))).orderBy(asc(statementRowsTable.documentId), asc(statementRowsTable.seq)),
    db.select().from(statementTalliesTable).where(and(eq(statementTalliesTable.caseId, caseId), inArray(statementTalliesTable.documentId, ids))),
  ]);
  const stored = new Set(tallies.map((t) => t.documentId));
  const rows: StoredRow[] = dbRows
    .filter((r) => r.kind === "txn" && r.rowNo != null)
    .map((r) => ({
      documentId: r.documentId,
      documentName: names.get(r.documentId) ?? "",
      page: r.page,
      no: r.rowNo!,
      date: r.dateText,
      isoDate: r.txnDate,
      ref: r.ref,
      particulars: r.particulars,
      debit: r.debit,
      credit: r.credit,
      balance: r.balance,
      kind: "txn" as const,
      check: (needsReview(r) ? "review" : r.check) as RowCheck,
    }));
  // Documents read before rows were stored: their tables are still inside the page text.
  rows.push(...parseStoredRows(passages.filter((p) => !stored.has(p.documentId))));

  // Page text: the row table at the end of each page is replaced by the current rows.
  const byPage = new Map<string, DbRow[]>();
  for (const r of dbRows) {
    const key = `${r.documentId}:${r.page}`;
    const list = byPage.get(key);
    if (list) list.push(r);
    else byPage.set(key, [r]);
  }
  const seen = new Set<string>();
  const fresh: PagePassage[] = passages.map((p) => {
    const key = `${p.documentId}:${p.pageNumber}`;
    seen.add(key);
    if (!stored.has(p.documentId)) return p;
    const at = p.content.indexOf(TABLE_MARKER);
    const text = (at >= 0 ? p.content.slice(0, at) : p.content).trim();
    const own = byPage.get(key);
    return { ...p, content: [text, own ? renderCheckedRows(own.map(toRender)) : ""].filter(Boolean).join("\n\n") };
  });
  for (const [key, own] of byPage) {
    if (seen.has(key)) continue;
    const first = own[0]!;
    fresh.push({ documentId: first.documentId, documentName: names.get(first.documentId) ?? "", pageNumber: first.page, method: own.every((r) => r.reader === "code") ? "text" : "vision", content: renderCheckedRows(own.map(toRender)) });
  }
  fresh.sort((a, b) => a.documentId - b.documentId || a.pageNumber - b.pageNumber);

  return {
    rows,
    passages: fresh,
    tallies: tallies.map((t) => ({
      documentId: t.documentId,
      document: names.get(t.documentId) ?? "",
      result: RESULT_TEXT[t.status] ?? t.status,
      rows: t.rowCount,
      openingBalance: t.openingBalance,
      closingBalance: t.closingBalance,
      totalDebit: t.totalDebit,
      totalCredit: t.totalCredit,
      gaps: t.breaks.map((b) => ({ page: b.page, beforeRow: b.rowNo, amountUnaccounted: Math.abs(b.gap), side: b.kind === "printed_total" ? (b.note ?? "printed total") : b.gap > 0 ? "credit" : "debit" })),
      rowsToCheckAgainstOriginal: t.flaggedRows,
      rowsCorrectedByUser: t.editedRows,
      readBy: t.readers,
      notes: t.warnings.slice(0, 6),
    })),
  };
}

const toRender = (r: DbRow) => ({
  date: r.dateText,
  ref: r.ref,
  particulars: r.particulars,
  debit: r.debit,
  credit: r.credit,
  balance: r.balance,
  kind: r.kind as RowKind,
  rowNo: r.rowNo,
  check: r.check,
  flag: r.isConfirmed ? null : r.flag,
});

/* ───────────────────────── Rows into Transactions ───────────────────────── */

export type SendResult = {
  statementId: number | null;
  /** Transaction rows in the document. */
  rows: number;
  sent: number;
  alreadySent: number;
  duplicatesSkipped: number;
  /** Rows with no readable date or no amount: listed, not imported. */
  skipped: { rowNo: number | null; page: number; reason: string }[];
  /** Rows sent that still need checking against the original. */
  flaggedSent: number;
  tallyStatus: string | null;
  warnings: string[];
};

/** Identifies a bank entry by what cannot differ between two readings of it: date, amount and the balance after it. */
export const sameEntryKey = (txnDate: string, debit: number, credit: number, balance: number) => `b:${txnDate}|${round2(debit).toFixed(2)}|${round2(credit).toFixed(2)}|${round2(balance).toFixed(2)}`;

/**
 * Sends a statement document's rows to a bank account's transactions. Rows already sent, and rows
 * identical to a transaction the account already has, are skipped. Each transaction keeps the
 * document and page it was read from; values as read go to the original-value columns.
 */
export async function sendRowsToAccount(doc: DocRow, account: typeof bankAccountsTable.$inferSelect, actor: Actor, caseTitle: string | null): Promise<SendResult> {
  const [all, tally] = await Promise.all([loadStatementRows(doc.id), loadTally(doc.id)]);
  const txns = all.filter((r) => r.kind === "txn" && !r.isRemoved);
  const result: SendResult = { statementId: null, rows: txns.length, sent: 0, alreadySent: 0, duplicatesSkipped: 0, skipped: [], flaggedSent: 0, tallyStatus: tally?.status ?? null, warnings: [] };
  if (!txns.length) {
    result.warnings.push("No transaction rows were read from this document.");
    return result;
  }
  // Rows whose transaction still exists were sent before.
  const linkedIds = txns.map((r) => r.transactionId).filter((x): x is number => x != null);
  const linked = linkedIds.length ? new Set((await db.select({ id: transactionsTable.id }).from(transactionsTable).where(inArray(transactionsTable.id, linkedIds))).map((t) => t.id)) : new Set<number>();
  const candidates: { row: DbRow; txnDate: string; key: string }[] = [];
  for (const r of txns) {
    if (r.transactionId != null && linked.has(r.transactionId)) {
      result.alreadySent++;
      continue;
    }
    const txnDate = parseDate(r.dateText);
    if (!txnDate) {
      result.skipped.push({ rowNo: r.rowNo, page: r.page, reason: `The date "${r.dateText}" could not be read` });
      continue;
    }
    if (!r.debit && !r.credit) {
      result.skipped.push({ rowNo: r.rowNo, page: r.page, reason: "The row has no debit or credit amount" });
      continue;
    }
    const key = dedupeKeyFor({ txnDate, valueDate: null, description: r.particulars, referenceNumber: r.ref || null, debit: r.debit ?? 0, credit: r.credit ?? 0, balance: r.balance });
    candidates.push({ row: r, txnDate, key });
  }
  // Duplicates are judged against what the account already holds, never against the batch itself:
  // two identical entries on the same day are both real when the statement prints both. Each
  // existing entry can account for one row only.
  const dates = candidates.map((c) => c.txnDate).sort();
  const existing = candidates.length
    ? await db
        .select({ id: transactionsTable.id, key: transactionsTable.dedupeKey, txnDate: transactionsTable.txnDate, debit: transactionsTable.debit, credit: transactionsTable.credit, balance: transactionsTable.balance, origDebit: transactionsTable.origDebit, origCredit: transactionsTable.origCredit, origBalance: transactionsTable.origBalance })
        .from(transactionsTable)
        .where(and(eq(transactionsTable.bankAccountId, account.id), gte(transactionsTable.txnDate, dates[0]!), lte(transactionsTable.txnDate, dates[dates.length - 1]!)))
    : [];
  const pool = new Map<string, number[]>();
  const offer = (k: string, id: number) => {
    const ids = pool.get(k);
    if (!ids) pool.set(k, [id]);
    else if (!ids.includes(id)) ids.push(id);
  };
  for (const t of existing) {
    offer(`k:${t.key}`, t.id);
    // The same entry read another way (a scan of a statement first imported from Excel, say) can
    // differ in its narration. Date, amount and the balance after it identify it just as well.
    if (t.balance != null) offer(sameEntryKey(t.txnDate, t.debit, t.credit, t.balance), t.id);
    if (t.origBalance != null) offer(sameEntryKey(t.txnDate, t.origDebit, t.origCredit, t.origBalance), t.id);
  }
  const used = new Set<number>();
  const claim = (k: string) => {
    const id = pool.get(k)?.find((x) => !used.has(x));
    if (id == null) return false;
    used.add(id);
    return true;
  };
  const exact = new Set(candidates.filter((c) => claim(`k:${c.key}`)));
  const toInsert = candidates.filter((c) => {
    if (exact.has(c) || (c.row.balance != null && claim(sameEntryKey(c.txnDate, c.row.debit ?? 0, c.row.credit ?? 0, c.row.balance)))) {
      result.duplicatesSkipped++;
      return false;
    }
    return true;
  });
  if (result.skipped.length) result.warnings.push(`${result.skipped.length} row(s) were not sent because their date or amount could not be read; correct them on the review screen and send again.`);
  if (tally?.status === "does_not_tie") result.warnings.push(`The statement does not tie: ${tally.breaks.length} gap(s) in the running balance. Entries may be missing from what was sent.`);
  if (!toInsert.length) return result;

  const sentDates = toInsert.map((c) => c.txnDate).sort();
  result.flaggedSent = toInsert.filter((c) => needsReview(c.row)).length;
  if (result.flaggedSent) result.warnings.push(`${result.flaggedSent} row(s) sent still need checking against the original page.`);
  await db.transaction(async (tx) => {
    const [stmt] = await tx
      .insert(bankStatementsTable)
      .values({
        caseId: doc.caseId,
        bankAccountId: account.id,
        fileName: doc.name,
        fileType: doc.name.split(".").pop()?.toLowerCase() || "document",
        fileHash: doc.sha256,
        documentId: doc.id,
        status: result.warnings.length ? "imported_with_warnings" : "imported",
        periodStart: sentDates[0] ?? null,
        periodEnd: sentDates[sentDates.length - 1] ?? null,
        rowsImported: toInsert.length,
        duplicatesSkipped: result.duplicatesSkipped,
        balanceCheckStatus: tally?.status === "ties" ? "passed" : tally?.status === "does_not_tie" ? "failed" : "not_available",
        warnings: result.warnings.slice(0, 100),
      })
      .returning();
    result.statementId = stmt!.id;
    for (let i = 0; i < toInsert.length; i += 500) {
      const chunk = toInsert.slice(i, i + 500);
      const inserted = await tx
        .insert(transactionsTable)
        .values(
          chunk.map(({ row: r, txnDate, key }) => ({
            caseId: doc.caseId,
            bankAccountId: account.id,
            statementId: stmt!.id,
            sourceRow: r.rowNo,
            txnDate,
            description: r.particulars || "(no narration)",
            referenceNumber: r.ref || null,
            debit: r.debit ?? 0,
            credit: r.credit ?? 0,
            balance: r.balance,
            // What the reader first read stays on record even when a person corrected the row before
            // sending it. A row added by hand has no first reading: its entered values are its originals.
            origDescription: (r.isAdded ? r.particulars : r.origParticulars) || "(no narration)",
            origDebit: (r.isAdded ? r.debit : r.origDebit) ?? 0,
            origCredit: (r.isAdded ? r.credit : r.origCredit) ?? 0,
            origTxnDate: (r.isAdded ? null : parseDate(r.origDateText)) ?? txnDate,
            origBalance: r.isAdded ? r.balance : r.origBalance,
            isEdited: r.isEdited && !r.isAdded,
            // Rows still waiting to be checked against the page arrive flagged, so they can be filtered.
            reviewStatus: needsReview(r) ? "flagged" : "pending",
            financialYear: financialYearOf(txnDate),
            ...(r.suggestedCategory ? { suggestedCategory: r.suggestedCategory, suggestionReason: r.suggestionReason ?? "Suggested when the statement was mapped", classificationStatus: "suggested" } : {}),
            sourceDocumentId: doc.id,
            sourcePage: r.page,
            dedupeKey: key,
          })),
        )
        .returning({ id: transactionsTable.id });
      for (let j = 0; j < chunk.length; j++) await tx.update(statementRowsTable).set({ transactionId: inserted[j]!.id }).where(eq(statementRowsTable.id, chunk[j]!.row.id));
    }
  });
  result.sent = toInsert.length;
  await auditAs(actor, {
    caseId: doc.caseId,
    caseTitle,
    action: "statement.rows_sent",
    entityType: "statement",
    entityId: result.statementId,
    summary: `Sent ${result.sent} row(s) of "${doc.name}" to ${account.bankName} ${account.maskedAccountNumber}: ${result.duplicatesSkipped} duplicate(s) skipped, ${result.alreadySent} already sent, ${result.skipped.length} not sent; statement ${tally ? (RESULT_TEXT[tally.status] ?? tally.status) : "not checked"}`,
    next: { documentId: doc.id, bankAccountId: account.id, sha256: doc.sha256 },
  });
  return result;
}

/* ───────────────────────── Mapping ───────────────────────── */

export type MappingRun = { documentId: number; document: string; coverage: Coverage; tables: MappingTables; byHead: { head: string; entries: number; debit: number; credit: number }[]; unmappedRows: { rowNo: number; page: number; date: string; particulars: string; debit: number | null; credit: number | null; reason: string | null }[] };

/**
 * Maps every row of one statement document to a head and stores the results as suggestions
 * (on the rows, and on their transactions where those are still unclassified).
 * `remap` false keeps earlier suggestions and maps only rows without one; `persist` false stores nothing.
 */
export async function runStatementMapping(doc: DocRow, opts: { remap?: boolean; classifier?: Classifier; persist?: boolean } = {}): Promise<MappingRun> {
  const rows = (await loadStatementRows(doc.id)).filter((r) => r.kind === "txn" && !r.isRemoved && r.rowNo != null);
  const todo = rows.filter((r) => opts.remap || !r.suggestedCategory);
  if (todo.length) {
    const [family, [c]] = await Promise.all([
      db.select({ name: familyMembersTable.name }).from(familyMembersTable).where(eq(familyMembersTable.caseId, doc.caseId)),
      db.select({ subject: casesTable.subjectName }).from(casesTable).where(eq(casesTable.id, doc.caseId)),
    ]);
    const familyNames = family.map((f) => f.name);
    // Without the AI service the keyword rules still run, and whatever they cannot place is listed.
    const classifier = opts.classifier ?? (aiConfigured() ? modelClassifier({ subject: c?.subject, familyNames }) : async () => []);
    const { results } = await mapAllRows(todo.map((r) => ({ no: r.rowNo!, page: r.page, date: r.dateText, ref: r.ref, particulars: r.particulars, debit: r.debit, credit: r.credit })), classifier, familyNames);
    await db.transaction(async (tx) => {
      for (const r of todo) {
        const m = results.get(r.rowNo!)!;
        const reason = m.category ? `${m.by === "rule" ? "Rule-based suggestion" : "AI suggestion"}: ${m.reason}` : m.reason;
        r.suggestedCategory = m.category;
        r.suggestedParty = m.party;
        r.suggestionReason = reason;
        // A person with read-only access sees the mapping in the answer; nothing is stored for them.
        if (opts.persist === false) continue;
        await tx.update(statementRowsTable).set({ suggestedCategory: m.category, suggestedParty: m.party, suggestionReason: reason }).where(eq(statementRowsTable.id, r.id));
        if (m.category && r.transactionId != null) {
          await tx
            .update(transactionsTable)
            .set({ suggestedCategory: m.category, suggestionReason: reason, classificationStatus: "suggested" })
            .where(and(eq(transactionsTable.id, r.transactionId), inArray(transactionsTable.classificationStatus, ["unclassified", "suggested"])));
        }
      }
    });
  }
  const unmapped = rows.filter((r) => !r.suggestedCategory);
  const byRule = rows.filter((r) => r.suggestedCategory && r.suggestionReason?.startsWith("Rule-based")).length;
  const coverage: Coverage = { total: rows.length, mapped: rows.length - unmapped.length, byModel: rows.length - unmapped.length - byRule, byRule, unmapped: unmapped.map((r) => r.rowNo!) };
  const built = mappingTables(
    rows.map((r) => ({ no: r.rowNo!, page: r.page, date: r.dateText, ref: r.ref, particulars: r.particulars, debit: r.debit, credit: r.credit, category: r.suggestedCategory, party: r.suggestedParty, reason: r.suggestionReason?.replace(/^(AI|Rule-based) suggestion: /, "") ?? null, needsCheck: needsReview(r) })),
  );
  return {
    documentId: doc.id,
    document: doc.name,
    coverage,
    tables: built.tables,
    byHead: built.byHead,
    unmappedRows: unmapped.map((r) => ({ rowNo: r.rowNo!, page: r.page, date: r.dateText, particulars: r.particulars, debit: r.debit, credit: r.credit, reason: r.suggestionReason })),
  };
}

/* ───────────────────────── Corrections ───────────────────────── */

export type RowValues = { date: string; ref: string; particulars: string; debit: number | null; credit: number | null; balance: number | null };
const cleanAmount = (n: number | null | undefined) => (n == null || !Number.isFinite(n) || n === 0 ? null : round2(n));

/** Values of a row a person may change, taken from a request body (only the keys present). */
export function pickValues(body: Partial<Record<keyof RowValues, unknown>>): Partial<RowValues> {
  const out: Partial<RowValues> = {};
  if (typeof body.date === "string") out.date = body.date.trim();
  if (typeof body.ref === "string") out.ref = body.ref.trim();
  if (typeof body.particulars === "string") out.particulars = body.particulars.replace(/\s+/g, " ").trim();
  if ("debit" in body) out.debit = cleanAmount(body.debit as number | null);
  if ("credit" in body) out.credit = cleanAmount(body.credit as number | null);
  if ("balance" in body) out.balance = body.balance == null ? null : round2(Number(body.balance));
  return out;
}

/** Applies a person's correction to a row; the values as read stay in the original-value columns. */
export async function correctRow(row: DbRow, patch: Partial<RowValues>, reason: string): Promise<{ row: DbRow; changed: { previous: Partial<RowValues>; next: Partial<RowValues> }; transactionUpdated: boolean }> {
  const before: RowValues = { date: row.dateText, ref: row.ref, particulars: row.particulars, debit: row.debit, credit: row.credit, balance: row.balance };
  const previous: Partial<RowValues> = {};
  const next: Partial<RowValues> = {};
  for (const k of Object.keys(patch) as (keyof RowValues)[]) {
    if (patch[k] !== before[k]) {
      (previous as Record<string, unknown>)[k] = before[k];
      (next as Record<string, unknown>)[k] = patch[k];
    }
  }
  const after = { ...before, ...next };
  const [u] = await db
    .update(statementRowsTable)
    .set({ dateText: after.date, txnDate: row.kind === "txn" ? parseDate(after.date) : null, ref: after.ref, particulars: after.particulars, debit: after.debit, credit: after.credit, balance: after.balance, isEdited: true, isConfirmed: true, editReason: reason })
    .where(eq(statementRowsTable.id, row.id))
    .returning();
  // A row already sent to Transactions: the same correction is applied there, original values untouched.
  let transactionUpdated = false;
  if (row.transactionId != null && Object.keys(next).length) {
    const txnDate = parseDate(after.date);
    const set = { description: after.particulars || "(no narration)", referenceNumber: after.ref || null, debit: after.debit ?? 0, credit: after.credit ?? 0, balance: after.balance, isEdited: true, ...(txnDate ? { txnDate, financialYear: financialYearOf(txnDate) } : {}) };
    const done = await db.update(transactionsTable).set(set).where(eq(transactionsTable.id, row.transactionId)).returning({ id: transactionsTable.id });
    transactionUpdated = done.length > 0;
  }
  return { row: u!, changed: { previous, next }, transactionUpdated };
}

/** Adds a row a person found on the page that no reader saw. It takes the next free row number, so existing row references stay valid. */
export async function addRow(doc: DocRow, after: DbRow | null, page: number, values: RowValues, reason: string): Promise<DbRow> {
  return db.transaction(async (tx) => {
    const seq = after ? after.seq + 1 : 1;
    await tx.update(statementRowsTable).set({ seq: sql`${statementRowsTable.seq} + 1` }).where(and(eq(statementRowsTable.documentId, doc.id), gte(statementRowsTable.seq, seq)));
    const [{ max } = { max: 0 }] = await tx.select({ max: sql<number>`coalesce(max(${statementRowsTable.rowNo}), 0)::int` }).from(statementRowsTable).where(eq(statementRowsTable.documentId, doc.id));
    const [row] = await tx
      .insert(statementRowsTable)
      .values({
        caseId: doc.caseId,
        documentId: doc.id,
        page,
        seq,
        rowNo: max + 1,
        kind: "txn",
        dateText: values.date,
        txnDate: parseDate(values.date),
        ref: values.ref,
        particulars: values.particulars,
        debit: values.debit,
        credit: values.credit,
        balance: values.balance,
        check: "unchecked",
        reader: "user",
        isAdded: true,
        isConfirmed: true,
        editReason: reason,
      })
      .returning();
    return row!;
  });
}

export function serializeRow(r: DbRow) {
  const { caseId: _c, createdAt: _t, ...rest } = r;
  return { ...rest, needsReview: !r.isRemoved && r.kind === "txn" && needsReview(r) };
}

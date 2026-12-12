import { Router, type IRouter, type Request, type Response } from "express";
import { eq } from "drizzle-orm";
import { db, bankAccountsTable, documentsTable, statementRowsTable } from "@workspace/db";
import { AddStatementRowBody, MapStatementRowsBody, SendStatementRowsBody, UpdateStatementRowBody } from "@workspace/api-zod";
import { intParam, loadCase, type Need } from "../lib/access";
import { audit } from "../lib/audit";
import { addRow, correctRow, loadStatementRows, loadTally, pickValues, recomputeTally, runStatementMapping, sendRowsToAccount, serializeRow, type DbTally } from "../lib/statementStore";

const router: IRouter = Router();

const serializeTally = (t: DbTally) => {
  const { id: _i, caseId: _c, documentId: _d, separatePages: _s, ...rest } = t;
  return rest;
};

const isReading = (d: { indexStatus: string }) => d.indexStatus === "queued" || d.indexStatus === "processing";

/** Loads a live document and checks access to its case. Sends the error response and returns null on failure. */
async function loadDocument(req: Request, res: Response, documentId: number, need: Need) {
  const [d] = Number.isFinite(documentId) ? await db.select().from(documentsTable).where(eq(documentsTable.id, documentId)) : [];
  if (!d || d.isArchived) {
    res.status(404).json({ error: "Document not found" });
    return null;
  }
  const ctx = await loadCase(req, res, d.caseId, need);
  if (!ctx) return null;
  if (need !== "read" && isReading(d)) {
    res.status(409).json({ error: "This document is being read right now. Try again when reading has finished." });
    return null;
  }
  return { d, ctx };
}

/** Rows read from a statement document and the result of the balance check, for the review screen. */
router.get("/documents/:documentId/statement", async (req, res): Promise<void> => {
  const found = await loadDocument(req, res, intParam(req, "documentId"), "read");
  if (!found) return;
  const { d } = found;
  const [rows, tally] = await Promise.all([loadStatementRows(d.id), loadTally(d.id)]);
  const isPdf = d.contentType === "application/pdf" || d.name.toLowerCase().endsWith(".pdf");
  res.json({
    documentId: d.id,
    caseId: d.caseId,
    name: d.name,
    pageCount: rows.reduce((m, r) => Math.max(m, r.page), Math.max(d.indexedPages, 0)),
    hasPageImages: isPdf || d.contentType.startsWith("image/"),
    reading: isReading(d),
    readError: d.indexStatus === "failed" ? d.indexError : null,
    tally: tally ? serializeTally(tally) : null,
    rows: rows.map(serializeRow),
  });
});

/** A row printed on the page that no reader saw. */
router.post("/documents/:documentId/statement/rows", async (req, res): Promise<void> => {
  const found = await loadDocument(req, res, intParam(req, "documentId"), "edit");
  if (!found) return;
  const { d, ctx } = found;
  const parsed = AddStatementRowBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const b = parsed.data;
  if (!(await loadTally(d.id))) {
    res.status(400).json({ error: "No statement rows were read from this document." });
    return;
  }
  const values = { date: "", ref: "", particulars: "", debit: null, credit: null, balance: null, ...pickValues(b) };
  if ((values.debit ?? 0) < 0 || (values.credit ?? 0) < 0) {
    res.status(400).json({ error: "Enter debit and credit amounts without a minus sign." });
    return;
  }
  if (!values.debit && !values.credit) {
    res.status(400).json({ error: "Enter the debit or the credit amount of the row." });
    return;
  }
  if (values.debit && values.credit) {
    res.status(400).json({ error: "A row has either a debit or a credit, not both." });
    return;
  }
  let after = null;
  if (b.afterRowId != null) {
    [after] = await db.select().from(statementRowsTable).where(eq(statementRowsTable.id, b.afterRowId));
    if (!after || after.documentId !== d.id) {
      res.status(400).json({ error: "The row to insert after was not found in this document." });
      return;
    }
  }
  const row = await addRow(d, after ?? null, b.page, values, b.reason.trim());
  const tally = await recomputeTally(d.id);
  await audit(req, {
    caseId: ctx.c.id,
    caseTitle: ctx.c.title,
    action: "statement_row.added",
    entityType: "statement_row",
    entityId: row.id,
    summary: `Added row ${row.rowNo} on page ${row.page} of "${d.name}" by hand: ${b.reason.trim().slice(0, 160)}`,
    next: values,
  });
  const [fresh] = await db.select().from(statementRowsTable).where(eq(statementRowsTable.id, row.id));
  res.status(201).json({ row: serializeRow(fresh!), tally: serializeTally(tally!), notice: null });
});

/** Correct, confirm, remove or restore one row. Values as read are never overwritten. */
router.patch("/statement-rows/:rowId", async (req, res): Promise<void> => {
  const rowId = intParam(req, "rowId");
  const [row] = Number.isFinite(rowId) ? await db.select().from(statementRowsTable).where(eq(statementRowsTable.id, rowId)) : [];
  if (!row) {
    res.status(404).json({ error: "Row not found" });
    return;
  }
  const found = await loadDocument(req, res, row.documentId, "edit");
  if (!found) return;
  const { d, ctx } = found;
  const parsed = UpdateStatementRowBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const b = parsed.data;
  const reason = b.reason?.trim() ?? "";
  const patch = pickValues(b);
  const label = `row ${row.rowNo ?? "(summary line)"} on page ${row.page} of "${d.name}"`;
  const base = { caseId: ctx.c.id, caseTitle: ctx.c.title, entityType: "statement_row", entityId: row.id };
  let notice: string | null = null;

  if (b.removed !== undefined) {
    if (reason.length < 3) {
      res.status(400).json({ error: "State the reason for removing or restoring this row." });
      return;
    }
    if (b.removed !== row.isRemoved) {
      await db.update(statementRowsTable).set({ isRemoved: b.removed, editReason: reason }).where(eq(statementRowsTable.id, row.id));
      await audit(req, { ...base, action: b.removed ? "statement_row.removed" : "statement_row.restored", summary: `${b.removed ? "Removed" : "Restored"} ${label}: ${reason.slice(0, 160)}`, previous: { isRemoved: row.isRemoved }, next: { isRemoved: b.removed } });
      if (b.removed && row.transactionId != null) notice = "This row was already sent to Transactions. The entry there was not deleted; remove or correct it in Transactions if it should not be counted.";
    }
  } else if (Object.keys(patch).length) {
    if (row.isRemoved) {
      res.status(400).json({ error: "Restore this row before correcting it." });
      return;
    }
    if (reason.length < 3) {
      res.status(400).json({ error: "State the reason for the correction (for example: checked against the original page)." });
      return;
    }
    const merged = { debit: row.debit, credit: row.credit, ...patch };
    if ((merged.debit ?? 0) < 0 || (merged.credit ?? 0) < 0) {
      res.status(400).json({ error: "Enter debit and credit amounts without a minus sign." });
      return;
    }
    if (row.kind === "txn" && merged.debit && merged.credit) {
      res.status(400).json({ error: "A row has either a debit or a credit, not both." });
      return;
    }
    const done = await correctRow(row, patch, reason);
    if (Object.keys(done.changed.next).length) {
      await audit(req, { ...base, action: "statement_row.corrected", summary: `Corrected ${label}: ${reason.slice(0, 160)}`, previous: done.changed.previous, next: done.changed.next });
      if (done.transactionUpdated) {
        await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "transaction.corrected", entityType: "transaction", entityId: row.transactionId, summary: `Corrected from the statement review of "${d.name}" (row ${row.rowNo}): ${reason.slice(0, 160)}`, previous: done.changed.previous, next: done.changed.next });
        notice = "The same correction was applied to the entry already sent to Transactions.";
      }
    } else {
      await audit(req, { ...base, action: "statement_row.confirmed", summary: `Confirmed ${label} against the original: ${reason.slice(0, 160)}` });
    }
  } else if (b.confirmed !== undefined) {
    if (b.confirmed !== row.isConfirmed) {
      await db.update(statementRowsTable).set({ isConfirmed: b.confirmed }).where(eq(statementRowsTable.id, row.id));
      await audit(req, { ...base, action: b.confirmed ? "statement_row.confirmed" : "statement_row.unconfirmed", summary: `${b.confirmed ? "Confirmed" : "Marked for checking again:"} ${label}${b.confirmed ? " as read correctly" : ""}` });
    }
  } else {
    res.status(400).json({ error: "Nothing to change." });
    return;
  }
  const tally = await recomputeTally(d.id);
  const [fresh] = await db.select().from(statementRowsTable).where(eq(statementRowsTable.id, row.id));
  if (!tally) {
    res.status(400).json({ error: "No statement rows were read from this document." });
    return;
  }
  res.json({ row: serializeRow(fresh!), tally: serializeTally(tally), notice });
});

/** Sends the rows to a bank account's transactions; safe to repeat (rows already sent and duplicates are skipped). */
router.post("/documents/:documentId/statement/send", async (req, res): Promise<void> => {
  const found = await loadDocument(req, res, intParam(req, "documentId"), "edit");
  if (!found) return;
  const { d, ctx } = found;
  const parsed = SendStatementRowsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [account] = await db.select().from(bankAccountsTable).where(eq(bankAccountsTable.id, parsed.data.bankAccountId));
  if (!account || account.caseId !== d.caseId) {
    res.status(400).json({ error: "Bank account not found in this case" });
    return;
  }
  res.json(await sendRowsToAccount(d, account, ctx.user, ctx.c.title));
});

/** Suggests a head for every row; code checks that no row was skipped. */
router.post("/documents/:documentId/statement/map", async (req, res): Promise<void> => {
  const found = await loadDocument(req, res, intParam(req, "documentId"), "edit");
  if (!found) return;
  const { d, ctx } = found;
  const parsed = MapStatementRowsBody.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  try {
    const run = await runStatementMapping(d, { remap: parsed.data.remap === true });
    await audit(req, {
      caseId: ctx.c.id,
      caseTitle: ctx.c.title,
      action: "statement.mapped",
      entityType: "document",
      entityId: d.id,
      summary: `Mapped the rows of "${d.name}" to heads: ${run.coverage.mapped} of ${run.coverage.total} rows have a suggested head, ${run.coverage.unmapped.length} could not be mapped`,
    });
    res.json({ total: run.coverage.total, mapped: run.coverage.mapped, byModel: run.coverage.byModel, byRule: run.coverage.byRule, unmappedRows: run.unmappedRows, byHead: run.byHead });
  } catch (err) {
    req.log.error({ err, documentId: d.id }, "Statement mapping failed");
    res.status(502).json({ error: "The rows could not be mapped. Please try again." });
  }
});

export default router;

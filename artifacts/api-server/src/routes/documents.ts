import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, bankAccountsTable, documentsTable, transactionsTable } from "@workspace/db";
import { CreateDocumentBody, UpdateDocumentBody, ListDocumentsQueryParams } from "@workspace/api-zod";
import { intParam, loadCase } from "../lib/access";
import { audit, diff } from "../lib/audit";
import { serializeDocs } from "../lib/serialize";
import { ObjectNotFoundError, ObjectStorageService } from "../lib/objectStorage";
import { queueDocumentIndex, willRead } from "../lib/documentIndex";
import { loadTally, withStatements } from "../lib/statementStore";
import { renderPdfPage } from "../lib/documentExtract";
import { deleteDocumentChunks, weaviateConfigured } from "../lib/weaviate";

const router: IRouter = Router();
const storage = new ObjectStorageService();

async function allDocs(caseId: number) {
  return db.select().from(documentsTable).where(eq(documentsTable.caseId, caseId));
}

// Small in-memory cache of rendered pages (documents are immutable; new versions get new ids).
const pageCache = new Map<string, Buffer>();

/** Image of one page of a document, so the assistant's answers can show the page they relied on. */
router.get("/documents/:documentId/pages/:page/image", async (req, res): Promise<void> => {
  const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, intParam(req, "documentId")));
  if (!d) { res.status(404).json({ error: "Document not found" }); return; }
  const ctx = await loadCase(req, res, d.caseId, "read");
  if (!ctx) return;
  const page = intParam(req, "page");
  const isPdf = d.contentType === "application/pdf" || d.name.toLowerCase().endsWith(".pdf");
  const isImage = d.contentType.startsWith("image/");
  if (!page || page < 1 || (!isPdf && !isImage)) { res.status(415).json({ error: "No page image for this document type" }); return; }
  try {
    const key = `${d.id}:${page}`;
    let img = pageCache.get(key);
    if (!img) {
      const [buf] = await (await storage.getObjectEntityFile(d.objectPath)).download();
      if (isImage) { res.setHeader("Content-Type", d.contentType); res.setHeader("Cache-Control", "private, max-age=3600"); res.send(buf); return; }
      img = await renderPdfPage(buf, page);
      pageCache.set(key, img);
      if (pageCache.size > 60) pageCache.delete(pageCache.keys().next().value!);
    }
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.send(img);
  } catch (err) {
    if (err instanceof ObjectNotFoundError) { res.status(404).json({ error: "File not found" }); return; }
    req.log.error({ err }, "Page render failed");
    res.status(500).json({ error: "Could not render the page" });
  }
});

router.get("/cases/:caseId/documents", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const q = ListDocumentsQueryParams.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: q.error.message });
    return;
  }
  const conds: SQL[] = [eq(documentsTable.caseId, ctx.c.id), eq(documentsTable.isArchived, false)];
  if (q.data.category) conds.push(eq(documentsTable.category, q.data.category));
  if (q.data.search) conds.push(or(ilike(documentsTable.name, `%${q.data.search}%`), ilike(documentsTable.description, `%${q.data.search}%`))!);
  const rows = await db.select().from(documentsTable).where(and(...conds)).orderBy(desc(documentsTable.createdAt));
  res.json(await withStatements(serializeDocs(rows, await allDocs(ctx.c.id))));
});

router.post("/cases/:caseId/documents", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx) return;
  const parsed = CreateDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const { importToAccountId, ...b } = parsed.data;
  if (importToAccountId != null) {
    const [account] = await db.select({ caseId: bankAccountsTable.caseId }).from(bankAccountsTable).where(eq(bankAccountsTable.id, importToAccountId));
    if (!account || account.caseId !== ctx.c.id) {
      res.status(400).json({ error: "Bank account not found in this case" });
      return;
    }
  }
  if (!b.objectPath.startsWith("/objects/")) {
    res.status(400).json({ error: "Invalid storage path" });
    return;
  }
  try {
    await storage.getObjectEntityFile(b.objectPath);
  } catch (err) {
    if (err instanceof ObjectNotFoundError) {
      res.status(400).json({ error: "The uploaded file was not found in storage. Upload it again." });
      return;
    }
    throw err;
  }
  const [taken] = await db.select({ id: documentsTable.id, caseId: documentsTable.caseId }).from(documentsTable).where(eq(documentsTable.objectPath, b.objectPath));
  if (taken) {
    res.status(409).json({ error: "This stored file is already registered" });
    return;
  }
  let version = 1;
  if (b.previousVersionId) {
    const [prev] = await db.select().from(documentsTable).where(eq(documentsTable.id, b.previousVersionId));
    if (!prev || prev.caseId !== ctx.c.id) {
      res.status(400).json({ error: "Previous version not found in this case" });
      return;
    }
    version = prev.version + 1;
    // The earlier version is preserved (archived), never deleted.
    await db.update(documentsTable).set({ isArchived: true }).where(eq(documentsTable.id, prev.id));
    removeChunks(req, ctx.c.id, prev.id);
  }
  const [d] = await db
    .insert(documentsTable)
    .values({ ...b, sha256: b.sha256.toLowerCase(), caseId: ctx.c.id, version, uploadedBy: ctx.user.displayName, importAccountId: importToAccountId ?? null, indexStatus: "not_indexed" })
    .returning();
  // Reading (text, statement rows, scanned pages) and search indexing run in the background.
  const queued = willRead(d!) && (await queueDocumentIndex(d!.id, ctx.user));
  const all = await allDocs(ctx.c.id);
  const [ser] = await withStatements(serializeDocs([{ ...d!, indexStatus: queued ? "queued" : d!.indexStatus }], all));
  await audit(req, {
    caseId: ctx.c.id,
    caseTitle: ctx.c.title,
    action: b.previousVersionId ? "document.new_version" : "document.uploaded",
    entityType: "document",
    entityId: d!.id,
    summary: `Uploaded "${d!.name}" (v${version}, SHA-256 ${d!.sha256.slice(0, 12)}…)${ser!.isDuplicate ? " — identical file already exists in this case" : ""}`,
    next: { name: d!.name, category: d!.category, sha256: d!.sha256, sizeBytes: d!.sizeBytes },
  });
  res.status(201).json(ser);
});

router.patch("/documents/:documentId", async (req, res): Promise<void> => {
  const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, intParam(req, "documentId")));
  if (!d) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const ctx = await loadCase(req, res, d.caseId, "edit");
  if (!ctx) return;
  const parsed = UpdateDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [u] = await db.update(documentsTable).set(parsed.data).where(eq(documentsTable.id, d.id)).returning();
  // Keep the reverse link on transactions in sync.
  if (parsed.data.transactionIds) {
    const before = new Set(d.transactionIds);
    const after = new Set(parsed.data.transactionIds);
    const txns = await db.select().from(transactionsTable).where(eq(transactionsTable.caseId, d.caseId));
    for (const t of txns) {
      const has = t.documentIds.includes(d.id);
      if (after.has(t.id) && !has) await db.update(transactionsTable).set({ documentIds: [...t.documentIds, d.id] }).where(eq(transactionsTable.id, t.id));
      if (!after.has(t.id) && before.has(t.id) && has) await db.update(transactionsTable).set({ documentIds: t.documentIds.filter((x) => x !== d.id) }).where(eq(transactionsTable.id, t.id));
    }
  }
  const dd = diff(d as unknown as Record<string, unknown>, parsed.data);
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "document.updated", entityType: "document", entityId: d.id, summary: `Updated "${d.name}"`, previous: dd.previous, next: dd.next });
  // A document re-filed as a bank statement is read for its rows when it was not read before.
  if (parsed.data.category === "bank_statement" && d.category !== "bank_statement" && u!.indexStatus === "not_indexed") await queueDocumentIndex(d.id, ctx.user);
  const [now] = await db.select().from(documentsTable).where(eq(documentsTable.id, d.id));
  res.json((await withStatements(serializeDocs([now!], await allDocs(ctx.c.id))))[0]);
});

/**
 * Deletes a document for good, with its earlier versions: the stored file, its search passages
 * (Weaviate), statement rows and tally, rows sent from it to bank accounts (and matches using them),
 * and every reference to it. Only the audit trail keeps a line saying it was deleted.
 */
router.delete("/documents/:documentId", async (req, res): Promise<void> => {
  const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, intParam(req, "documentId")));
  if (!d) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const ctx = await loadCase(req, res, d.caseId, "edit");
  if (!ctx) return;
  // The document and all its earlier versions.
  const all = await db.select().from(documentsTable).where(eq(documentsTable.caseId, ctx.c.id));
  const chain = [d];
  for (let p = d.previousVersionId; p; ) {
    const prev = all.find((x) => x.id === p);
    if (!prev || chain.includes(prev)) break;
    chain.push(prev);
    p = prev.previousVersionId;
  }
  if (chain.some((x) => x.indexStatus === "queued" || x.indexStatus === "processing")) {
    res.status(409).json({ error: "This document is still being read. Please delete it after reading finishes." });
    return;
  }
  const ids = chain.map((x) => x.id);
  const idList = sql.join(ids.map((x) => sql`${x}`), sql`, `);
  const without = (col: string) =>
    sql.raw(`coalesce((select jsonb_agg(e) from jsonb_array_elements(${col}) e where (e #>> '{}') not in (${ids.map((x) => `'${x}'`).join(",")})), '[]'::jsonb)`);
  const has = (col: string) => sql.raw(`${col} ?| array[${ids.map((x) => `'${x}'`).join(",")}] or ${col} @> any(array[${ids.map((x) => `'[${x}]'::jsonb`).join(",")}])`);
  let removedTx = 0;
  await db.transaction(async (tx) => {
    // Rows that were sent from this statement into bank accounts, and the matches built on them.
    const sent = await tx.execute(sql`delete from transactions where case_id = ${ctx.c.id} and source_document_id in (${idList}) returning id`);
    const txIds = (sent.rows as { id: number }[]).map((r) => r.id);
    removedTx = txIds.length;
    if (txIds.length) {
      const arr = sql.raw(`array[${txIds.map((x) => `'[${x}]'::jsonb`).join(",")}]`);
      await tx.execute(sql`delete from transaction_matches where case_id = ${ctx.c.id} and (source_ids @> any(${arr}) or target_ids @> any(${arr}))`);
    }
    await tx.execute(sql`delete from statement_rows where document_id in (${idList})`);
    await tx.execute(sql`delete from statement_tallies where document_id in (${idList})`);
    await tx.execute(sql`delete from bank_statements where case_id = ${ctx.c.id} and document_id in (${idList})`);
    await tx.execute(sql`update tax_declarations set document_id = null where case_id = ${ctx.c.id} and document_id in (${idList})`);
    for (const [table, col] of [["assets", "document_ids"], ["liabilities", "document_ids"], ["ledger_entries", "document_ids"], ["transactions", "document_ids"], ["investigation_queries", "related_document_ids"]] as const) {
      await tx.execute(sql`update ${sql.raw(table)} set ${sql.raw(col)} = ${without(col)} where case_id = ${ctx.c.id} and (${has(col)})`);
    }
    await tx.execute(sql`update query_responses set document_ids = ${without("document_ids")} where ${has("document_ids")}`);
    await tx.execute(sql`delete from documents where id in (${idList})`);
  });
  for (const x of chain) {
    for (const k of [...pageCache.keys()]) if (k.startsWith(`${x.id}:`)) pageCache.delete(k);
    removeChunks(req, ctx.c.id, x.id);
    // The file is removed unless another document still points at the same stored file.
    const [other] = await db.select({ id: documentsTable.id }).from(documentsTable).where(eq(documentsTable.objectPath, x.objectPath)).limit(1);
    if (!other) await storage.deleteObjectEntity(x.objectPath).catch((err) => req.log.error({ err, documentId: x.id }, "Failed to delete the stored file"));
  }
  await audit(req, {
    caseId: ctx.c.id,
    caseTitle: ctx.c.title,
    action: "document.deleted",
    entityType: "document",
    entityId: d.id,
    summary: `Deleted "${d.name}" permanently${chain.length > 1 ? ` with ${chain.length - 1} earlier version(s)` : ""}${removedTx ? `, and ${removedTx} account row(s) taken from it` : ""}`,
  });
  res.sendStatus(204);
});

router.post("/documents/:documentId/reindex", async (req, res): Promise<void> => {
  const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, intParam(req, "documentId")));
  if (!d || d.isArchived) {
    res.status(404).json({ error: "Document not found" });
    return;
  }
  const ctx = await loadCase(req, res, d.caseId, "edit");
  if (!ctx) return;
  if (d.indexStatus === "queued" || d.indexStatus === "processing") {
    res.status(409).json({ error: "This document is already being read." });
    return;
  }
  if (!willRead(d)) {
    res.status(503).json({ error: "Document search is not configured, and this document is not a bank statement or spreadsheet, so there is nothing to read from it. To read it as a statement, set its category to Bank statement." });
    return;
  }
  // A new reading replaces the stored rows, including corrections made by hand.
  const prior = await loadTally(d.id);
  await queueDocumentIndex(d.id, ctx.user);
  await audit(req, {
    caseId: ctx.c.id,
    caseTitle: ctx.c.title,
    action: "document.reindexed",
    entityType: "document",
    entityId: d.id,
    summary: `Read "${d.name}" again${prior?.editedRows ? `; ${prior.editedRows} row correction(s) made by hand were replaced by the new reading` : ""}`,
  });
  const [u] = await db.select().from(documentsTable).where(eq(documentsTable.id, d.id));
  res.status(202).json((await withStatements(serializeDocs([u!], await allDocs(ctx.c.id))))[0]);
});

/** Archived documents must not surface in search; removal runs in the background. */
function removeChunks(req: { log: { error: (o: object, m: string) => void } }, caseId: number, documentId: number) {
  if (!weaviateConfigured()) return;
  deleteDocumentChunks(caseId, documentId).catch((err) => req.log.error({ err, documentId }, "Failed to remove document passages from search"));
}

export default router;

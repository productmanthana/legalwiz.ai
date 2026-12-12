import { eq, inArray } from "drizzle-orm";
import { db, bankAccountsTable, casesTable, documentsTable } from "@workspace/db";
import { logger } from "./logger";
import type { Actor } from "./audit";
import { ObjectStorageService } from "./objectStorage";
import { extractDocument, type ExtractedPage } from "./documentExtract";
import { saveStatement, sendRowsToAccount } from "./statementStore";
import { replaceDocumentChunks, weaviateConfigured, type ChunkInput } from "./weaviate";

const storage = new ObjectStorageService();
const running = new Set<number>();

const CHUNK_CHARS = 1500;
const OVERLAP_CHARS = 200;

/** Splits page text into overlapping chunks, preferring paragraph/line boundaries. */
export function chunkText(text: string, size = CHUNK_CHARS, overlap = OVERLAP_CHARS): string[] {
  const clean = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  if (clean.length <= size) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(window.lastIndexOf("\n\n"), window.lastIndexOf("\n"), window.lastIndexOf(". "));
      if (cut > size * 0.5) end = start + cut + 1;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = end - overlap;
  }
  return chunks.filter(Boolean);
}

function methodOf(pages: ExtractedPage[]): "text" | "vision" | "mixed" {
  const vision = pages.filter((p) => p.method !== "text").length;
  if (vision === 0) return "text";
  return pages.every((p) => p.method === "vision") ? "vision" : "mixed";
}

type DocRow = typeof documentsTable.$inferSelect;

/**
 * Is this document read in the background? Always when document search is configured. Without it,
 * only documents that can hold statement rows are read (their rows are stored in the database):
 * bank statements, files uploaded for import into an account, and spreadsheets / CSV files.
 */
export function willRead(d: Pick<DocRow, "name" | "contentType" | "category" | "importAccountId">): boolean {
  if (weaviateConfigured()) return true;
  if (d.category === "bank_statement" || d.importAccountId != null) return true;
  return /\.(xlsx|xls|ods|csv|tsv)$/i.test(d.name) || /csv|spreadsheet|ms-excel/i.test(d.contentType);
}

/** Marks a document queued and reads it in the background. Never throws. `actor` is the person whose upload or request started it. */
export async function queueDocumentIndex(documentId: number, actor: Actor = null): Promise<boolean> {
  const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, documentId));
  if (!d || !willRead(d)) return false;
  await db.update(documentsTable).set({ indexStatus: "queued", indexError: null }).where(eq(documentsTable.id, documentId));
  void indexDocument(documentId, actor);
  return true;
}

/**
 * Reading runs inside the server process, so a restart or a new release stops it midway and the
 * document would stay "Reading…" for good. At start-up every document left queued or being read
 * is read again from the beginning (re-reading replaces any partial result).
 */
export async function resumeInterruptedReads(): Promise<number> {
  const stuck = await db.select({ id: documentsTable.id, importAccountId: documentsTable.importAccountId }).from(documentsTable).where(inArray(documentsTable.indexStatus, ["queued", "processing"]));
  for (const d of stuck) {
    logger.info({ documentId: d.id }, "Resuming a document reading that was interrupted by a restart");
    await queueDocumentIndex(d.id, null);
  }
  return stuck.length;
}

async function indexDocument(documentId: number, actor: Actor): Promise<void> {
  if (running.has(documentId)) return;
  running.add(documentId);
  const set = (v: Partial<typeof documentsTable.$inferInsert>) => db.update(documentsTable).set(v).where(eq(documentsTable.id, documentId));
  try {
    const [d] = await db.select().from(documentsTable).where(eq(documentsTable.id, documentId));
    if (!d) return;
    await set({ indexStatus: "processing", indexError: null, indexProgress: null });
    const [buf] = await (await storage.getObjectEntityFile(d.objectPath)).download();
    // A file uploaded for import into an account is a statement whatever category it was given.
    const category = d.importAccountId != null ? "bank_statement" : d.category;
    // Progress notes are written as they come; a failed write only loses the note.
    const progress = (note: string) => {
      logger.info({ documentId, note }, "Document reading progress");
      void set({ indexProgress: note }).catch(() => {});
    };
    const { kind, pages, warnings, statement } = await extractDocument(buf, d.name, d.contentType, category, progress);

    const chunks: ChunkInput[] = [];
    for (const p of pages) {
      chunkText(p.text).forEach((content, i) =>
        chunks.push({ documentId: d.id, documentName: d.name, category: d.category, pageNumber: p.pageNumber, chunkIndex: i, method: p.method, content }),
      );
    }
    if (chunks.length === 0 && !statement) throw new Error(warnings[0] ?? "No readable text was found in this document.");
    // Statement rows go to the database first: answers, totals and imports read them from there.
    await saveStatement(d.caseId, d.id, statement);
    const searchable = weaviateConfigured();
    if (searchable) await replaceDocumentChunks(d.caseId, d.id, chunks);
    const notes = [...warnings];
    if (!statement && category === "bank_statement") notes.push("No statement table could be read from this document, so there are no rows to check or import.");
    if (!searchable) notes.push("Document search is not configured: the statement rows were read and stored, but the remaining text of this document is not searchable.");
    // Rows go to the chosen account before the document is reported as read, so nobody sees a
    // finished statement with nothing sent, and a manual send cannot run alongside this one.
    if (statement && d.importAccountId != null) await autoSend(d, actor);
    await set({
      indexStatus: "indexed",
      indexProgress: null,
      indexMethod: methodOf(pages),
      indexedPages: (statement?.rows ?? []).reduce((m, r) => Math.max(m, r.page), pages.length),
      visionPages: pages.filter((p) => p.method !== "text").length,
      indexedChunks: searchable ? chunks.length : 0,
      indexError: notes.length ? notes.join(" ") : null,
      indexedAt: new Date(),
    });
    logger.info({ documentId, kind, pages: pages.length, chunks: chunks.length, rows: statement?.tally.rowCount ?? 0, tally: statement?.tally.status ?? null }, "Document read");
  } catch (err) {
    logger.error({ err, documentId }, "Document reading failed");
    await set({ indexStatus: "failed", indexProgress: null, indexError: err instanceof Error ? err.message : String(err) }).catch(() => {});
  } finally {
    running.delete(documentId);
  }
}

/** Sends the rows of a statement uploaded from a bank account's import screen to that account. */
async function autoSend(d: DocRow, actor: Actor): Promise<void> {
  try {
    const [account] = await db.select().from(bankAccountsTable).where(eq(bankAccountsTable.id, d.importAccountId!));
    if (!account || account.caseId !== d.caseId) return;
    const [c] = await db.select({ title: casesTable.title }).from(casesTable).where(eq(casesTable.id, d.caseId));
    const r = await sendRowsToAccount(d, account, actor, c?.title ?? null);
    logger.info({ documentId: d.id, accountId: account.id, sent: r.sent, duplicates: r.duplicatesSkipped, skipped: r.skipped.length }, "Statement rows sent to account");
  } catch (err) {
    // The rows stay stored; they can be sent from the review screen.
    logger.error({ err, documentId: d.id }, "Sending statement rows to the account failed");
  }
}


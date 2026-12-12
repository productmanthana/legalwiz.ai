import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import { READER_A_MODEL, READER_B_MODEL, readPageImage, readPageStrip, readStripRowsSecond, secondReaderConfigured, visionConfigured, type StripRead } from "./vision";
import { cleanRow, joinStripRows, joinStripText, renderCheckedRows, type TxnRow } from "./statementRows";
import { checkChain, countBreaks, finalizeStatement, mergeReaders, type ChainResult, type CheckedRow, type ReadRow, type TallyData } from "./statementCheck";
import { readCsv, readPdfStatement, readWorkbook } from "./statementReaders";

const run = promisify(execFile);

/**
 * Turns an uploaded file into page-level text.
 *  - Plain text / CSV / spreadsheets / Word without images: text is read directly.
 *  - PDF: each page's text layer is used; pages that are scanned (no text) or carry
 *    images are rendered to PNG and read by the vision model.
 *  - Word with images and other office formats: converted to PDF (LibreOffice), then as PDF.
 *  - Image files: read by the vision model.
 */
export type PageMethod = "text" | "vision" | "mixed";
export type ExtractedPage = { pageNumber: number; text: string; method: PageMethod };
/** Rows of a statement document after the balance check, with the document's tally. */
export type StatementResult = { rows: CheckedRow[]; tally: TallyData };
/** `statement` is null when the document carries no statement rows. */
export type Extraction = { kind: FileKind; pages: ExtractedPage[]; warnings: string[]; statement: StatementResult | null };
export type FileKind = "text" | "spreadsheet" | "pdf" | "word" | "office" | "image" | "unsupported";

const TEXT_EXT = new Set(["txt", "text", "md", "csv", "tsv", "json", "log", "xml", "html", "htm"]);
const SHEET_EXT = new Set(["xlsx", "xls", "xlsm", "ods"]);
const OFFICE_EXT = new Set(["doc", "rtf", "odt", "ppt", "pptx", "odp"]);
const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

/** A page with fewer characters than this in its text layer is treated as scanned. */
const MIN_TEXT_CHARS = 40;
/** Embedded images smaller than this (px) are ignored — logos, rules, bullets. */
const MIN_IMAGE_W = 300;
const MIN_IMAGE_H = 200;
const MAX_VISION_PAGES = Number(process.env.MAX_VISION_PAGES_PER_DOCUMENT || 500);
const VISION_CONCURRENCY = 3;
/** Pages re-read with a hint when the running balance shows a gap on or just before them. */
const MAX_REREAD_PAGES = Number(process.env.MAX_STATEMENT_REREAD_PAGES || 12);
const STATEMENT_CATEGORY = "bank_statement";

export function detectKind(name: string, contentType: string, buf: Buffer): FileKind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const head = buf.subarray(0, 8);
  if (head.subarray(0, 4).toString("latin1") === "%PDF") return "pdf";
  if (head[0] === 0x89 && head.subarray(1, 4).toString("latin1") === "PNG") return "image";
  if (head[0] === 0xff && head[1] === 0xd8) return "image";
  if (head.subarray(0, 3).toString("latin1") === "GIF") return "image";
  if (head.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image";
  if (ext === "docx" || contentType.includes("wordprocessingml")) return "word";
  if (SHEET_EXT.has(ext) || contentType.includes("spreadsheet") || contentType.includes("ms-excel")) return "spreadsheet";
  if (OFFICE_EXT.has(ext)) return "office";
  if (TEXT_EXT.has(ext) || contentType.startsWith("text/")) return "text";
  // Unknown extension: accept it as text when it has no NUL bytes in the first 4 KB.
  if (!buf.subarray(0, 4096).includes(0)) return "text";
  return "unsupported";
}

/** Called while a long reading runs, with a short note of how far it has got. */
export type ProgressFn = (note: string) => void;

export async function extractDocument(buf: Buffer, name: string, contentType: string, category = "", onProgress: ProgressFn = () => {}): Promise<Extraction> {
  const kind = detectKind(name, contentType, buf);
  const warnings: string[] = [];
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const isStatement = category === STATEMENT_CATEGORY;
  switch (kind) {
    case "text": {
      const text = buf.toString("utf8");
      const page: ExtractedPage = { pageNumber: 1, text, method: "text" };
      let statement: StatementResult | null = null;
      if (ext === "csv" || ext === "tsv" || contentType.includes("csv")) {
        statement = codeStatement(readCsv(text), isStatement, {});
        if (statement) page.text = [headLines(text), renderCheckedRows(asRender(statement.rows))].join("\n\n");
      }
      return { kind, pages: [page], warnings, statement };
    }
    case "spreadsheet": {
      const pages = spreadsheetPages(buf);
      const { rows, sheets } = readWorkbook(buf);
      const statement = codeStatement(rows, isStatement, {
        resetAtPage: sheets > 1,
        warnings: sheets > 1 ? [`This workbook has ${sheets} sheets with statement rows; each sheet was checked on its own.`] : [],
      });
      if (statement) {
        for (const p of pages) {
          const own = statement.rows.filter((r) => r.page === p.pageNumber);
          if (own.length) p.text = [headLines(p.text), renderCheckedRows(asRender(own))].join("\n\n");
        }
      }
      return { kind, pages, warnings, statement };
    }
    case "pdf":
      return { kind, ...(await pdfPages(buf, warnings, category, onProgress)), warnings };
    case "image": {
      if (!visionConfigured()) throw new Error("Image files need the vision model, which is not configured (set OPENAI_API_KEY).");
      const mime = contentType.startsWith("image/") ? contentType : IMAGE_MIME[ext] ?? "image/png";
      const src: PageSource = { strips: async () => [{ img: buf, mime, label: "the whole page" }] };
      const stats = newStats();
      const read = await readStatementPage(src, 1, SCAN_PASSES[0]!, isStatement ? "both" : "ifRows", stats);
      const entries = new Map<number, PageEntry>([[1, { a: read.a, b: read.b }]]);
      const statement = await buildStatement(entries, src, stats, 1);
      const page: ExtractedPage = { pageNumber: 1, text: [read.text, statement ? renderCheckedRows(asRender(statement.rows)) : ""].filter(Boolean).join("\n\n"), method: "vision" };
      return { kind, pages: page.text ? [page] : [], warnings, statement };
    }
    case "word": {
      if (!(await wordHasImages(buf))) {
        const { value } = await mammoth.extractRawText({ buffer: buf });
        return { kind, pages: [{ pageNumber: 1, text: value, method: "text" }], warnings, statement: null };
      }
      const pdf = await convertToPdf(buf, "docx");
      if (pdf) return { kind, ...(await pdfPages(pdf, warnings, category, onProgress)), warnings };
      warnings.push("The document contains images but LibreOffice is not installed, so only its text was indexed.");
      const { value } = await mammoth.extractRawText({ buffer: buf });
      return { kind, pages: [{ pageNumber: 1, text: value, method: "text" }], warnings, statement: null };
    }
    case "office": {
      const pdf = await convertToPdf(buf, ext);
      if (!pdf) throw new Error("This format needs LibreOffice for conversion, which is not installed on the server.");
      return { kind, ...(await pdfPages(pdf, warnings, category, onProgress)), warnings };
    }
    default:
      throw new Error("Unsupported file type for indexing.");
  }
}

const asRender = (rows: CheckedRow[]) => rows.map((r) => ({ ...r, check: r.check ?? "unchecked" }));

/** The lines above a statement table (bank, holder, account number), kept as text beside the row table. */
const headLines = (text: string) => text.split("\n").slice(0, 30).join("\n").trim();

/**
 * Do rows read by code look like a bank statement? Always for documents filed as bank statements;
 * otherwise only with a running balance, or separate debit and credit columns in use.
 */
function looksLikeStatement(rows: ReadRow[], isStatement: boolean): boolean {
  const txns = rows.filter((r) => r.kind === "txn");
  if (!txns.length) return false;
  if (isStatement || txns.some((r) => r.balance != null)) return true;
  return txns.length >= 5 && txns.some((r) => r.debit != null) && txns.some((r) => r.credit != null);
}

function codeStatement(rows: ReadRow[], isStatement: boolean, opts: { resetAtPage?: boolean; warnings?: string[] }): StatementResult | null {
  if (!looksLikeStatement(rows, isStatement)) return null;
  return finalizeStatement(rows, { ...opts, readers: ["code"] });
}

function spreadsheetPages(buf: Buffer): ExtractedPage[] {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  return wb.SheetNames.map((sheet, i) => ({
    pageNumber: i + 1,
    text: `Sheet: ${sheet}\n${XLSX.utils.sheet_to_csv(wb.Sheets[sheet]!, { blankrows: false })}`,
    method: "text" as const,
  }));
}

async function wordHasImages(buf: Buffer): Promise<boolean> {
  let images = 0;
  await mammoth.convertToHtml(
    { buffer: buf },
    { convertImage: mammoth.images.imgElement(async () => { images++; return { src: "" }; }) },
  );
  return images > 0;
}

async function withTmp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "fintrace-doc-"));
  try {
    return await fn(dir);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function hasBinary(bin: string): Promise<boolean> {
  try {
    await run("which", [bin]);
    return true;
  } catch {
    return false;
  }
}

async function convertToPdf(buf: Buffer, ext: string): Promise<Buffer | null> {
  const bin = (await hasBinary("soffice")) ? "soffice" : (await hasBinary("libreoffice")) ? "libreoffice" : null;
  if (!bin) return null;
  return withTmp(async (dir) => {
    const input = path.join(dir, `input.${ext}`);
    await fs.writeFile(input, buf);
    await run(bin, ["--headless", "--convert-to", "pdf", "--outdir", dir, input], { timeout: 180_000, env: { ...process.env, HOME: dir } });
    return fs.readFile(path.join(dir, "input.pdf"));
  });
}

/** Pages (1-based) that carry at least one meaningful embedded image, from `pdfimages -list`. */
async function pagesWithImages(pdfPath: string): Promise<Set<number>> {
  const pages = new Set<number>();
  const { stdout } = await run("pdfimages", ["-list", pdfPath], { maxBuffer: 64 * 1024 * 1024 });
  for (const line of stdout.split("\n").slice(2)) {
    const cols = line.trim().split(/\s+/);
    const page = Number(cols[0]);
    const w = Number(cols[3]);
    const h = Number(cols[4]);
    if (page && w >= MIN_IMAGE_W && h >= MIN_IMAGE_H) pages.add(page);
  }
  return pages;
}

/** JPEG of one page (1-based) of a PDF, for showing the source page next to an answer. */
export async function renderPdfPage(buf: Buffer, page: number): Promise<Buffer> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "page-"));
  try {
    const pdfPath = path.join(dir, "doc.pdf");
    await fs.writeFile(pdfPath, buf);
    const out = path.join(dir, "page");
    await run("pdftoppm", ["-jpeg", "-jpegopt", "quality=80", "-r", "110", "-f", String(page), "-l", String(page), "-singlefile", pdfPath, out], { timeout: 120_000 });
    return await fs.readFile(`${out}.jpg`);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function renderPage(pdfPath: string, dir: string, page: number): Promise<Buffer> {
  const out = path.join(dir, `p${page}`);
  await run("pdftoppm", ["-png", "-r", "150", "-f", String(page), "-l", String(page), "-singlefile", pdfPath, out], { timeout: 120_000 });
  const file = `${out}.png`;
  const img = await fs.readFile(file);
  await fs.rm(file, { force: true });
  return img;
}

/** Rendered size in pixels of one page at `dpi`, accounting for page rotation. */
async function pageSizePx(pdfPath: string, page: number, dpi: number): Promise<{ w: number; h: number }> {
  const { stdout } = await run("pdfinfo", ["-f", String(page), "-l", String(page), pdfPath]);
  const size = stdout.match(new RegExp(`Page\\s+${page} size:\\s*([\\d.]+) x ([\\d.]+)`));
  const rot = Number(stdout.match(new RegExp(`Page\\s+${page} rot:\\s*(\\d+)`))?.[1] ?? 0);
  let w = Number(size?.[1] ?? 595);
  let h = Number(size?.[2] ?? 842);
  if (rot % 180 === 90) [w, h] = [h, w];
  return { w: Math.ceil((w * dpi) / 72), h: Math.ceil((h * dpi) / 72) };
}

type ScanRead = { text: string; rows: TxnRow[] };
type Pass = { dpi: number; stripPx: number; maxWidthPx: number };
const A4_WIDTH_PT = 595;
/** Scanned-page reading passes: the second, sharper pass is used for re-reading pages that show a gap. */
const SCAN_PASSES: Pass[] = [
  { dpi: 200, stripPx: 800, maxWidthPx: 2400 },
  { dpi: 300, stripPx: 700, maxWidthPx: 3300 },
];

function toScanRead(reads: StripRead[]): ScanRead {
  return {
    text: joinStripText(reads.map((r) => r.text)),
    rows: joinStripRows(reads.map((r) => r.rows.map(cleanRow).filter((x): x is TxnRow => x !== null))),
  };
}

type Strip = { img: Buffer; mime: string; label: string };
/** Where page images come from: a PDF rendered strip by strip, or a single image file. */
type PageSource = { strips(page: number, pass: Pass): Promise<Strip[]> };

/**
 * A page of a PDF as overlapping horizontal strips, so dense statement rows stay legible to the
 * vision readers; the strips are joined afterwards without repeating the overlap.
 */
function pdfSource(pdfPath: string, dir: string): PageSource {
  return {
    async strips(page, pass) {
      // Large pages (legal-size printouts, phone scans saved at poster size) are rendered no wider
      // than the pass allows, and their strips are as tall, relative to the width, as on an A4 page.
      // Rendering them at full resolution only multiplies the number of model calls.
      const full = await pageSizePx(pdfPath, page, pass.dpi);
      const dpi = full.w > pass.maxWidthPx ? Math.max(72, Math.floor((pass.dpi * pass.maxWidthPx) / full.w)) : pass.dpi;
      const { w, h } = dpi === pass.dpi ? full : await pageSizePx(pdfPath, page, dpi);
      const stripPx = Math.max(pass.stripPx, Math.round((pass.stripPx * w) / ((A4_WIDTH_PT * dpi) / 72)));
      const overlap = Math.round(dpi * 0.45);
      const n = Math.max(1, Math.ceil((h - overlap) / (stripPx - overlap)));
      const stripH = Math.ceil((h + (n - 1) * overlap) / n);
      const out: Strip[] = [];
      for (let i = 0; i < n; i++) {
        const y = i * (stripH - overlap);
        const file = path.join(dir, `p${page}-${dpi}-${i}-${Math.random().toString(36).slice(2, 8)}`);
        await run("pdftoppm", ["-png", "-gray", "-r", String(dpi), "-f", String(page), "-l", String(page), "-x", "0", "-y", String(y), "-W", String(w), "-H", String(Math.min(stripH, h - y)), "-singlefile", pdfPath, file], { timeout: 120_000 });
        const img = await fs.readFile(`${file}.png`);
        await fs.rm(`${file}.png`, { force: true });
        out.push({ img, mime: "image/png", label: n === 1 ? "the whole page" : `strip ${i + 1} of ${n} of the page (top to bottom)` });
      }
      return out;
    },
  };
}

type ReadStats = { visionPages: number; secondUsed: boolean; secondFailed: number; secondError: string };
const newStats = (): ReadStats => ({ visionPages: 0, secondUsed: false, secondFailed: 0, secondError: "" });

/** One page as read by the two readers: A gives the page's text and rows, B (when available) its rows. */
type PageRead = { text: string; a: TxnRow[]; b: TxnRow[] | null };

/**
 * Reads one page with reader A and, independently, reader B.
 * mode "both": B always runs; "ifRows": B runs only when A found transaction rows.
 * A failure of B is recorded and the page continues with one reader.
 */
async function readStatementPage(src: PageSource, page: number, pass: Pass, mode: "both" | "ifRows", stats: ReadStats, hint = ""): Promise<PageRead> {
  const strips = await src.strips(page, pass);
  const readB = async (): Promise<TxnRow[] | null> => {
    try {
      const reads = await Promise.all(strips.map((s) => readStripRowsSecond(s.img, s.mime, s.label, hint)));
      stats.secondUsed = true;
      return joinStripRows(reads.map((rows) => rows.map(cleanRow).filter((x): x is TxnRow => x !== null)));
    } catch (err) {
      stats.secondFailed++;
      stats.secondError ||= visionErrorReason(err);
      return null;
    }
  };
  const useB = secondReaderConfigured();
  const early = useB && mode === "both" ? readB() : null;
  const reads = await Promise.all(strips.map((s) => readPageStrip(s.img, s.mime, s.label, hint)));
  const a = toScanRead(reads);
  stats.visionPages++;
  const b = early ? await early : useB && a.rows.length ? await readB() : null;
  return { text: a.text, a: a.rows, b };
}

/* ───────────────────────── Putting a statement together ───────────────────────── */

/** `code`: rows read by code; `a`/`b`: the two readers' rows; `known`: the page's rows before a hinted re-read. */
type PageEntry = { code?: TxnRow[]; a?: TxnRow[]; b?: TxnRow[] | null; known?: TxnRow[] };
type Assembled = { rows: ReadRow[]; recovered: number; conflicts: number };

const REREAD_FLAG = "Found only on a second, closer reading of this page";
const sameFigures = (x: TxnRow, y: TxnRow) =>
  x.kind === y.kind && x.balance === y.balance && ((x.debit === y.debit && x.credit === y.credit) || (x.debit === y.credit && x.credit === y.debit));

/**
 * All pages' rows in statement order. Pages read by two readers are merged one after another,
 * each starting from the balance the previous page ended on, so the balance decides between readings.
 */
function assemble(entries: Map<number, PageEntry>, reversed = false): Assembled {
  const order = [...entries.keys()].sort((x, y) => (reversed ? y - x : x - y));
  const flip = <T,>(list: T[]) => (reversed ? [...list].reverse() : list);
  const out: Assembled = { rows: [], recovered: 0, conflicts: 0 };
  let prev: number | null = null;
  for (const page of order) {
    const e = entries.get(page)!;
    let rows: ReadRow[];
    if (e.a) {
      const m = mergeReaders(flip(e.a), e.b ? flip(e.b) : null, prev, page);
      rows = m.rows;
      out.recovered += m.recovered;
      out.conflicts += m.conflicts;
    } else {
      rows = flip(e.code ?? []).map((r) => ({ ...r, page, reader: "code" as const, flag: null }));
    }
    if (e.known?.length) {
      for (const r of rows) {
        if (r.kind !== "txn" || e.known.some((k) => sameFigures(k, r))) continue;
        r.reader = "reread";
        r.flag = r.flag ? `${REREAD_FLAG}; ${r.flag}` : REREAD_FLAG;
      }
    }
    out.rows.push(...rows);
    prev = countBreaks(prev, rows).end;
  }
  return out;
}

/** Statement order: oldest first, unless reading the pages backwards makes the balance agree far better. */
function assembleBest(entries: Map<number, PageEntry>): Assembled & { chain: ChainResult; reversed: boolean } {
  const forward = assemble(entries);
  const chain = checkChain(forward.rows);
  const balanced = forward.rows.filter((r) => r.kind === "txn" && r.balance != null).length;
  if (balanced >= 3 && chain.breaks.length > Math.max(1, balanced * 0.3)) {
    const back = assemble(entries, true);
    const backChain = checkChain(back.rows);
    if (backChain.breaks.length * 2 < chain.breaks.length) return { ...back, chain: backChain, reversed: true };
  }
  return { ...forward, chain, reversed: false };
}

const money2 = (n: number) => n.toFixed(2);

/** Pages to read again for the gaps in the chain, each with what to tell the readers. */
function rereadPlan(chain: ChainResult, totalPages: number): Map<number, string[]> {
  const plan = new Map<number, string[]>();
  const add = (page: number, line?: string) => {
    if (page < 1 || page > totalPages) return;
    const lines = plan.get(page) ?? [];
    if (line && lines.length < 5) lines.push(line);
    plan.set(page, lines);
  };
  for (const b of chain.breaks) {
    if (b.kind === "printed_total") continue;
    const at = chain.rows[b.index];
    const side = b.gap > 0 ? "credits (deposits)" : "debits (withdrawals)";
    const amount = money2(Math.abs(b.gap));
    const where = at ? `the row dated ${at.date || "(no date)"} with printed balance ${money2(b.printed)}` : `the row with printed balance ${money2(b.printed)}`;
    add(b.page, `Just before ${where}, the rows read give a balance of ${money2(b.expected)}: ${side} of ${amount} are unaccounted for. A row may have been missed just above it, or an amount or balance misread.`);
    // A gap at the first row of a page may sit at the foot of the page before, or on a page read as having no rows.
    const firstOfPage = !chain.rows.slice(0, b.index).some((r) => r.page === b.page && r.kind === "txn");
    if (!firstOfPage) continue;
    const before = [...chain.rows.slice(0, b.index)].reverse().find((r) => r.page !== b.page);
    if (!before) continue;
    add(before.page, `The next page starts from a balance of ${money2(b.printed)} but the rows read on this page end at ${money2(b.expected)}: ${side} of ${amount} are unaccounted for at the foot of this page.`);
    const lo = Math.min(before.page, b.page);
    const hi = Math.max(before.page, b.page);
    if (hi - lo - 1 <= 4) for (let p = lo + 1; p < hi; p++) add(p);
  }
  return plan;
}

function hintText(lines: string[]): string {
  if (!lines.length) return "This page lies between two statement pages whose balances do not connect. If it carries transaction rows, read every one of them.";
  return [
    "An earlier reading of this page did not agree with the printed running balance:",
    ...lines.map((l) => `- ${l}`),
    "Read every printed row again, digit by digit. Report only rows that are actually printed on the page. If no further row is printed, do not add one.",
  ].join("\n");
}

/**
 * Merges the pages, repairs gaps by one hinted re-read of each page concerned (kept only when it
 * leaves fewer gaps), and runs the final check. Returns null when the document has no statement rows.
 */
async function buildStatement(entries: Map<number, PageEntry>, src: PageSource | null, stats: ReadStats, totalPages: number, onProgress: ProgressFn = () => {}): Promise<StatementResult | null> {
  let best = assembleBest(entries);
  if (!best.rows.some((r) => r.kind === "txn")) return null;
  const notes: string[] = [];
  if (src && visionConfigured() && best.chain.breaks.length) {
    const plan = rereadPlan(best.chain, totalPages);
    const pages = [...plan.keys()].sort((x, y) => x - y);
    const queue = pages.slice(0, MAX_REREAD_PAGES);
    if (pages.length > queue.length) notes.push(`${pages.length - queue.length} more page(s) with gaps were not read a second time (limit of ${MAX_REREAD_PAGES} pages per document).`);
    const reads = new Map<number, PageRead>();
    let next = 0;
    if (queue.length) onProgress(`Re-reading ${queue.length} page(s) where the balance does not agree`);
    const worker = async () => {
      while (next < queue.length) {
        const page = queue[next++]!;
        try {
          reads.set(page, await readStatementPage(src, page, SCAN_PASSES[1]!, "both", stats, hintText(plan.get(page)!)));
        } catch {
          // The first reading of this page stands.
        }
      }
    };
    await Promise.all(Array.from({ length: VISION_CONCURRENCY }, worker));
    let repaired = 0;
    for (const page of queue) {
      const read = reads.get(page);
      if (!read || (!read.a.length && !read.b?.length)) continue;
      const before = best.rows.filter((r) => r.page === page);
      const trial = new Map(entries);
      // Rows on a page that had none before are an ordinary reading; on a page that had rows, new ones are marked.
      trial.set(page, { a: read.a, b: read.b, known: before.length ? before : undefined });
      const candidate = assembleBest(trial);
      if (candidate.chain.breaks.length < best.chain.breaks.length) {
        repaired += best.chain.breaks.length - candidate.chain.breaks.length;
        entries.set(page, trial.get(page)!);
        best = candidate;
      }
    }
    if (repaired) notes.push(`${repaired} gap(s) in the running balance were closed by reading the page a second time; rows found only then are marked for checking.`);
  }
  if (best.reversed) notes.push("This statement lists the newest entry first; rows were put in date order (oldest first) for the balance check.");
  if (best.recovered) notes.push(`${best.recovered} row(s) missed by one reader were recovered from the other reader and confirmed by the running balance.`);
  const usedVision = [...entries.values()].some((e) => e.a);
  const usedCode = [...entries.values()].some((e) => e.code?.length);
  if (usedVision && !secondReaderConfigured()) notes.push("The second reader is not configured, so scanned pages were read by one reader only. A row that reader missed shows up as a gap, but cannot be recovered automatically.");
  if (stats.secondFailed) notes.push(`The second reader failed on ${stats.secondFailed} page(s) (${stats.secondError}); those pages were read by one reader only.`);
  const readers = [...(usedCode ? ["code"] : []), ...(usedVision ? [READER_A_MODEL] : []), ...(stats.secondUsed ? [READER_B_MODEL] : [])];
  return finalizeStatement(best.rows, { readers, warnings: notes, keepOrder: true });
}

async function pdfPages(pdf: Buffer, warnings: string[], category: string, onProgress: ProgressFn): Promise<{ pages: ExtractedPage[]; statement: StatementResult | null }> {
  if (!(await hasBinary("pdftotext"))) throw new Error("PDF tools (poppler-utils) are not installed on the server.");
  const isStatement = category === STATEMENT_CATEGORY;
  return withTmp(async (dir) => {
    const pdfPath = path.join(dir, "input.pdf");
    await fs.writeFile(pdfPath, pdf);
    let stdout: string;
    try {
      ({ stdout } = await run("pdftotext", ["-layout", "-enc", "UTF-8", pdfPath, "-"], { maxBuffer: 512 * 1024 * 1024, timeout: 300_000 }));
    } catch (err) {
      if (/incorrect password/i.test(String((err as { stderr?: string })?.stderr ?? err))) {
        throw new Error("This PDF is password-protected. Open it with its password, save or print it as a new PDF without a password, and upload that file.");
      }
      throw err;
    }
    // pdftotext separates pages with form feeds; the last element after the final \f is empty.
    const texts = stdout.split("\f");
    if (texts.length > 1 && texts[texts.length - 1]!.trim() === "") texts.pop();
    const imagePages = await pagesWithImages(pdfPath).catch(() => new Set<number>());
    const pages: ExtractedPage[] = texts.map((t, i) => ({ pageNumber: i + 1, text: t, method: "text" }));
    const isScanned = (p: ExtractedPage) => p.text.trim().length < MIN_TEXT_CHARS;

    // Pages with a text layer laid out as a statement table are read by code, with no AI involved.
    const entries = new Map<number, PageEntry>();
    const code = await readPdfStatement(pdfPath).catch(() => ({ rows: [] as ReadRow[], pagesWithRows: new Set<number>() }));
    if (looksLikeStatement(code.rows, isStatement)) {
      for (const r of code.rows) {
        const e = entries.get(r.page) ?? { code: [] };
        e.code!.push(r);
        entries.set(r.page, e);
      }
    }
    const scanned = pages.filter(isScanned);
    // A document filed as a bank statement whose text layer the code reader could not follow is read like a scan.
    const forced = isStatement && entries.size === 0 ? pages.filter((p) => !isScanned(p)) : [];
    const visual = pages.filter((p) => !isScanned(p) && imagePages.has(p.pageNumber) && !entries.has(p.pageNumber) && !forced.includes(p));
    const needsVision = [...scanned, ...forced, ...visual].sort((a, b) => a.pageNumber - b.pageNumber);
    const stats = newStats();
    const src = pdfSource(pdfPath, dir);

    if (needsVision.length && !visionConfigured()) {
      warnings.push(`${needsVision.length} page(s) are scanned or contain images but the vision model is not configured; only their text layer was indexed.`);
    } else if (needsVision.length) {
      const queue = needsVision.slice(0, MAX_VISION_PAGES);
      if (needsVision.length > queue.length) warnings.push(`Vision reading was limited to ${MAX_VISION_PAGES} pages; ${needsVision.length - queue.length} page(s) used only their text layer.`);
      let failed = 0;
      let firstError = "";
      let next = 0;
      let done = 0;
      onProgress(`Reading ${queue.length} scanned page(s)`);
      const worker = async () => {
        while (next < queue.length) {
          const page = queue[next++]!;
          try {
            if (visual.includes(page)) {
              const img = await renderPage(pdfPath, dir, page.pageNumber);
              const out = await readPageImage(img, "image/png", "visual");
              if (out) {
                page.text = `${page.text}\n\n[Visual content on this page]\n${out}`;
                page.method = "mixed";
              }
              continue;
            }
            const read = await readStatementPage(src, page.pageNumber, SCAN_PASSES[0]!, isStatement ? "both" : "ifRows", stats);
            if (isScanned(page)) {
              page.text = read.text;
              page.method = "vision";
            } else {
              page.method = "mixed";
            }
            if (read.a.length || read.b?.length) entries.set(page.pageNumber, { a: read.a, b: read.b });
          } catch (err) {
            failed++;
            firstError ||= visionErrorReason(err);
          }
          onProgress(`Read ${++done} of ${queue.length} pages`);
        }
      };
      await Promise.all(Array.from({ length: VISION_CONCURRENCY }, worker));
      if (failed) warnings.push(`Vision reading failed on ${failed} page(s) (${firstError}); their text layer (if any) was indexed.`);
    }

    const statement = await buildStatement(entries, src, stats, pages.length, onProgress);
    if (statement) {
      for (const p of pages) {
        const own = statement.rows.filter((r) => r.page === p.pageNumber);
        if (!own.length) continue;
        p.text = [p.text.trim(), renderCheckedRows(asRender(own))].filter(Boolean).join("\n\n");
        if (p.method === "text" && own.some((r) => r.reader !== "code")) p.method = "mixed";
      }
    }
    return { pages, statement };
  });
}

/** Short, user-facing reason for a vision API failure (never includes the key itself). */
function visionErrorReason(err: unknown): string {
  const status = (err as { status?: number })?.status;
  if (status === 401 || status === 403) return "the AI service rejected the key";
  if (status === 429) return "the AI service was busy (rate limit) and kept refusing after several retries";
  if (status === 404) return "the reading model is not available";
  return err instanceof Error ? err.message.slice(0, 160) : "unknown error";
}

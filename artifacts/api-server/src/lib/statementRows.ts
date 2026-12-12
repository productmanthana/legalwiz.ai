import { parseDate } from "./statementImport";
import { round2 } from "./finance";

/**
 * Transaction rows read from scanned bank statements / passbooks.
 * Rows are checked against the printed running balance: a row whose amount sits in the
 * wrong column is corrected, a repeated row is dropped, and anything else that does not
 * reconcile is flagged for review. Rows are stored in page text as a fixed Markdown table
 * so the assistant can query them later without a separate store.
 */
export type RowKind = "txn" | "brought_forward" | "carried_forward" | "total";
export type RowCheck = "ok" | "corrected" | "review" | "opening" | "unchecked" | "summary";
export type TxnRow = {
  date: string;
  ref: string;
  particulars: string;
  debit: number | null;
  credit: number | null;
  balance: number | null;
  kind: RowKind;
  check?: RowCheck;
};

const CHECK_LABEL: Record<RowCheck, string> = {
  ok: "✓ balance agrees",
  corrected: "✓ column corrected by balance",
  review: "⚠ does not agree with balance — check original",
  opening: "first row (no prior balance)",
  unchecked: "no balance printed",
  summary: "summary line (not a transaction)",
};
const LABEL_CHECK = new Map(Object.entries(CHECK_LABEL).map(([k, v]) => [v, k as RowCheck]));
export const TABLE_HEADER = "| # | Date | Ref | Particulars | Debit | Credit | Balance | Check |";

const near = (a: number, b: number) => Math.abs(a - b) < 0.015;
const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/[,₹\s]/g, ""));
  return Number.isFinite(n) ? round2(n) : null;
};

/** Normalises a row as returned by the vision model. */
export function cleanRow(r: Record<string, unknown>): TxnRow | null {
  const kind = (["brought_forward", "carried_forward", "total"].includes(String(r.kind)) ? r.kind : "txn") as RowKind;
  const row: TxnRow = {
    date: String(r.date ?? "").trim(),
    ref: String(r.ref ?? "").trim(),
    particulars: String(r.particulars ?? "").replace(/\s+/g, " ").trim(),
    debit: num(r.debit),
    credit: num(r.credit),
    balance: num(r.balance),
    kind,
  };
  if (row.debit === 0) row.debit = null;
  if (row.credit === 0) row.credit = null;
  if (kind === "txn" && row.debit == null && row.credit == null && row.balance == null) return null;
  return row;
}

const sameRow = (a: TxnRow, b: TxnRow) =>
  a.kind === b.kind && a.date === b.date && a.debit === b.debit && a.credit === b.credit && a.balance === b.balance;

/** Joins rows read from overlapping strips, dropping rows the overlap repeated. */
export function joinStripRows(strips: TxnRow[][]): TxnRow[] {
  const out: TxnRow[] = [];
  for (const rows of strips) {
    const tail = out.slice(-6);
    let skip = 0;
    while (skip < Math.min(rows.length, 6) && tail.some((t) => sameRow(t, rows[skip]!))) skip++;
    out.push(...rows.slice(skip));
  }
  return out;
}

/** Joins transcribed text of overlapping strips, dropping lines the overlap repeated. */
export function joinStripText(strips: string[]): string {
  const norm = (l: string) => l.toLowerCase().replace(/[\s|:-]+/g, " ").trim();
  const isSep = (l: string) => /^\|?\s*:?-{3,}/.test(l.trim());
  let acc: string[] = [];
  const headers = new Set<string>();
  for (const s of strips) {
    let lines = s.split("\n").filter((l, i, a) => l.trim() || (i > 0 && a[i - 1]!.trim()));
    while (lines.length && !lines[0]!.trim()) lines.shift();
    // A table continued from the previous strip: drop its repeated header row.
    if (lines.length > 1 && isSep(lines[1]!) && headers.has(norm(lines[0]!))) lines = lines.slice(2);
    const a = acc.filter((l) => l.trim());
    for (let k = Math.min(10, a.length, lines.length); k > 0; k--) {
      if (a.slice(-k).every((l, i) => norm(l) === norm(lines[i]!))) {
        lines = lines.slice(k);
        break;
      }
    }
    lines.forEach((l, i) => {
      if (i + 1 < lines.length && isSep(lines[i + 1]!)) headers.add(norm(l));
    });
    acc = acc.concat(lines);
  }
  return acc.join("\n").trim();
}

/**
 * Walks rows in statement order checking prev balance + credit − debit = balance.
 * Mutates each row's check (and swaps debit/credit when the balance proves the column was misread).
 * Returns the rows that remain (exact repeats removed).
 */
export function reconcileRows(rows: TxnRow[], openingBalance: number | null = null): TxnRow[] {
  const out: TxnRow[] = [];
  let prev = openingBalance;
  for (const r of rows) {
    if (r.kind !== "txn") {
      r.check = "summary";
      if (r.kind === "brought_forward" && r.balance != null) prev = r.balance;
      out.push(r);
      continue;
    }
    const dr = r.debit ?? 0;
    const cr = r.credit ?? 0;
    if (r.balance == null) {
      r.check = "unchecked";
      if (prev != null) prev = round2(prev + cr - dr);
    } else if (prev == null) {
      r.check = "opening";
      prev = r.balance;
    } else if (near(prev + cr - dr, r.balance)) {
      r.check = "ok";
      prev = r.balance;
    } else if (near(prev + dr - cr, r.balance)) {
      [r.debit, r.credit] = [r.credit, r.debit];
      r.check = "corrected";
      prev = r.balance;
    } else {
      const last = out[out.length - 1];
      if (last && sameRow(last, r)) continue; // the same row read twice
      r.check = "review";
      prev = r.balance;
    }
    out.push(r);
  }
  return out;
}

export const reviewCount = (rows: TxnRow[]) => rows.filter((r) => r.check === "review").length;

const money = (n: number | null) => (n == null ? "" : n.toFixed(2));
const cell = (s: string) => s.replace(/\|/g, "/");

/** Markdown table + balance-check note for one page's rows; numbering continues across pages. */
export function renderRows(rows: TxnRow[], startNo: number): string {
  if (!rows.length) return "";
  let n = startNo;
  const lines = rows.map((r) => {
    const no = r.kind === "txn" ? String(n++) : "";
    const bal = r.balance == null ? "" : `${Math.abs(r.balance).toFixed(2)}${r.balance < 0 ? " DR" : " CR"}`;
    const parts = r.kind === "txn" ? r.particulars : `${r.particulars || r.kind.replace("_", " ")} [${r.kind.replace("_", " ")}]`;
    return `| ${no} | ${cell(r.date)} | ${cell(r.ref)} | ${cell(parts)} | ${money(r.debit)} | ${money(r.credit)} | ${bal} | ${CHECK_LABEL[r.check ?? "unchecked"]} |`;
  });
  const txns = rows.filter((r) => r.kind === "txn");
  const corrected = txns.filter((r) => r.check === "corrected").length;
  const review = reviewCount(txns);
  const note =
    `Running-balance check: ${txns.length} transaction row(s); ${txns.filter((r) => r.check === "ok" || r.check === "corrected").length} agree with the printed balance` +
    (corrected ? `, ${corrected} had debit/credit columns corrected` : "") +
    (review ? `, ${review} do NOT agree and must be checked against the original` : "") +
    ".";
  return `[Transaction rows — read by vision model and checked against the running balance]\n${TABLE_HEADER}\n|---|---|---|---|---|---|---|---|\n${lines.join("\n")}\n\n${note}`;
}

/** The marker every row table in page text starts with. */
export const TABLE_MARKER = "[Transaction rows";

export type RenderRow = Pick<TxnRow, "date" | "ref" | "particulars" | "debit" | "credit" | "balance" | "kind"> & { rowNo: number | null; check: RowCheck | string; flag?: string | null };

/**
 * Markdown table of one page's rows as stored (each transaction row keeps its own number, so
 * "documentId:rowNo" always points at the same row), with a one-line result of the balance check.
 */
export function renderCheckedRows(rows: RenderRow[]): string {
  if (!rows.length) return "";
  const lines = rows.map((r) => {
    const bal = r.balance == null ? "" : `${Math.abs(r.balance).toFixed(2)}${r.balance < 0 ? " DR" : " CR"}`;
    const parts = r.kind === "txn" ? r.particulars : `${r.particulars || r.kind.replace("_", " ")} [${r.kind.replace("_", " ")}]`;
    const label = CHECK_LABEL[r.check as RowCheck] ?? CHECK_LABEL.unchecked;
    return `| ${r.rowNo ?? ""} | ${cell(r.date)} | ${cell(r.ref)} | ${cell(parts)} | ${money(r.debit)} | ${money(r.credit)} | ${bal} | ${label}${r.flag && r.check !== "review" ? ` — ⚠ check original: ${cell(r.flag)}` : ""} |`;
  });
  const txns = rows.filter((r) => r.kind === "txn");
  const review = txns.filter((r) => r.check === "review").length;
  const flagged = txns.filter((r) => r.check !== "review" && r.flag).length;
  const note =
    `Running-balance check: ${txns.length} transaction row(s); ${txns.filter((r) => r.check === "ok" || r.check === "corrected").length} agree with the printed balance` +
    (review ? `, ${review} do NOT agree and must be checked against the original` : "") +
    (flagged ? `, ${flagged} more should be checked against the original` : "") +
    ".";
  return `${TABLE_MARKER} — checked against the running balance]\n${TABLE_HEADER}\n|---|---|---|---|---|---|---|---|\n${lines.join("\n")}\n\n${note}`;
}

/** suggested: amount the running balance implies for a flagged row (when the next row's amount is right). */
export type StoredRow = TxnRow & { documentId: number; documentName: string; page: number; no: number; isoDate: string | null; suggested?: number };

/** Reads the rows back out of page text written by renderRows. */
export function parseStoredRows(pages: { documentId: number; documentName: string; pageNumber: number; content: string }[]): StoredRow[] {
  const out: StoredRow[] = [];
  for (const p of pages) {
    const at = p.content.indexOf(TABLE_HEADER);
    if (at < 0) continue;
    for (const line of p.content.slice(at).split("\n").slice(2)) {
      if (!line.startsWith("|")) break;
      const c = line.split("|").slice(1, -1).map((s) => s.trim());
      if (c.length !== 8 || !c[0]) continue; // summary lines have no number
      const bal = c[6]!.match(/^([\d.]+)\s*(DR|CR)?$/);
      out.push({
        documentId: p.documentId,
        documentName: p.documentName,
        page: p.pageNumber,
        no: Number(c[0]),
        date: c[1]!,
        isoDate: parseDate(c[1]),
        ref: c[2]!,
        particulars: c[3]!,
        debit: num(c[4]),
        credit: num(c[5]),
        balance: bal ? Number(bal[1]) * (bal[2] === "DR" ? -1 : 1) : null,
        kind: "txn",
        check: LABEL_CHECK.get(c[7]!) ?? "unchecked",
      });
    }
  }
  // A mismatch can come from a misread amount AND balance on the row before (both agree with each
  // other, so that row passed); the mismatch only surfaces on the next row. Flag both rows.
  for (let i = out.length - 1; i > 0; i--) {
    const r = out[i]!;
    const prev = out[i - 1]!;
    if (r.check === "review" && prev.documentId === r.documentId && prev.no === r.no - 1 && (prev.check === "ok" || prev.check === "corrected")) {
      prev.check = "review";
      // If this row's amount is right, the balance before it fixes the previous row's amount.
      const before = out[i - 2];
      if (r.balance != null && before?.balance != null && before.documentId === r.documentId && before.no === r.no - 2) {
        const implied = round2(r.balance - (r.credit ?? 0) + (r.debit ?? 0) - before.balance);
        // Skip implausible values (more than 10× the read amount): then the next row is the misread one.
        const amt = prev.credit ?? prev.debit ?? 0;
        const v = prev.credit != null ? implied : -implied;
        if (v > 0 && v <= amt * 10 && !near(v, amt)) prev.suggested = v;
      }
    }
  }
  return out;
}

export type SearchQuery = { includeAny?: string[]; excludeAny?: string[]; onDate?: string; fromDate?: string; toDate?: string };

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]!;
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j]!;
      d[j] = Math.min(d[j]! + 1, d[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length]!;
}

/** Honorifics and filler that never identify a party on their own. */
const FILLER = new Set(["shri", "sri", "sree", "smt", "mr", "mrs", "ms", "dr", "and", "the", "from", "etc", "traders", "trader", "son", "wife", "of"]);

/** Closest edit distance between word w and any same-length window of k (allows one misread letter in a cut-off name). */
function windowDistance(w: string, k: string): number {
  if (w.length > k.length) return editDistance(w.slice(0, k.length), k);
  let best = Infinity;
  for (let i = 0; i + w.length <= k.length; i++) best = Math.min(best, editDistance(w, k.slice(i, i + w.length)));
  return best;
}

function wordMatch(words: string[], k: string): boolean {
  for (const w of words) {
    if (w.length < 5 || /^\d+$/.test(w)) continue;
    if (k.includes(w) || (k.length >= 5 && w.includes(k))) return true;
    const n = Math.min(w.length, k.length);
    if (n >= 6 && editDistance(w.slice(0, n), k.slice(0, n)) <= Math.floor(n / 4)) return true;
    if (w.length >= 6 && k.length >= 6 && windowDistance(w, k) <= 1) return true;
  }
  return false;
}

/**
 * Name match that tolerates OCR misreads and truncated narrations: the keyword (in any script,
 * e.g. Kannada) appears in the text, or a word of the text (5+ letters) is part of the keyword
 * (e.g. "BHADRE" in "kalaveerabhadreshwara", "SIDENU" in "shidenur") or within a small edit
 * distance of it. A phrase ("shri kalaveerabadres traders") matches when any distinctive word does.
 */
export function fuzzyNameMatch(text: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw || !text) return false;
  const t = text.toLowerCase();
  if (t.includes(kw)) return true;
  const words = t.split(/[^\p{L}\p{M}\p{N}]+/u);
  const whole = kw.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
  if (whole && wordMatch(words, whole)) return true;
  const parts = kw.split(/[^\p{L}\p{M}\p{N}]+/u).filter((p) => p.length >= 4 && !FILLER.has(p));
  return parts.length > 0 && parts.some((p) => t.includes(p) || wordMatch(words, p));
}

/** Accepts YYYY-MM-DD, YYYY-MM, YYYY, DD-MM-YYYY or DD/MM/YYYY; partial dates widen to the start/end of the period. */
export function normalizeDate(v: string | undefined, end: boolean): string | undefined {
  const s = v?.trim();
  if (!s) return undefined;
  let m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) {
    const mm = m[2]!.padStart(2, "0");
    return end ? `${m[1]}-${mm}-${String(new Date(Date.UTC(Number(m[1]), Number(mm), 0)).getUTCDate()).padStart(2, "0")}` : `${m[1]}-${mm}-01`;
  }
  if (/^\d{4}$/.test(s)) return end ? `${s}-12-31` : `${s}-01-01`;
  return s;
}

/** Date range of a query, normalised and put in order. */
export function queryRange(q: { onDate?: string; fromDate?: string; toDate?: string }): { from?: string; to?: string } {
  let from = normalizeDate(q.onDate || q.fromDate, false);
  let to = normalizeDate(q.onDate || q.toDate, true);
  if (from && to && from > to) [from, to] = [normalizeDate(q.onDate || q.toDate, false), normalizeDate(q.onDate || q.fromDate, true)];
  return { from, to };
}

/** A keyword that is an amount ("4107", "4,107.00", "Rs 4107") matches a row of exactly that debit or credit. */
export function amountOf(keyword: string): number | null {
  const s = keyword.replace(/rs\.?|₹|,|\s/gi, "");
  return /^\d+(\.\d{1,2})?$/.test(s) && Number(s) >= 1 ? Number(s) : null;
}

/** Bank codes that are not a party's name. */
const CODE_WORDS = new Set(["by", "ey", "to", "inst", "micr", "out", "imps", "impsab", "impsb", "ubin", "ubino", "ubin0", "upi", "upiab", "clg", "chq", "cheque", "neft", "rtgs", "cr", "dr", "trf", "ac", "a/c"]);
/** Narrations that carry no party name (cheque clearing, IMPS/UPI codes, bare numbers or references). */
const isUnnamed = (p: string) => !/\bcash\b|int\.?\s*pd|interest/i.test(p) && !p.toLowerCase().split(/[^a-z]+/).some((w) => w.length >= 4 && !CODE_WORDS.has(w));

/** Credits taken back the same day: a debit of the same amount and narration on the same date. */
function sameDayReversals(rows: StoredRow[]): Set<string> {
  const debits = new Set(rows.filter((d) => d.kind === "txn" && d.debit && d.isoDate).map((d) => `${d.documentId}|${d.isoDate}|${d.debit}|${d.particulars.trim()}`));
  return new Set(rows.filter((r) => r.kind === "txn" && r.credit && r.isoDate && debits.has(`${r.documentId}|${r.isoDate}|${r.credit}|${r.particulars.trim()}`)).map((r) => `${r.documentId}:${r.no}`));
}

const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

/** Every debit AND credit row matching names/keywords and dates, across all years, with per-year totals. */
export function searchRows(rows: StoredRow[], q: SearchQuery) {
  const inc = (q.includeAny ?? []).filter((s) => s.trim());
  const exc = (q.excludeAny ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { from, to } = queryRange(q);
  const amounts = inc.map(amountOf).filter((n): n is number => n !== null);
  const inRange = (r: StoredRow) => !(from && (!r.isoDate || r.isoDate < from)) && !(to && (!r.isoDate || r.isoDate > to));
  const isTxn = (r: StoredRow) => r.kind === "txn" && !!(r.debit || r.credit);
  const matched = rows.filter((r) => {
    if (!isTxn(r) || !inRange(r)) return false;
    const hay = `${r.particulars} ${r.ref}`;
    if (inc.length && !inc.some((k) => fuzzyNameMatch(hay, k)) && !amounts.some((a) => r.debit === a || r.credit === a)) return false;
    if (exc.some((k) => hay.toLowerCase().includes(k))) return false;
    return true;
  }).sort((a, b) => (a.isoDate ?? "").localeCompare(b.isoDate ?? ""));
  const byYear = new Map<string, { year: string; count: number; debit: number; credit: number }>();
  for (const r of matched) {
    const y = r.isoDate?.slice(0, 4) ?? "unknown";
    const e = byYear.get(y) ?? { year: y, count: 0, debit: 0, credit: 0 };
    e.count++; e.debit = round2(e.debit + (r.debit ?? 0)); e.credit = round2(e.credit + (r.credit ?? 0));
    byYear.set(y, e);
  }
  // For a name search: entries with no name in the narration, near the named ones in time and of
  // similar size — the statement cannot say who paid them, but they may be the same party.
  const related: StoredRow[] = [];
  if (inc.length && matched.length) {
    const keys = new Set([...matched.map((r) => `${r.documentId}:${r.no}`), ...sameDayReversals(rows)]);
    for (const r of rows) {
      if (!isTxn(r) || !r.isoDate || keys.has(`${r.documentId}:${r.no}`) || !isUnnamed(r.particulars)) continue;
      const near = matched.filter((m) => m.isoDate && Math.abs(monthsBetween(m.isoDate, r.isoDate!)) <= 24);
      const col = r.credit ? "credit" : "debit";
      if (near.some((m) => m[col] && Math.abs(m[col]! - r[col]!) <= m[col]! * 0.3)) related.push(r);
    }
  }
  const debit = round2(matched.reduce((s, r) => s + (r.debit ?? 0), 0));
  const credit = round2(matched.reduce((s, r) => s + (r.credit ?? 0), 0));
  const view = (r: StoredRow) => ({ ref: `${r.documentId}:${r.no}`, documentId: r.documentId, document: r.documentName, page: r.page, date: r.date, particulars: r.particulars, debit: r.debit, credit: r.credit, balance: r.balance, check: r.check });
  return {
    matchedRows: matched.length,
    totalDebit: debit,
    totalCredit: credit,
    netCreditMinusDebit: round2(credit - debit),
    byYear: [...byYear.values()],
    rowsNeedingReview: reviewCount(matched),
    rows: matched.slice(0, 1000).map(view),
    possiblyRelatedUnnamed: {
      count: related.length,
      totalDebit: round2(related.reduce((s, r) => s + (r.debit ?? 0), 0)),
      totalCredit: round2(related.reduce((s, r) => s + (r.credit ?? 0), 0)),
      note: "These narrations carry no party name (cheque clearing, IMPS/UPI). They fall within 24 months of a named entry and are of similar amount, so they MAY be from the same party. The statement cannot confirm the payer: list them separately and never add them to the named total.",
      rows: related.slice(0, 300).map(view),
    },
  };
}

export type RowQuery = {
  column: "credit" | "debit";
  rowRefs?: string[];
  includeAny?: string[];
  excludeAny?: string[];
  documentIds?: number[];
  fromDate?: string;
  toDate?: string;
};

/** Exact total of the rows matching a query (keywords match particulars or ref, case-insensitive). */
export function sumRows(rows: StoredRow[], q: RowQuery) {
  const inc = (q.includeAny ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const exc = (q.excludeAny ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { from, to } = queryRange(q);
  const refs = new Set(q.rowRefs ?? []);
  const matched = rows.filter((r) => {
    const amt = r[q.column];
    if (!amt) return false;
    if (refs.size) return refs.has(`${r.documentId}:${r.no}`);
    const hay = `${r.particulars} ${r.ref}`.toLowerCase();
    // Names tolerate misreads and narrations cut off by the bank, as in search_transactions.
    if (inc.length && !inc.some((k) => hay.includes(k) || fuzzyNameMatch(hay, k))) return false;
    if (exc.some((k) => hay.includes(k))) return false;
    if (q.documentIds?.length && !q.documentIds.includes(r.documentId)) return false;
    if (from && (!r.isoDate || r.isoDate < from)) return false;
    if (to && (!r.isoDate || r.isoDate > to)) return false;
    return true;
  });
  const total = round2(matched.reduce((s, r) => s + (r[q.column] ?? 0), 0));
  return {
    matchedRows: matched.length,
    total,
    rowsNeedingReview: reviewCount(matched),
    rows: matched.slice(0, 1000).map((r) => ({ ref: `${r.documentId}:${r.no}`, page: r.page, date: r.date, particulars: r.particulars, amount: r[q.column], check: r.check, ...(r.suggested ? { balanceSuggestsAmount: r.suggested } : {}) })),
  };
}

export type RegularCreditQuery = { includeAny?: string[]; excludeAny?: string[]; fromDate?: string; toDate?: string; maxGapDays?: number };

const dayNo = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

/**
 * A salary or other regular income often reaches the account under several narrations: a few
 * credits name the payer, the rest are cheque clearings ("BY INST 012996 : MICR OUT"), IMPS codes or
 * transfer references with no name at all. Starting from the credits that name the payer, this
 * collects the unnamed credits of similar size that continue the same series (no break longer than
 * maxGapDays), leaving out credits reversed the same day (a debit of the same amount and narration).
 * Returns the series in date order and every calendar month of it, with the months that have no credit.
 */
export function regularCredits(rows: StoredRow[], q: RegularCreditQuery) {
  const inc = (q.includeAny ?? []).filter((s) => s.trim());
  const exc = (q.excludeAny ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { from, to } = queryRange(q);
  const maxGap = Math.min(Math.max(q.maxGapDays ?? 100, 31), 200);
  const key = (r: StoredRow) => `${r.documentId}:${r.no}`;
  const reversed = sameDayReversals(rows);
  const credits = rows.filter((r) => {
    if (r.kind !== "txn" || !r.credit || !r.isoDate || reversed.has(key(r))) return false;
    if (from && r.isoDate < from) return false;
    if (to && r.isoDate > to) return false;
    return !exc.some((k) => `${r.particulars} ${r.ref}`.toLowerCase().includes(k));
  });
  // Channel words ("imps", "neft") name no payer: credits found only by them join the series like
  // unnamed credits (by amount and date), unless nothing else names the payer.
  const isChannel = (k: string) => k.trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).every((w) => CODE_WORDS.has(w));
  const nameKeys = inc.filter((k) => !isChannel(k));
  const channelKeys = inc.filter(isChannel);
  const hay = (r: StoredRow) => `${r.particulars} ${r.ref}`;
  let anchors = credits.filter((r) => nameKeys.some((k) => fuzzyNameMatch(hay(r), k)));
  const byChannel = credits.filter((r) => !anchors.includes(r) && channelKeys.some((k) => hay(r).toLowerCase().includes(k.trim().toLowerCase())));
  if (!anchors.length) anchors = byChannel;
  if (!anchors.length) {
    return { error: "No credit names the payer. Pass the payer's name, its spelling variants and fragments in includeAny (or the narration words of a known credit, e.g. \"imps\")." };
  }
  const amounts = anchors.map((r) => r.credit!).sort((a, b) => a - b);
  const median = amounts[Math.floor(amounts.length / 2)]!;
  const lo = Math.min(amounts[0]!, median * 0.3);
  const hi = Math.max(amounts[amounts.length - 1]!, median * 1.6);
  const inBand = (r: StoredRow) => r.credit! >= lo && r.credit! <= hi;
  const pool = credits.filter((r) => !anchors.includes(r) && (isUnnamed(r.particulars) || byChannel.includes(r)) && inBand(r));
  // Grow the series outwards from the named credits, one step of at most maxGap days at a time.
  const series = new Set(anchors);
  for (let grew = true; grew; ) {
    grew = false;
    const days = [...series].map((r) => dayNo(r.isoDate!));
    for (const r of pool) {
      if (series.has(r)) continue;
      const d = dayNo(r.isoDate!);
      if (days.some((x) => Math.abs(x - d) <= maxGap)) {
        series.add(r);
        grew = true;
      }
    }
  }
  // A month inside the series with no credit may have been paid by a transfer narrated with another
  // name (e.g. "NEFT:Mr VEERANAGOUDA RAM"): such a transfer credit of similar amount fills the gap.
  const otherParty = new Set<StoredRow>();
  {
    const span = [...series].map((r) => r.isoDate!).sort();
    const months = new Set([...series].map((r) => r.isoDate!.slice(0, 7)));
    const transfer = /^(by\s+)?(neft|rtgs|imps|trf|transfer|clg|by\s+clg)\b/i;
    const notIncome = /pension|int\.?\s*pd|interest|arrear|provident|\bepf\b|gratuity|refund|self|cash|reversal|dividend|chit/i;
    for (const r of credits) {
      if (series.has(r) || !inBand(r) || r.isoDate! < span[0]! || r.isoDate! > span[span.length - 1]!) continue;
      if (!transfer.test(r.particulars.trim()) || notIncome.test(r.particulars) || months.has(r.isoDate!.slice(0, 7))) continue;
      otherParty.add(r);
    }
    for (const r of otherParty) series.add(r);
  }
  const list = [...series].sort((a, b) => a.isoDate!.localeCompare(b.isoDate!) || a.documentId - b.documentId || a.no - b.no);
  const named = new Set(anchors.map(key));
  const view = (r: StoredRow) => ({ ref: key(r), documentId: r.documentId, document: r.documentName, page: r.page, date: r.date, particulars: r.particulars, credit: r.credit, namesPayer: named.has(key(r)), ...(otherParty.has(r) ? { namesAnotherParty: true } : {}), check: r.check });
  const months: { month: string; credits: number; amount: number; dates: string[] }[] = [];
  const first = list[0]!.isoDate!.slice(0, 7);
  const last = list[list.length - 1]!.isoDate!.slice(0, 7);
  for (let [y, m] = first.split("-").map(Number) as [number, number]; ; ) {
    const k = `${y}-${String(m).padStart(2, "0")}`;
    const inMonth = list.filter((r) => r.isoDate!.startsWith(k));
    months.push({ month: k, credits: inMonth.length, amount: round2(inMonth.reduce((s, r) => s + r.credit!, 0)), dates: inMonth.map((r) => r.date) });
    if (k >= last) break;
    if (++m > 12) { m = 1; y++; }
  }
  const sum = (xs: StoredRow[]) => round2(xs.reduce((s, r) => s + r.credit!, 0));
  // Dues paid when the employment ends (provident fund, gratuity, settlement) within a year after the last credit.
  const lastDay = dayNo(list[list.length - 1]!.isoDate!);
  const finalDues = credits.filter((r) => !series.has(r) && /provident|\bepf\b|\bpf\b|gratuity|settlement|leave\s*encash/i.test(r.particulars) && dayNo(r.isoDate!) >= dayNo(list[0]!.isoDate!) && dayNo(r.isoDate!) <= lastDay + 366);
  return {
    seriesCredits: list.length,
    total: sum(list),
    namedCredits: anchors.length,
    namedTotal: sum(anchors),
    otherPartyTransfers: otherParty.size,
    unnamedCredits: list.length - anchors.length,
    unnamedTotal: sum(list.filter((r) => !named.has(key(r)))),
    firstDate: list[0]!.date,
    lastDate: list[list.length - 1]!.date,
    amountBand: { from: round2(lo), to: round2(hi) },
    reversedSameDayLeftOut: [...reversed].length,
    monthsWithoutCredit: months.filter((x) => x.credits === 0).map((x) => x.month),
    months,
    rows: list.map(view),
    finalDuesAfterSeries: { count: finalDues.length, total: sum(finalDues), rows: finalDues.map(view), note: "Provident fund, gratuity or settlement credits within a year after the series: show them in their own table, not in the monthly total." },
    refs: list.map(key),
    note: "Credits with namesPayer=false carry no name in the narration (cheque clearing, IMPS, transfer reference); they are included because they continue the same series at similar amounts. Credits with namesAnotherParty=true are transfers narrated with a different name that fill a month otherwise without a credit; name that party and say the link must be confirmed. The statement cannot prove who paid them; say so once and that the cheque/IMPS remitter records or the payer's own records confirm them. Months without a credit may have been paid in cash or by a cheque deposited elsewhere.",
  };
}

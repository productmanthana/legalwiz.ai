import { round2 } from "./finance";
import { parseDate } from "./statementImport";
import type { RowCheck, TxnRow } from "./statementRows";

/**
 * Arithmetic checks for statement rows. The running balance is the trust boundary:
 * a statement is reported complete only when every row agrees with the balance printed
 * beside it; otherwise each gap is named with its page and amount. Rows the balance
 * proves are not transactions are left out; a missing row is never invented.
 */
export type Reader = "code" | "reader_a" | "reader_b" | "both" | "reread" | "user";
export type ReadRow = TxnRow & { page: number; reader: Reader; flag?: string | null };
export type CheckedRow = ReadRow & { check: RowCheck; rowNo: number | null };

export type Break = {
  page: number;
  rowNo: number | null;
  expected: number;
  printed: number;
  /** printed − expected: positive = a credit of this amount is unaccounted, negative = a debit. */
  gap: number;
  kind: "row" | "between_pages" | "printed_total";
  note?: string;
};

export type TallyStatus = "ties" | "does_not_tie" | "not_checkable";
export type TallyData = {
  status: TallyStatus;
  openingBalance: number | null;
  closingBalance: number | null;
  rowCount: number;
  totalDebit: number;
  totalCredit: number;
  printedTotalDebit: number | null;
  printedTotalCredit: number | null;
  breaks: Break[];
  flaggedRows: number;
  editedRows: number;
  readers: string[];
  warnings: string[];
  /** Each page was checked as its own statement (workbook with several statement sheets). */
  separatePages: boolean;
};

const near = (a: number, b: number) => Math.abs(a - b) < 0.015;
const amt = (r: TxnRow) => ({ dr: r.debit ?? 0, cr: r.credit ?? 0 });
const sameRow = (a: TxnRow, b: TxnRow) =>
  a.kind === b.kind && a.date === b.date && a.debit === b.debit && a.credit === b.credit && a.balance === b.balance;

/** Does row r follow from balance prev (amount in its column, or in the other column)? */
function tiesFrom(prev: number, r: TxnRow): boolean {
  if (r.balance == null) return false;
  const { dr, cr } = amt(r);
  return near(prev + cr - dr, r.balance) || near(prev + dr - cr, r.balance);
}

export type ChainOptions = {
  /** After a person has edited rows: report mismatches only; never drop a row or swap its columns. */
  strict?: boolean;
  /** Workbooks: every sheet is its own statement, so the balance does not carry from one sheet to the next. */
  resetAtPage?: boolean;
};

export type ChainResult = {
  /** Rows kept, in order (copies), each with its check. */
  rows: (ReadRow & { check: RowCheck })[];
  /** For each kept row, its index in the input. */
  source: number[];
  /** Lines read as transactions that the balance proves are not (repeats, balance figures read as rows). */
  dropped: ReadRow[];
  /** `index` points into `rows`. */
  breaks: (Break & { index: number })[];
  openingBalance: number | null;
  closingBalance: number | null;
  totalDebit: number;
  totalCredit: number;
  printedTotalDebit: number | null;
  printedTotalCredit: number | null;
  /** At least one row was checked against a printed balance. */
  checkable: boolean;
  notes: string[];
};

/**
 * Walks rows in statement order checking previous balance + credit − debit = balance.
 * Unless strict: an amount in the wrong column is moved, an exact repeat is dropped, a line the
 * balance proves is not a transaction is dropped, and a balance figure misread on a row whose
 * amount is proven by the next row is corrected. Everything else is a named gap.
 */
export function checkChain(input: ReadRow[], opts: ChainOptions = {}): ChainResult {
  const strict = !!opts.strict;
  const rows = input.map((r) => ({ ...r, check: "unchecked" as RowCheck }));
  const out: ChainResult["rows"] = [];
  const source: number[] = [];
  const dropped: ReadRow[] = [];
  const breaks: ChainResult["breaks"] = [];
  const notes: string[] = [];
  const totals: { row: ReadRow; cumDr: number; cumCr: number; pageDr: number; pageCr: number }[] = [];
  let prev: number | null = null;
  let opening: number | null = null;
  let cumDr = 0;
  let cumCr = 0;
  let pageDr = 0;
  let pageCr = 0;
  let page = rows[0]?.page ?? 1;
  let checkable = false;
  let lastTxn: ReadRow | null = null;

  const nextBalanced = (from: number) => {
    for (let j = from; j < rows.length; j++) {
      const n = rows[j]!;
      if (opts.resetAtPage && n.page !== rows[from - 1]!.page) return null;
      if (n.kind === "txn" && n.balance != null) return n;
    }
    return null;
  };

  rows.forEach((r, i) => {
    if (r.page !== page) {
      page = r.page;
      pageDr = 0;
      pageCr = 0;
      if (opts.resetAtPage) prev = null;
    }
    if (r.kind !== "txn") {
      r.check = "summary";
      if (r.kind === "total") {
        if (r.debit != null || r.credit != null) totals.push({ row: r, cumDr, cumCr, pageDr, pageCr });
      } else if (r.balance != null) {
        if (prev == null) {
          if (opening == null) opening = r.balance;
          prev = r.balance;
        } else if (!near(prev, r.balance)) {
          // A brought/carried-forward figure that differs from the running balance: when the next
          // row still follows from the running balance, the figure itself was misread.
          const n = nextBalanced(i + 1);
          if (!(n && tiesFrom(prev, n))) {
            breaks.push({ index: out.length, page: r.page, rowNo: null, expected: prev, printed: r.balance, gap: round2(r.balance - prev), kind: "between_pages" });
            prev = r.balance;
          }
        }
      }
      out.push(r);
      source.push(i);
      return;
    }
    const { dr, cr } = amt(r);
    const keep = () => {
      cumDr = round2(cumDr + (r.debit ?? 0));
      cumCr = round2(cumCr + (r.credit ?? 0));
      pageDr = round2(pageDr + (r.debit ?? 0));
      pageCr = round2(pageCr + (r.credit ?? 0));
      lastTxn = r;
      out.push(r);
      source.push(i);
    };
    if (r.balance == null) {
      r.check = "unchecked";
      if (prev != null) prev = round2(prev + cr - dr);
      keep();
      return;
    }
    if (prev == null) {
      r.check = "opening";
      if (opening == null) opening = round2(r.balance - cr + dr);
      prev = r.balance;
      keep();
      return;
    }
    if (near(prev + cr - dr, r.balance)) {
      r.check = "ok";
      checkable = true;
      prev = r.balance;
      keep();
      return;
    }
    if (!strict && near(prev + dr - cr, r.balance)) {
      [r.debit, r.credit] = [r.credit, r.debit];
      r.check = "corrected";
      checkable = true;
      prev = r.balance;
      keep();
      return;
    }
    const n = nextBalanced(i + 1);
    if (!strict) {
      if (lastTxn && sameRow(lastTxn, r)) {
        dropped.push(r);
        return;
      }
      // The next row follows straight from the balance before this one: this line added nothing,
      // so it is not a transaction (a balance or total figure read as a row).
      if (n && tiesFrom(prev, n)) {
        dropped.push(r);
        return;
      }
    }
    // The next row follows from this row's amount but not from its printed balance:
    // the amount is right and only the balance figure was misread.
    const implied = round2(prev + cr - dr);
    if (n && (dr || cr) && tiesFrom(implied, n) && !tiesFrom(r.balance, n)) {
      checkable = true;
      if (!strict) {
        r.flag = `Balance read as ${r.balance.toFixed(2)}; the rows before and after give ${implied.toFixed(2)}`;
        r.balance = implied;
        r.check = "corrected";
      } else {
        r.check = "review";
        breaks.push({ index: out.length, page: r.page, rowNo: null, expected: implied, printed: r.balance, gap: round2(r.balance - implied), kind: "row", note: "Only this row's balance figure disagrees; the next row follows from its amount." });
      }
      prev = implied;
      keep();
      return;
    }
    r.check = "review";
    checkable = true;
    breaks.push({ index: out.length, page: r.page, rowNo: null, expected: implied, printed: r.balance, gap: round2(r.balance - implied), kind: "row" });
    prev = r.balance;
    keep();
  });

  // Printed totals: the last total line is compared with the rows' own totals (a page total is ignored).
  let printedTotalDebit: number | null = null;
  let printedTotalCredit: number | null = null;
  const last = totals[totals.length - 1];
  if (last) {
    const agrees = (dr: number, cr: number) => (last.row.debit == null || near(last.row.debit, dr)) && (last.row.credit == null || near(last.row.credit, cr));
    const isPageTotal = !agrees(last.cumDr, last.cumCr) && agrees(last.pageDr, last.pageCr);
    if (!isPageTotal) {
      printedTotalDebit = last.row.debit;
      printedTotalCredit = last.row.credit;
      if (!agrees(last.cumDr, last.cumCr)) {
        const lines: string[] = [];
        if (last.row.debit != null && !near(last.row.debit, last.cumDr)) lines.push(`debits: printed total ${last.row.debit.toFixed(2)}, rows add up to ${last.cumDr.toFixed(2)}`);
        if (last.row.credit != null && !near(last.row.credit, last.cumCr)) lines.push(`credits: printed total ${last.row.credit.toFixed(2)}, rows add up to ${last.cumCr.toFixed(2)}`);
        if (checkable && breaks.length === 0) {
          notes.push(`The printed total line differs from the rows (${lines.join("; ")}), although every row agrees with the running balance. Check the total line on the original.`);
        } else if (!checkable) {
          if (last.row.debit != null && !near(last.row.debit, last.cumDr))
            breaks.push({ index: out.length - 1, page: last.row.page, rowNo: null, expected: last.cumDr, printed: last.row.debit, gap: round2(last.cumDr - last.row.debit), kind: "printed_total", note: "Total of debits" });
          if (last.row.credit != null && !near(last.row.credit, last.cumCr))
            breaks.push({ index: out.length - 1, page: last.row.page, rowNo: null, expected: last.cumCr, printed: last.row.credit, gap: round2(last.row.credit - last.cumCr), kind: "printed_total", note: "Total of credits" });
        }
      }
    }
  }
  if (dropped.length) notes.push(`${dropped.length} line(s) read as transactions were left out because the running balance proves they are not transactions (repeated lines or balance figures).`);
  return { rows: out, source, dropped, breaks, openingBalance: opening, closingBalance: prev, totalDebit: cumDr, totalCredit: cumCr, printedTotalDebit, printedTotalCredit, checkable, notes };
}

/** Number of gaps when rows are walked from balance prev, and the balance at the end. */
export function countBreaks(prev: number | null, rows: TxnRow[]): { breaks: number; end: number | null } {
  let breaks = 0;
  for (const r of rows) {
    if (r.kind !== "txn") {
      if (r.kind !== "total" && r.balance != null) {
        if (prev != null && !near(prev, r.balance)) breaks++;
        prev = r.balance;
      }
      continue;
    }
    const { dr, cr } = amt(r);
    if (r.balance == null) {
      if (prev != null) prev = round2(prev + cr - dr);
      continue;
    }
    if (prev != null && !tiesFrom(prev, r)) breaks++;
    prev = r.balance;
  }
  return { breaks, end: prev };
}

export type FinalizeOptions = ChainOptions & { readers?: string[]; warnings?: string[]; editedRows?: number; keepOrder?: boolean };

/** A row a person should look at: it disagrees with the balance, or carries a reader's doubt. */
export const needsReview = (r: { check?: RowCheck | string; flag?: string | null; isConfirmed?: boolean }) => !r.isConfirmed && (r.check === "review" || !!r.flag);

/** Notes that describe the current state of the rows (recomputed on every check) rather than how they were read. */
export const isStateNote = (w: string) => w.startsWith("The printed total line differs") || w.startsWith("No running balance is printed");

function tallyFrom(chain: ChainResult, rows: CheckedRow[], opts: FinalizeOptions, extraWarnings: string[]): TallyData {
  const txns = rows.filter((r) => r.kind === "txn");
  const breaks: Break[] = chain.breaks.map(({ index, ...b }) => {
    const at = rows[index];
    return { ...b, rowNo: b.kind === "row" ? at?.rowNo ?? null : rows.slice(index).find((r) => r.rowNo != null)?.rowNo ?? null };
  });
  const totalsAgree = chain.printedTotalDebit != null || chain.printedTotalCredit != null;
  const status: TallyStatus = breaks.length ? "does_not_tie" : chain.checkable ? "ties" : totalsAgree && txns.length ? "ties" : "not_checkable";
  const warnings = [...(opts.warnings ?? []), ...extraWarnings, ...chain.notes];
  if (status === "ties" && !chain.checkable) warnings.push("No running balance is printed on this statement; the rows agree with its printed totals.");
  return {
    status,
    openingBalance: chain.openingBalance,
    closingBalance: chain.closingBalance,
    rowCount: txns.length,
    totalDebit: chain.totalDebit,
    totalCredit: chain.totalCredit,
    printedTotalDebit: chain.printedTotalDebit,
    printedTotalCredit: chain.printedTotalCredit,
    breaks,
    flaggedRows: txns.filter(needsReview).length,
    editedRows: opts.editedRows ?? 0,
    readers: opts.readers ?? [],
    warnings: [...new Set(warnings)],
    separatePages: !!opts.resetAtPage,
  };
}

/**
 * Final check of a freshly read statement: picks the reading order (some statements list the
 * newest entry first), numbers the transaction rows 1..N and produces the tally.
 */
export function finalizeStatement(input: ReadRow[], opts: FinalizeOptions = {}): { rows: CheckedRow[]; tally: TallyData } {
  let chain = checkChain(input, opts);
  const extra: string[] = [];
  const balanced = input.filter((r) => r.kind === "txn" && r.balance != null).length;
  if (!opts.strict && !opts.keepOrder && balanced >= 3 && chain.breaks.length > Math.max(1, balanced * 0.3)) {
    const reversed = checkChain([...input].reverse(), opts);
    if (reversed.breaks.length * 2 < chain.breaks.length) {
      chain = reversed;
      extra.push("This statement lists the newest entry first; rows were put in date order (oldest first) for the balance check.");
    }
  }
  let no = 0;
  const rows: CheckedRow[] = chain.rows.map((r) => ({ ...r, rowNo: r.kind === "txn" ? ++no : null }));
  return { rows, tally: tallyFrom(chain, rows, opts, extra) };
}

/**
 * Re-checks stored rows after a person corrected, added or removed one. Rows keep their numbers
 * and values; only each row's check and the tally are recomputed.
 */
export function recheckStatement<T extends ReadRow & { rowNo: number | null; isConfirmed?: boolean }>(
  input: T[],
  opts: FinalizeOptions = {},
): { checks: RowCheck[]; tally: TallyData } {
  const chain = checkChain(input, { ...opts, strict: true });
  const rows: CheckedRow[] = chain.rows.map((r, i) => ({ ...r, rowNo: input[chain.source[i]!]!.rowNo }));
  const tally = tallyFrom(chain, rows, opts, []);
  tally.flaggedRows = rows.filter((r, i) => r.kind === "txn" && needsReview({ ...r, isConfirmed: input[chain.source[i]!]!.isConfirmed })).length;
  return { checks: chain.rows.map((r) => r.check), tally };
}

/* ───────────────────────── Two-reader merge ───────────────────────── */

const isoDate = (r: TxnRow) => parseDate(r.date);
const sameAmounts = (a: TxnRow, b: TxnRow) => a.debit === b.debit && a.credit === b.credit;
const swappedAmounts = (a: TxnRow, b: TxnRow) => a.debit === b.credit && a.credit === b.debit;
const hasAmount = (r: TxnRow) => r.debit != null || r.credit != null;

/** Do two readers' rows describe the same printed line? */
function matches(a: TxnRow, b: TxnRow): boolean {
  if (a.kind !== b.kind) return false;
  if (a.balance != null && b.balance != null && near(a.balance, b.balance)) return true;
  if (a.kind !== "txn") return a.balance == null && b.balance == null;
  if (!hasAmount(a) || !(sameAmounts(a, b) || swappedAmounts(a, b))) return false;
  const da = isoDate(a);
  const db = isoDate(b);
  return !da || !db || da === db;
}

/** Longest common subsequence of the two readings: pairs [indexA, indexB] of matching lines. */
function align(a: TxnRow[], b: TxnRow[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const len = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) len[i]![j] = matches(a[i]!, b[j]!) ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (matches(a[i]!, b[j]!) && len[i]![j] === len[i + 1]![j + 1]! + 1) pairs.push([i++, j++]);
    else if (len[i + 1]![j]! >= len[i]![j + 1]!) i++;
    else j++;
  }
  return pairs;
}

const fmt = (n: number | null) => (n == null ? "blank" : n.toFixed(2));

/** One printed line seen by both readers: where they differ, the running balance decides. */
function mergePair(a: TxnRow, b: TxnRow, prev: number | null, page: number): ReadRow {
  const out: ReadRow = { ...a, particulars: a.particulars || b.particulars, ref: a.ref || b.ref, date: a.date || b.date, page, reader: "both", flag: null };
  if (a.kind !== "txn") return { ...out, balance: a.balance ?? b.balance, debit: a.debit ?? b.debit, credit: a.credit ?? b.credit };
  const flags: string[] = [];
  const amountsAgree = sameAmounts(a, b);
  const balancesAgree = a.balance === b.balance || (a.balance != null && b.balance != null && near(a.balance, b.balance));
  if (!amountsAgree || !balancesAgree) {
    // Try each reader's amounts with each reader's balance; the first that follows from the balance before wins.
    const options: { src: TxnRow; bal: number | null }[] = [];
    for (const src of [a, b]) for (const bal of [a.balance, b.balance]) options.push({ src, bal });
    const exact = prev == null ? undefined : options.find((o) => o.bal != null && near(prev + (o.src.credit ?? 0) - (o.src.debit ?? 0), o.bal));
    const swapped = prev == null || exact ? undefined : options.find((o) => o.bal != null && near(prev + (o.src.debit ?? 0) - (o.src.credit ?? 0), o.bal));
    const pick = exact ?? swapped;
    if (pick) {
      out.debit = pick.src.debit;
      out.credit = pick.src.credit;
      out.balance = pick.bal;
      out.reader = pick.src === a ? "reader_a" : "reader_b";
      if (amountsAgree) out.reader = "both";
    } else {
      if (!amountsAgree && !swappedAmounts(a, b)) flags.push(`The two readers read different amounts (other reading: debit ${fmt(b.debit)}, credit ${fmt(b.credit)})`);
      if (!balancesAgree) flags.push(`The two readers read different balances (other reading: ${fmt(b.balance)})`);
      out.reader = "reader_a";
    }
  }
  const da = isoDate(a);
  const db = isoDate(b);
  if (da && db && da !== db) flags.push(`The two readers read different dates (other reading: ${b.date})`);
  else if (!da && db) out.date = b.date;
  out.flag = flags.length ? flags.join("; ") : null;
  return out;
}

type Tagged = { row: TxnRow; reader: "reader_a" | "reader_b" };

/**
 * Lines between two agreed points that the readers read differently. Searches for a selection of
 * the two readings (order kept) in which every row follows from the one before and the next agreed
 * row follows from the last. Returns null when there is none.
 */
function tyingPath(ra: TxnRow[], rb: TxnRow[], prev: number, next: TxnRow): Tagged[] | null {
  if (ra.length + rb.length > 16) return null;
  const seen = new Set<string>();
  let best: Tagged[] | null = null;
  const walk = (i: number, j: number, bal: number, taken: Tagged[]): void => {
    const key = `${i}:${j}:${bal.toFixed(2)}:${taken.length}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (i === ra.length && j === rb.length) {
      if (tiesFrom(bal, next) && (!best || taken.length > best.length)) best = [...taken];
      return;
    }
    const step = (row: TxnRow, reader: Tagged["reader"], ni: number, nj: number) => {
      if (row.kind !== "txn") {
        if (row.balance == null || near(row.balance, bal) || row.kind === "total") walk(ni, nj, bal, [...taken, { row, reader }]);
      } else if (row.balance == null) {
        walk(ni, nj, round2(bal + (row.credit ?? 0) - (row.debit ?? 0)), [...taken, { row, reader }]);
      } else if (tiesFrom(bal, row)) {
        walk(ni, nj, row.balance, [...taken, { row, reader }]);
      }
      walk(ni, nj, bal, taken); // leave this line out
    };
    if (i < ra.length) step(ra[i]!, "reader_a", i + 1, j);
    if (j < rb.length) step(rb[j]!, "reader_b", i, j + 1);
  };
  walk(0, 0, prev, []);
  return best;
}

export type MergeResult = { rows: ReadRow[]; recovered: number; conflicts: number; leftOut: number };

/**
 * Merges two independent readings of one page. Lines both readers saw are kept once; where they
 * differ, the running balance decides. A line only one reader saw is kept when it makes the
 * balance agree (a row the other reader missed), left out when the balance proves it is not a
 * transaction, and otherwise kept and flagged for a person to check.
 */
export function mergeReaders(a: TxnRow[], b: TxnRow[] | null, prevBalance: number | null, page: number): MergeResult {
  if (!b) return { rows: a.map((r) => ({ ...r, page, reader: "reader_a" as const, flag: null })), recovered: 0, conflicts: 0, leftOut: 0 };
  const pairs = align(a, b);
  const rows: ReadRow[] = [];
  let prev = prevBalance;
  let recovered = 0;
  let conflicts = 0;
  let leftOut = 0;
  const push = (r: ReadRow) => {
    rows.push(r);
    prev = countBreaks(prev, [r]).end;
  };
  const tag = (r: TxnRow, reader: Tagged["reader"], flag: string | null = null): ReadRow => ({ ...r, page, reader, flag });

  const between = (ra: TxnRow[], rb: TxnRow[], next: TxnRow | null) => {
    if (!ra.length && !rb.length) return;
    if (prev != null && next) {
      const path = tyingPath(ra, rb, prev, next);
      if (path) {
        recovered += path.filter((p) => p.reader === "reader_b" && p.row.kind === "txn").length;
        leftOut += Math.max(0, Math.max(ra.length, rb.length) - path.length);
        for (const p of path) push(tag(p.row, p.reader));
        return;
      }
    }
    const score = (list: TxnRow[]) => countBreaks(prev, next ? [...list, next] : list).breaks;
    if (!ra.length || !rb.length) {
      const list = ra.length ? ra : rb;
      const reader: Tagged["reader"] = ra.length ? "reader_a" : "reader_b";
      const keep = score(list);
      if (keep === 0) {
        if (reader === "reader_b") recovered += list.filter((r) => r.kind === "txn").length;
        for (const r of list) push(tag(r, reader, prev == null && r.kind === "txn" && r.balance == null ? "Only one reader saw this row and it has no balance to confirm it" : null));
      } else {
        conflicts += list.length;
        for (const r of list) push(tag(r, reader, r.kind === "txn" ? "Only one reader saw this row and the balance does not confirm it" : null));
      }
      return;
    }
    const sa = score(ra);
    const sb = score(rb);
    if (sa === 0 || sb === 0) {
      const useA = sa === 0;
      for (const r of useA ? ra : rb) push(tag(r, useA ? "reader_a" : "reader_b"));
      return;
    }
    const useA = sa <= sb;
    conflicts += (useA ? ra : rb).length;
    for (const r of useA ? ra : rb) push(tag(r, useA ? "reader_a" : "reader_b", r.kind === "txn" ? "The two readers read this part of the page differently and neither reading agrees with the balance" : null));
  };

  let ai = 0;
  let bi = 0;
  for (const [pa, pb] of pairs) {
    between(a.slice(ai, pa), b.slice(bi, pb), a[pa]!);
    const merged = mergePair(a[pa]!, b[pb]!, prev, page);
    if (merged.flag) conflicts++;
    push(merged);
    ai = pa + 1;
    bi = pb + 1;
  }
  between(a.slice(ai), b.slice(bi), null);
  return { rows, recovered, conflicts, leftOut: Math.max(0, leftOut) };
}

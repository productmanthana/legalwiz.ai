import { describe, expect, it } from "vitest";
import { finalizeStatement, mergeReaders, recheckStatement, type ReadRow } from "../statementCheck";
import type { TxnRow } from "../statementRows";
import { makeRows, type FixtureRow } from "./fixtures";

const txn = (r: FixtureRow): TxnRow => ({ date: r.date, ref: r.ref ?? "", particulars: r.particulars, debit: r.debit ?? null, credit: r.credit ?? null, balance: r.balance, kind: "txn" });
const read = (rows: FixtureRow[], perPage = 25): ReadRow[] => rows.map((r, i) => ({ ...txn(r), page: Math.floor(i / perPage) + 1, reader: "code" as const }));
const amountOf = (r: FixtureRow) => r.debit ?? r.credit ?? 0;

describe("balance check of a freshly read statement", () => {
  it("reports a statement whose every row follows from the one before as tying", () => {
    const src = makeRows(120);
    const { rows, tally } = finalizeStatement(read(src));
    expect(tally.status).toBe("ties");
    expect(tally.rowCount).toBe(120);
    expect(tally.breaks).toEqual([]);
    expect(tally.closingBalance).toBe(src[119]!.balance);
    expect(rows.filter((r) => r.kind === "txn").map((r) => r.rowNo)).toEqual(Array.from({ length: 120 }, (_, i) => i + 1));
  });

  it("names the page, the row and the amount when a row was dropped in reading", () => {
    const src = makeRows(120);
    const missing = src[61]!; // on page 3
    const { tally } = finalizeStatement(read(src).filter((_, i) => i !== 61));
    expect(tally.status).toBe("does_not_tie");
    expect(tally.rowCount).toBe(119);
    expect(tally.breaks).toHaveLength(1);
    const gap = tally.breaks[0]!;
    expect(gap.page).toBe(3);
    expect(gap.rowNo).toBe(62); // the row after the hole now carries number 62
    expect(Math.abs(gap.gap)).toBeCloseTo(amountOf(missing), 2);
    expect(gap.gap > 0).toBe(!!missing.credit); // positive gap = a credit is unaccounted
  });

  it("reports one gap per dropped row when several are missing", () => {
    const src = makeRows(200);
    const dropped = [10, 77, 150];
    const { tally } = finalizeStatement(read(src).filter((_, i) => !dropped.includes(i)));
    expect(tally.status).toBe("does_not_tie");
    expect(tally.breaks.map((b) => Math.abs(b.gap))).toEqual(dropped.map((i) => amountOf(src[i]!)));
  });

  it("moves an amount read into the wrong column and still ties", () => {
    const src = makeRows(40);
    const rows = read(src).map((r, i) => (i === 12 || i === 30 ? { ...r, debit: r.credit, credit: r.debit } : r));
    const out = finalizeStatement(rows);
    expect(out.tally.status).toBe("ties");
    expect(out.rows[12]!.check).toBe("corrected");
    expect(out.rows[12]!.debit).toBe(src[12]!.debit ?? null);
    expect(out.rows[12]!.credit).toBe(src[12]!.credit ?? null);
    expect(out.tally.totalDebit).toBeCloseTo(src.reduce((s, r) => s + (r.debit ?? 0), 0), 2);
  });

  it("leaves out a balance figure that was read as a transaction", () => {
    const src = makeRows(40);
    const rows = read(src);
    // A "carried forward" figure read as if it were a credit of that amount.
    rows.splice(25, 0, { date: src[24]!.date, ref: "", particulars: "CARRIED FORWARD", debit: null, credit: src[24]!.balance, balance: src[24]!.balance, kind: "txn", page: 1, reader: "code" });
    const out = finalizeStatement(rows);
    expect(out.tally.status).toBe("ties");
    expect(out.tally.rowCount).toBe(40);
    expect(out.rows.some((r) => r.particulars === "CARRIED FORWARD")).toBe(false);
    expect(out.tally.warnings.join(" ")).toMatch(/left out/);
  });

  it("drops a row read twice at a page break", () => {
    const src = makeRows(30);
    const rows = read(src);
    rows.splice(11, 0, { ...rows[10]! });
    const out = finalizeStatement(rows);
    expect(out.tally.status).toBe("ties");
    expect(out.tally.rowCount).toBe(30);
  });

  it("checks brought-forward lines against the running balance", () => {
    const src = makeRows(50);
    const rows = read(src, 25);
    rows.splice(25, 0, { date: "", ref: "", particulars: "Brought Forward", debit: null, credit: null, balance: src[24]!.balance + 1000, kind: "brought_forward", page: 2, reader: "code" });
    const wrong = finalizeStatement(rows.filter((_, i) => i !== 24));
    expect(wrong.tally.status).toBe("does_not_tie");
    expect(wrong.tally.breaks.some((b) => b.kind === "between_pages")).toBe(true);
  });

  it("compares the printed total line with the rows", () => {
    const src = makeRows(30);
    const dr = src.reduce((s, r) => s + (r.debit ?? 0), 0);
    const cr = src.reduce((s, r) => s + (r.credit ?? 0), 0);
    const total = (d: number, c: number): ReadRow => ({ date: "", ref: "", particulars: "Grand Total", debit: Math.round(d * 100) / 100, credit: Math.round(c * 100) / 100, balance: null, kind: "total", page: 2, reader: "code" });
    const ok = finalizeStatement([...read(src), total(dr, cr)]);
    expect(ok.tally.status).toBe("ties");
    expect(ok.tally.printedTotalDebit).toBeCloseTo(dr, 2);
    // No running balance printed: the totals are the only check, and a dropped row shows as a gap in them.
    const noBalance = read(src).map((r) => ({ ...r, balance: null }));
    const tied = finalizeStatement([...noBalance, total(dr, cr)]);
    expect(tied.tally.status).toBe("ties");
    const short = finalizeStatement([...noBalance.filter((_, i) => i !== 7), total(dr, cr)]);
    expect(short.tally.status).toBe("does_not_tie");
    expect(short.tally.breaks[0]!.kind).toBe("printed_total");
    expect(Math.abs(short.tally.breaks[0]!.gap)).toBeCloseTo(amountOf(src[7]!), 2);
  });

  it("says a statement with no balance and no totals cannot be checked", () => {
    const out = finalizeStatement(read(makeRows(10)).map((r) => ({ ...r, balance: null })));
    expect(out.tally.status).toBe("not_checkable");
    expect(out.tally.rowCount).toBe(10);
  });

  it("reads a newest-first statement in date order", () => {
    const src = makeRows(40);
    const out = finalizeStatement(read(src).reverse());
    expect(out.tally.status).toBe("ties");
    expect(out.rows[0]!.date).toBe(src[0]!.date);
  });
});

describe("re-check after a correction by hand", () => {
  it("never drops or changes a row, and ties once the missing row is added", () => {
    const src = makeRows(30);
    const first = finalizeStatement(read(src).filter((_, i) => i !== 14));
    expect(first.tally.status).toBe("does_not_tie");
    const stored = first.rows.map((r) => ({ ...r, isConfirmed: false }));
    const before = recheckStatement(stored);
    expect(before.tally.status).toBe("does_not_tie");
    expect(before.checks).toHaveLength(stored.length);
    // The person adds the missing row where the gap is.
    stored.splice(14, 0, { ...txn(src[14]!), page: 1, reader: "user", check: "unchecked", rowNo: 30, isConfirmed: true });
    const after = recheckStatement(stored, { editedRows: 1 });
    expect(after.tally.status).toBe("ties");
    expect(after.tally.rowCount).toBe(30);
    expect(after.tally.editedRows).toBe(1);
  });
});

describe("two readers of one scanned page", () => {
  const page = makeRows(24).map(txn);
  const prev = 25000;

  it("keeps each line once when both readers agree", () => {
    const m = mergeReaders(page, page.map((r) => ({ ...r })), prev, 1);
    expect(m.rows).toHaveLength(24);
    expect(m.conflicts).toBe(0);
    expect(m.rows.every((r) => r.reader === "both")).toBe(true);
    expect(finalizeStatement(m.rows).tally.status).toBe("ties");
  });

  it("recovers a row one reader missed", () => {
    const a = page.filter((_, i) => i !== 9);
    const m = mergeReaders(a, page, prev, 1);
    expect(m.rows).toHaveLength(24);
    expect(m.recovered).toBe(1);
    expect(finalizeStatement(m.rows).tally.status).toBe("ties");
    const b = mergeReaders(page, a, prev, 1);
    expect(b.rows).toHaveLength(24);
    expect(finalizeStatement(b.rows).tally.status).toBe("ties");
  });

  it("lets the running balance decide when the readers read different amounts", () => {
    const a = page.map((r, i) => (i === 5 ? { ...r, [r.debit ? "debit" : "credit"]: (r.debit ?? r.credit)! + 3000 } : r));
    const m = mergeReaders(a, page, prev, 1);
    expect(m.rows[5]!.debit).toBe(page[5]!.debit);
    expect(m.rows[5]!.credit).toBe(page[5]!.credit);
    expect(finalizeStatement(m.rows).tally.status).toBe("ties");
  });

  it("flags a row only one reader saw when the balance does not confirm it", () => {
    const stray: TxnRow = { date: "15/04/2021", ref: "", particulars: "STRAY LINE", debit: 123.45, credit: null, balance: 999999, kind: "txn" };
    const a = [...page.slice(0, 8), stray, ...page.slice(8)];
    const m = mergeReaders(a, page, prev, 1);
    const out = finalizeStatement(m.rows);
    // Either the stray line is proven not to be a transaction and left out, or it is kept and flagged — never silently counted.
    const kept = out.rows.find((r) => r.particulars === "STRAY LINE");
    if (kept) expect(kept.flag || kept.check === "review").toBeTruthy();
    else expect(out.tally.status).toBe("ties");
  });

  it("does not invent a row both readers missed: the gap is reported", () => {
    const a = page.filter((_, i) => i !== 9);
    const m = mergeReaders(a, a.map((r) => ({ ...r })), prev, 1);
    const out = finalizeStatement(m.rows);
    expect(out.tally.rowCount).toBe(23);
    expect(out.tally.status).toBe("does_not_tie");
    expect(Math.abs(out.tally.breaks[0]!.gap)).toBeCloseTo((page[9]!.debit ?? page[9]!.credit)!, 2);
  });
});

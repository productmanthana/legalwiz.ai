import { describe, expect, it } from "vitest";
import { mapAllRows, mappingTables, type Classifier, type MapRow } from "../statementMapping";

const rows = (n: number): MapRow[] =>
  Array.from({ length: n }, (_, i) => ({ no: i + 1, page: Math.floor(i / 30) + 1, date: "01/04/2021", ref: "", particulars: `NEFT PARTY ${i + 1}`, debit: i % 2 ? 1000 + i : null, credit: i % 2 ? null : 2000 + i }));
const headFor = (r: MapRow) => (r.credit ? "business_income" : "household_expenditure");

describe("mapping every row of a statement", () => {
  it("covers every row when the model answers all of them", async () => {
    const all: Classifier = async (batch) => batch.map((r) => ({ no: r.no, category: headFor(r), party: "X", reason: "test" }));
    const { results, coverage } = await mapAllRows(rows(250), all);
    expect(coverage).toMatchObject({ total: 250, mapped: 250, unmapped: [] });
    expect(results.size).toBe(250);
  });

  it("asks again for rows the model skipped", async () => {
    let calls = 0;
    const skipsSome: Classifier = async (batch) => {
      calls++;
      // First pass: answers only every other row. Second pass: answers everything it is given.
      return batch.filter((r, i) => calls > 5 || i % 2 === 0).map((r) => ({ no: r.no, category: headFor(r), reason: "test" }));
    };
    const { coverage } = await mapAllRows(rows(250), skipsSome);
    expect(coverage.mapped).toBe(250);
    expect(coverage.unmapped).toEqual([]);
    expect(calls).toBeGreaterThan(5);
  });

  it("lists rows that still have no result instead of dropping them", async () => {
    const never = new Set([7, 120, 249]);
    const stubborn: Classifier = async (batch) => batch.filter((r) => !never.has(r.no)).map((r) => ({ no: r.no, category: headFor(r), reason: "test" }));
    const { results, coverage } = await mapAllRows(rows(250), stubborn);
    expect(coverage.total).toBe(250);
    expect(coverage.mapped).toBe(247);
    expect(coverage.unmapped).toEqual([7, 120, 249]);
    expect(results.size).toBe(250); // every row has a result, mapped or not
    expect(results.get(120)).toMatchObject({ category: null, by: "none" });
  });

  it("keeps going when a whole batch fails", async () => {
    let first = true;
    const flaky: Classifier = async (batch) => {
      if (first) {
        first = false;
        throw new Error("timeout");
      }
      return batch.map((r) => ({ no: r.no, category: headFor(r), reason: "test" }));
    };
    const { coverage } = await mapAllRows(rows(130), flaky);
    expect(coverage.mapped).toBe(130);
  });

  it("rejects heads that do not exist or do not fit the direction, and uses the keyword rules as a fallback", async () => {
    const list: MapRow[] = [
      { no: 1, page: 1, date: "", ref: "", particulars: "ATM WDL MG ROAD", debit: 5000, credit: null },
      { no: 2, page: 1, date: "", ref: "", particulars: "CHQ 00123", debit: 9000, credit: null },
      { no: 3, page: 1, date: "", ref: "", particulars: "IMPS 99887766", debit: null, credit: 40000 },
      { no: 4, page: 1, date: "", ref: "", particulars: "NEFT ACME LTD", debit: null, credit: 700 },
    ];
    const bad: Classifier = async () => [
      { no: 1, category: "made_up_head", reason: "" },
      { no: 2, category: "salary", reason: "" }, // salary cannot be a debit
      { no: 3, category: "unidentified", reason: "no name in narration" },
      { no: 4, category: "Business_Income", party: "ACME LTD", reason: "named company" },
      { no: 99, category: "salary", reason: "a row that was never sent" },
    ];
    const { results, coverage } = await mapAllRows(list, bad);
    expect(results.get(1)).toMatchObject({ category: "cash_withdrawal", by: "rule" });
    expect(results.get(2)).toMatchObject({ category: null });
    expect(results.get(3)).toMatchObject({ category: null, reason: "no name in narration" });
    expect(results.get(4)).toMatchObject({ category: "business_income", party: "ACME LTD", by: "ai" });
    expect(results.has(99)).toBe(false);
    expect(coverage).toMatchObject({ total: 4, mapped: 2, byRule: 1, unmapped: [2, 3] });
  });

  it("builds tables whose totals equal the rows, with unmapped rows shown", () => {
    const list = rows(10).map((r) => ({ ...r, category: r.no === 3 ? null : headFor(r), party: null, reason: null }));
    const { tables, byHead } = mappingTables(list);
    expect(byHead.reduce((s, g) => s + g.entries, 0)).toBe(10);
    expect(byHead.find((g) => g.head === "Not mapped")?.entries).toBe(1);
    expect(tables.rows.split("\n").filter((l) => /^\| \d+ \|/.test(l))).toHaveLength(10);
    expect(tables.summary).toContain("**10**");
  });
});

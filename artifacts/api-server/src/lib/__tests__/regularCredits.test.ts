import { describe, expect, it } from "vitest";
import { regularCredits, type StoredRow } from "../statementRows";
import { parseDate } from "../statementImport";

let no = 0;
const row = (date: string, particulars: string, credit: number | null, debit: number | null = null): StoredRow => ({
  documentId: 1,
  documentName: "statement.pdf",
  page: 1,
  no: ++no,
  date,
  isoDate: parseDate(date),
  ref: "",
  particulars,
  debit,
  credit,
  balance: null,
  kind: "txn",
});

// A wage paid by cheque, by NEFT through another person, by named transfer and by IMPS, beside a pension.
const rows: StoredRow[] = [
  row("03-01-2009", "BY PEN", 4307),
  row("08-09-2012", "BY INST 012996 : MICR OUT", 4036),
  row("05-10-2012", "BY INST 064504 : MICR OUT", 4036),
  row("30-10-2012", "Pension for Oct 12", 6575),
  row("04-12-2012", "BY INST 064519 : MICR OUT", 4192),
  row("03-12-2012", "6069923766003923/8966/376", 5000),
  row("03-12-2012", "6069923766003923/8966/376", null, 5000),
  row("22-01-2013", "SREE KALAVEERABHADRESWARA", 3036),
  row("06-02-2013", "NEFT:Mr VEERANAGOUDA RAM", 4107),
  row("19-03-2013", "BY SREE KALAVEERBHADRESHW", 4934),
  row("08-04-2013", "IMPSAB/418913003305/UBINO", 4744),
  row("14-07-2013", "IMPSAB/5014170001019/UBIN0", 4978),
  row("17-08-2013", "NEFT:EMPLOYEE PROVIDENT F", 3274),
  row("20-10-2013", "IMPSB/517111328/UBIN0", 500),
];

describe("regular credits from one payer", () => {
  it("joins the unnamed cheque, transfer and IMPS credits of the same series to the named ones", () => {
    const r = regularCredits(rows, { includeAny: ["kalaveerabhadreshwara", "kalaveera", "imps"] });
    if ("error" in r) throw new Error(r.error);
    expect(r.rows.map((x) => x.particulars)).toEqual([
      "BY INST 012996 : MICR OUT",
      "BY INST 064504 : MICR OUT",
      "BY INST 064519 : MICR OUT",
      "SREE KALAVEERABHADRESWARA",
      "NEFT:Mr VEERANAGOUDA RAM",
      "BY SREE KALAVEERBHADRESHW",
      "IMPSAB/418913003305/UBINO",
      "IMPSAB/5014170001019/UBIN0",
    ]);
    expect(r.namedCredits).toBe(2);
    expect(r.otherPartyTransfers).toBe(1);
    expect(r.total).toBe(4036 + 4036 + 4192 + 3036 + 4107 + 4934 + 4744 + 4978);
    expect(r.monthsWithoutCredit).toEqual(["2012-11", "2013-05", "2013-06"]);
    expect(r.finalDuesAfterSeries.rows.map((x) => x.credit)).toEqual([3274]);
  });

  it("leaves out pension, a same-day reversal, a far-off credit and a much smaller IMPS", () => {
    const r = regularCredits(rows, { includeAny: ["kalaveera"] });
    if ("error" in r) throw new Error(r.error);
    const kept = r.rows.map((x) => x.particulars).join("|");
    expect(kept).not.toMatch(/Pension|BY PEN|PROVIDENT|6069923766003923|IMPSB\/517111328/);
    expect(r.reversedSameDayLeftOut).toBe(1);
  });

  it("asks for a name when no credit names the payer", () => {
    expect("error" in regularCredits(rows, { includeAny: ["nobody"] })).toBe(true);
  });
});

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { finalizeStatement } from "../statementCheck";
import { readCsv, readPdfStatement, readWorkbook } from "../statementReaders";
import { makeRows, statementPdf, type FixtureRow, type PdfOptions } from "./fixtures";

const sum = (rows: FixtureRow[], k: "debit" | "credit") => Math.round(rows.reduce((s, r) => s + (r[k] ?? 0), 0) * 100) / 100;

async function readPdf(rows: FixtureRow[], o: PdfOptions) {
  const dir = await mkdtemp(path.join(tmpdir(), "stmt-test-"));
  try {
    const file = path.join(dir, "s.pdf");
    await writeFile(file, await statementPdf(rows, o));
    return finalizeStatement((await readPdfStatement(file)).rows);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe("digital PDF statements (read from the text layer, no AI)", () => {
  it("reads every row of a multi-page statement and ties", async () => {
    const src = makeRows(150);
    const { rows, tally } = await readPdf(src, { rowsPerPage: 40 });
    const txns = rows.filter((r) => r.kind === "txn");
    expect(txns).toHaveLength(150);
    expect(tally.status).toBe("ties");
    expect(tally.totalDebit).toBe(sum(src, "debit"));
    expect(tally.totalCredit).toBe(sum(src, "credit"));
    expect(tally.closingBalance).toBe(src[149]!.balance);
    expect(new Set(txns.map((r) => r.page)).size).toBe(4);
  });

  it("keeps wrapped narrations with their row and ignores carried/brought forward and total lines", async () => {
    const src = makeRows(70);
    const { rows, tally } = await readPdf(src, { rowsPerPage: 25, wrapEvery: 4, summaries: true });
    const txns = rows.filter((r) => r.kind === "txn");
    expect(txns).toHaveLength(70);
    expect(tally.status).toBe("ties");
    expect(tally.printedTotalDebit).toBe(sum(src, "debit"));
    expect(tally.printedTotalCredit).toBe(sum(src, "credit"));
    expect(txns[4]!.particulars).toContain("REF 77881 BANGALORE BRANCH");
    expect(txns[5]!.particulars).not.toContain("REF 77881");
    expect(rows.some((r) => r.kind === "brought_forward")).toBe(true);
  });

  it("reads continuation pages that do not repeat the column header", async () => {
    const src = makeRows(90);
    const { rows, tally } = await readPdf(src, { rowsPerPage: 30, headerOnEveryPage: false });
    expect(rows.filter((r) => r.kind === "txn")).toHaveLength(90);
    expect(tally.status).toBe("ties");
  });
});

describe("spreadsheet and CSV statements", () => {
  const grid = (src: FixtureRow[]) => [
    ["STATE BANK OF MYSURU"],
    ["Account No", "XXXX4521"],
    [],
    ["Txn Date", "Cheque No", "Description", "Debit", "Credit", "Balance"],
    ...src.map((r) => [r.date, r.ref ?? "", r.particulars, r.debit ?? "", r.credit ?? "", r.balance]),
  ];

  it("reads every row of an Excel statement, including rows the old importer would skip", () => {
    const src = makeRows(300);
    const g = grid(src);
    g.splice(40, 0, []); // a blank line in the middle
    g.splice(90, 0, ["", "", "Page Total", 1, 1, ""]);
    const ws = XLSX.utils.aoa_to_sheet(g);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Statement");
    const { rows } = readWorkbook(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
    const out = finalizeStatement(rows);
    expect(out.tally.rowCount).toBe(300);
    expect(out.tally.status).toBe("ties");
    expect(out.tally.totalCredit).toBe(sum(src, "credit"));
  });

  it("reads a CSV statement with Indian digit grouping and Dr/Cr balances", () => {
    const src = makeRows(25);
    const inr = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 }).format(n);
    const csv = ["Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance", ...src.map((r) => `${r.date},"${r.particulars}","${r.debit ? inr(r.debit) : ""}","${r.credit ? inr(r.credit) : ""}","${inr(r.balance)} Cr"`)].join("\n");
    const out = finalizeStatement(readCsv(csv));
    expect(out.tally.rowCount).toBe(25);
    expect(out.tally.status).toBe("ties");
  });
});

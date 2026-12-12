import PDFDocument from "pdfkit";

export type FixtureRow = { date: string; ref?: string; particulars: string; debit?: number; credit?: number; balance: number };

const inr = (n: number) => new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

/** Rows of a made-up savings account: `count` entries from an opening balance, every balance correct. */
export function makeRows(count: number, opening = 25000): FixtureRow[] {
  const names = ["NEFT-SBIN0001234-RAMESH TRADERS", "UPI/402211334455/KIRANA STORE", "ATM WDL 0045 MG ROAD", "BY CASH DEPOSIT SELF", "SALARY CREDIT GOVT OF KARNATAKA", "CHQ PAID 004512 LAKSHMI DEVI", "IMPS/P2A/90011223/SURESH KUMAR", "LIC PREMIUM 88442211", "BESCOM BILL PAYMENT", "INT.PD:01-04-2021 TO 30-06-2021"];
  const rows: FixtureRow[] = [];
  let bal = opening;
  for (let i = 0; i < count; i++) {
    const credit = i % 3 === 1 || i % 7 === 4;
    const amount = Math.round((500 + ((i * 7919) % 40000) + (i % 4) * 0.25) * 100) / 100;
    bal = Math.round((bal + (credit ? amount : -amount)) * 100) / 100;
    const d = new Date(Date.UTC(2021, 3, 1 + i * 2));
    const date = `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
    rows.push({ date, ref: i % 5 === 0 ? String(451200 + i) : "", particulars: names[i % names.length]!, ...(credit ? { credit: amount } : { debit: amount }), balance: bal });
  }
  return rows;
}

export type PdfOptions = {
  rowsPerPage?: number;
  opening?: number;
  /** Narration wrapped onto a second line for every n-th row. */
  wrapEvery?: number;
  /** Print "Brought Forward" / "Carried Forward" lines at page breaks and a grand total at the end. */
  summaries?: boolean;
  headerOnEveryPage?: boolean;
};

/** A text-layer (digital) statement PDF in a common Indian bank layout. */
export function statementPdf(rows: FixtureRow[], o: PdfOptions = {}): Promise<Buffer> {
  const perPage = o.rowsPerPage ?? 28;
  const doc = new PDFDocument({ size: "A4", margin: 36 });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
  const X = { date: 36, ref: 100, part: 160, debit: 360, credit: 440, balance: 520 };
  const W = 76;
  const right = (text: string, x: number, y: number) => doc.text(text, x - 40, y, { width: W + 40 - 4, align: "right", lineBreak: false });
  const header = (y: number) => {
    doc.font("Helvetica-Bold").fontSize(8);
    doc.text("Date", X.date, y, { lineBreak: false });
    doc.text("Chq/Ref No", X.ref, y, { lineBreak: false });
    doc.text("Narration", X.part, y, { lineBreak: false });
    right("Withdrawal", X.debit, y);
    right("Deposit", X.credit, y);
    right("Balance", X.balance, y);
    doc.font("Helvetica").fontSize(8);
  };
  let y = 0;
  let totalDr = 0;
  let totalCr = 0;
  const opening = o.opening ?? Math.round((rows[0]!.balance - (rows[0]!.credit ?? 0) + (rows[0]!.debit ?? 0)) * 100) / 100;
  rows.forEach((r, i) => {
    if (i % perPage === 0) {
      if (i > 0) {
        if (o.summaries) {
          doc.text("Carried Forward", X.part, y, { lineBreak: false });
          right(inr(rows[i - 1]!.balance), X.balance, y);
        }
        doc.fontSize(7).text(`Page ${i / perPage} - This is a computer generated statement and does not require signature`, 36, 790, { lineBreak: false });
        doc.addPage();
      }
      doc.font("Helvetica-Bold").fontSize(11).text("STATE BANK OF MYSURU - Statement of Account", 36, 36, { lineBreak: false });
      doc.font("Helvetica").fontSize(8).text("Account Holder: SRI K RAMACHANDRA    Account No: XXXXXX4521    Branch: Vidhana Soudha", 36, 54, { lineBreak: false });
      y = 80;
      if (i === 0 || o.headerOnEveryPage !== false) {
        header(y);
        y += 14;
      }
      if (o.summaries) {
        doc.text(i === 0 ? "Opening Balance" : "Brought Forward", X.part, y, { lineBreak: false });
        right(inr(i === 0 ? opening : rows[i - 1]!.balance), X.balance, y);
        y += 12;
      }
    }
    doc.text(r.date, X.date, y, { lineBreak: false });
    if (r.ref) doc.text(r.ref, X.ref, y, { lineBreak: false });
    const wrap = o.wrapEvery && i % o.wrapEvery === 0;
    doc.text(r.particulars, X.part, y, { lineBreak: false });
    if (r.debit) right(inr(r.debit), X.debit, y);
    if (r.credit) right(inr(r.credit), X.credit, y);
    right(inr(r.balance), X.balance, y);
    totalDr += r.debit ?? 0;
    totalCr += r.credit ?? 0;
    y += 12;
    if (wrap) {
      doc.text("REF 77881 BANGALORE BRANCH", X.part, y - 2, { lineBreak: false });
      y += 10;
    }
  });
  if (o.summaries) {
    y += 4;
    doc.text("Grand Total", X.part, y, { lineBreak: false });
    right(inr(totalDr), X.debit, y);
    right(inr(totalCr), X.credit, y);
  }
  doc.end();
  return done;
}

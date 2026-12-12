import PDFDocument from "pdfkit";
import {
  AlignmentType,
  Document as DocxDocument,
  Footer,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  WidthType,
} from "docx";
import type { LegalBlock, LegalDoc } from "./legalDraft";

const M = 72; // one inch
const W = 595.28 - M * 2; // A4 width less margins
const BODY = 11;
const LEAD = 4.6;

/** Times in pdfkit has no ₹ or typographic dashes. */
const pdfText = (s: string) => s.replace(/\(₹\)/g, "(Rs.)").replace(/₹\s?/g, "Rs. ").replace(/[−–]/g, "-").replace(/✓/g, "OK").replace(/⚠/g, "!");

const ALPHA = "abcdefghijklmnopqrstuvwxyz";
const letter = (i: number) => (i < 26 ? ALPHA[i]! : `${ALPHA[i % 26]!}${Math.floor(i / 26)}`);

function shares(columns: string[], rows: string[][]): number[] {
  const w = columns.map((c, i) => {
    const lens = rows.slice(0, 200).map((r) => (r[i] ?? "").length).sort((a, b) => a - b);
    const typical = lens.length ? lens[Math.floor((lens.length - 1) * 0.9)]! : 0;
    return Math.max(4, Math.min(42, Math.max(c.length * 0.8, typical)));
  });
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}

/**
 * Spacing profile: the normal filing layout, and a tighter one used only to pull a lone
 * signature page back onto the page its content belongs to.
 */
type Profile = {
  top: number;
  bottom: number;
  lead: number;
  paraGap: number;
  itemGap: number;
  headBefore: number;
  headAfter: number;
  closeBefore: number;
  closeDate: number;
  closeSign: number;
  closeNote: number;
};

const NORMAL: Profile = {
  top: 60, bottom: 64, lead: LEAD, paraGap: 0.55, itemGap: 0.4, headBefore: 0.4, headAfter: 0.35,
  closeBefore: 1.2, closeDate: 1.6, closeSign: 2.6, closeNote: 1.4,
};
const COMPACT: Profile = {
  top: 48, bottom: 52, lead: 2.8, paraGap: 0.38, itemGap: 0.3, headBefore: 0.3, headAfter: 0.25,
  closeBefore: 0.7, closeDate: 1, closeSign: 1.6, closeNote: 0.9,
};
/** One 11pt line, used to size the moveDown gaps when the closing block is measured. */
const LH = 13.2;

function renderLegal(d: LegalDoc, p: Profile): Promise<{ buffer: Buffer; pages: number; split: boolean }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "portrait", margins: { top: p.top, bottom: p.bottom, left: M, right: M }, bufferPages: true });
    const chunks: Buffer[] = [];
    let pages = 0;
    let split = false;
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve({ buffer: Buffer.concat(chunks), pages, split }));
    doc.on("error", reject);

    const centre = (text: string, size: number, opts: { bold?: boolean; italic?: boolean; underline?: boolean } = {}) => {
      doc.font(opts.bold ? "Times-Bold" : opts.italic ? "Times-Italic" : "Times-Roman").fontSize(size).fillColor("#000");
      doc.text(pdfText(text), { align: "center", underline: opts.underline, characterSpacing: 0.3 });
    };
    const left = (text: string, size = BODY, opts: { bold?: boolean; italic?: boolean; underline?: boolean } = {}) => {
      doc.font(opts.bold ? "Times-Bold" : opts.italic ? "Times-Italic" : "Times-Roman").fontSize(size).fillColor("#000");
      doc.text(pdfText(text), M, doc.y, { width: W, align: "left", underline: opts.underline });
    };
    const rule = (gap = 4) => {
      const y = doc.y + gap;
      doc.moveTo(M, y).lineTo(M + W, y).strokeColor("#000").lineWidth(0.8).stroke();
      doc.moveTo(M, y + 2).lineTo(M + W, y + 2).strokeColor("#000").lineWidth(0.4).stroke();
      doc.y = y + 8;
    };

    // — Cause title block ————————————————————————————————
    for (const line of d.forum) centre(line, 12, { bold: true, underline: true });
    if (d.forum.length) doc.moveDown(0.7);
    centre(d.title, 12, { bold: true, underline: true });
    doc.moveDown(0.7);
    if (d.causeTitle.length) {
      centre(d.causeTitle[0]!, 10, { bold: true });
      for (const line of d.causeTitle.slice(1)) centre(line, 11);
      doc.moveDown(0.5);
    }
    if (d.submissionLine) centre(d.submissionLine, 10.5, { italic: true });
    if (d.caseLine) centre(d.caseLine, 10.5);
    if (d.reference) centre(`Ref: ${d.reference}`, 10);
    doc.moveDown(0.4);
    rule();

    // — Subject, addressee, salutation ——————————————————
    if (d.subject) {
      doc.font("Times-Bold").fontSize(BODY).fillColor("#000").text(pdfText(`Subject: ${d.subject}`), M, doc.y, { width: W, underline: true });
      doc.moveDown(0.6);
    }
    for (const line of d.addressee ?? []) left(line, 10.5);
    if (d.addressee?.length) doc.moveDown(0.5);
    if (d.salutation) {
      left(d.salutation, BODY);
      doc.moveDown(0.5);
    }

    // — Body: numbered paragraphs, lettered sub-lists, tables ————
    let n = 0;
    const numbered = (text: string) => {
      n++;
      if (doc.y > doc.page.height - doc.page.margins.bottom - 40) doc.addPage();
      const y = doc.y;
      doc.font("Times-Bold").fontSize(BODY).fillColor("#000").text(`${n}.`, M, y, { width: 22 });
      doc.font("Times-Roman").fontSize(BODY).text(pdfText(text), M + 24, y, { width: W - 24, align: "justify", lineGap: p.lead });
      doc.moveDown(p.paraGap);
    };
    const drawTable = (t: Extract<LegalBlock, { type: "table" }>) => {
      const widths = shares(t.columns, t.rows).map((s) => s * W);
      const drawRow = (cells: string[], header: boolean, bold: boolean) => {
        doc.font(header || bold ? "Times-Bold" : "Times-Roman").fontSize(8).fillColor("#000");
        const h = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: widths[i]! - 6 }))) + 5;
        if (doc.y + h > doc.page.height - doc.page.margins.bottom - 8) doc.addPage();
        const y = doc.y;
        if (header) doc.rect(M, y, W, h).fill("#ececec").fillColor("#000");
        let x = M;
        cells.forEach((c, i) => {
          doc.text(c, x + 3, y + 2.5, { width: widths[i]! - 6, align: !header && t.numeric.includes(i) ? "right" : "left" });
          x += widths[i]!;
        });
        doc.moveTo(M, y + h).lineTo(M + W, y + h).strokeColor("#8a8a8a").lineWidth(0.5).stroke();
        doc.x = M;
        doc.y = y + h;
      };
      drawRow(t.columns.map(pdfText), true, true);
      t.rows.forEach((r, i) => drawRow(r.map(pdfText), false, t.boldRows.includes(i)));
      doc.moveDown(0.8);
    };

    // Enclosures carry their own 1., 2., ... list and stay out of the paragraph numbering.
    let enclosures = false;
    let encl = 0;
    const item = (label: string, text: string) => {
      if (doc.y > doc.page.height - doc.page.margins.bottom - 40) doc.addPage();
      const y = doc.y;
      doc.font("Times-Roman").fontSize(BODY).fillColor("#000").text(label, M + 26, y, { width: 26 });
      doc.font("Times-Roman").fontSize(BODY).text(pdfText(text), M + 54, y, { width: W - 54, align: "justify", lineGap: p.lead });
      doc.moveDown(p.itemGap);
    };
    for (const b of d.body) {
      if (b.type === "heading") {
        if (doc.y > doc.page.height - doc.page.margins.bottom - 60) doc.addPage();
        doc.moveDown(p.headBefore);
        left(b.text.toUpperCase(), 10.5, { bold: true, underline: true });
        doc.moveDown(p.headAfter);
        enclosures = /^enclosures?$/i.test(b.text);
      } else if (b.type === "para") {
        if (enclosures) item(`${++encl}.`, b.text);
        else numbered(b.text);
      } else if (b.type === "list") {
        b.items.forEach((x, i) => item(enclosures ? `${++encl}.` : `(${letter(i)})`, x));
        doc.moveDown(0.2);
      } else {
        drawTable(b);
      }
    }

    // — Records relied upon ————————————————————————————
    if (d.records) {
      doc.moveDown(0.6);
      left("RECORDS RELIED UPON", 10.5, { bold: true, underline: true });
      doc.moveDown(0.4);
      drawTable({ type: "table", columns: d.records.columns, rows: d.records.rows, numeric: [], boldRows: [] });
    }

    // — Verification ————————————————————————————————————
    if (d.verification?.length) {
      doc.moveDown(0.8);
      left("VERIFICATION", 10.5, { bold: true, underline: true });
      doc.moveDown(0.4);
      for (const para of d.verification) {
        doc.font("Times-Roman").fontSize(BODY).fillColor("#000").text(pdfText(para.replace("{{LAST}}", String(n))), M, doc.y, { width: W, align: "justify", lineGap: p.lead });
        doc.moveDown(0.5);
      }
    }

    // — Place, date and signature ————————————————————————
    // Measured first so the closing block is never split across two pages.
    const measure = (text: string, size: number, font: string) => {
      doc.font(font).fontSize(size);
      return doc.heightOfString(pdfText(text), { width: W });
    };
    // A draft that carries its own signature block (general mode) gets no added closing.
    const sig = d.signature;
    const closingHeight =
      LH * ((sig ? p.closeBefore + p.closeDate + p.closeSign : 0) + (d.note ? p.closeNote : 0)) +
      (sig
        ? measure(`Place: ${d.place}`, 10.5, "Times-Roman") +
          measure(`Date: ${d.date}`, 10.5, "Times-Roman") +
          measure("Yours faithfully,", 10.5, "Times-Roman") +
          measure(sig.name, 10.5, "Times-Bold") +
          sig.lines.reduce((h, line) => h + measure(line, 10.5, "Times-Roman"), 0)
        : 0) +
      (d.note ? measure(d.note, 8, "Times-Italic") : 0);

    const beforeClosing = doc.bufferedPageRange().count;
    if (doc.y + closingHeight > doc.page.height - doc.page.margins.bottom) doc.addPage();

    if (sig) {
      doc.moveDown(p.closeBefore);
      left(`Place: ${d.place}`, 10.5);
      left(`Date: ${d.date}`, 10.5);
      doc.moveDown(p.closeDate);
      const sign = (text: string, bold = false) => {
        doc.font(bold ? "Times-Bold" : "Times-Roman").fontSize(10.5).fillColor("#000").text(pdfText(text), M, doc.y, { width: W, align: "right" });
      };
      sign("Yours faithfully,");
      doc.moveDown(p.closeSign);
      sign(sig.name, true);
      for (const line of sig.lines) sign(line);
    }

    if (d.note) {
      doc.moveDown(p.closeNote);
      doc.font("Times-Italic").fontSize(8).fillColor("#555").text(pdfText(d.note), M, doc.y, { width: W, align: "justify" });
    }

    // — Footer: page numbers ————————————————————————————
    // Writing below the bottom margin makes pdfkit start a new page, which is how blank pages
    // used to appear; the margin is lifted for the footer and restored straight after.
    const range = doc.bufferedPageRange();
    pages = range.count;
    split = range.count > beforeClosing;
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font("Times-Roman").fontSize(8).fillColor("#555").text(`Page ${i + 1} of ${range.count}`, M, doc.page.height - 44, { width: W, align: "center", lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}

/**
 * Renders the standard-format legal document produced by legalDraft.ts.
 * A4 portrait, one-inch margins, Times (serif) throughout, 1.5 line spacing and
 * justified text — the layout used for filings, notices and chamber notes.
 *
 * When the closing block would land on a page of its own, the document is laid out again with
 * slightly tighter spacing, so a page is not created just to carry the signature.
 */
export async function renderLegalPdf(d: LegalDoc): Promise<Buffer> {
  const first = await renderLegal(d, NORMAL);
  if (!first.split) return first.buffer;
  const tight = await renderLegal(d, COMPACT);
  if (!tight.split) return tight.buffer;
  return tight.pages < first.pages ? tight.buffer : first.buffer;
}

const FONT = "Times New Roman";

export async function renderLegalDocx(d: LegalDoc): Promise<Buffer> {
  const run = (text: string, opts: { bold?: boolean; italic?: boolean; size?: number; underline?: boolean } = {}) =>
    new TextRun({ text, font: FONT, size: opts.size ?? 24, bold: opts.bold, italics: opts.italic, underline: opts.underline ? {} : undefined });
  const p = (children: TextRun[], opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; after?: number; before?: number; indent?: { left: number; hanging?: number } } = {}) =>
    new Paragraph({ children, alignment: opts.align ?? AlignmentType.LEFT, spacing: { line: 360, after: opts.after ?? 140, before: opts.before ?? 0 }, indent: opts.indent });
  const centre = (text: string, size: number, opts: { bold?: boolean; italic?: boolean; underline?: boolean } = {}) =>
    p([run(text, { ...opts, size })], { align: AlignmentType.CENTER, after: 60 });

  const children: (Paragraph | Table)[] = [];
  for (const line of d.forum) children.push(centre(line, 24, { bold: true, underline: true }));
  if (d.forum.length) children.push(p([], { after: 80 }));
  children.push(centre(d.title, 24, { bold: true, underline: true }));
  if (d.causeTitle.length) {
    children.push(centre(d.causeTitle[0]!, 20, { bold: true }));
    for (const line of d.causeTitle.slice(1)) children.push(centre(line, 22));
  }
  if (d.submissionLine) children.push(centre(d.submissionLine, 21, { italic: true }));
  if (d.caseLine) children.push(centre(d.caseLine, 21));
  if (d.reference) children.push(centre(`Ref: ${d.reference}`, 20));
  children.push(p([], { after: 120 }));

  if (d.subject) children.push(p([run(`Subject: ${d.subject}`, { bold: true, underline: true })], { after: 200 }));
  for (const line of d.addressee ?? []) children.push(p([run(line, { size: 21 })], { after: 40 }));
  if (d.salutation) children.push(p([run(d.salutation)], { after: 180 }));

  let n = 0;
  const numbered = (text: string) => {
    n++;
    children.push(
      p([run(`${n}.`, { bold: true }), run(`\t${text}`)], {
        align: AlignmentType.JUSTIFIED,
        indent: { left: 720, hanging: 720 },
      }),
    );
  };
  const addTable = (columns: string[], rows: string[][], numeric: number[], boldRows: number[]) => {
    const widths = shares(columns, rows);
    const mk = (cells: string[], header: boolean, bold: boolean) =>
      new TableRow({
        tableHeader: header,
        children: cells.map(
          (c, i) =>
            new TableCell({
              width: { size: Math.round(widths[i]! * 100), type: WidthType.PERCENTAGE },
              shading: header ? { fill: "ECECEC" } : bold ? { fill: "F5F5F5" } : undefined,
              children: [
                new Paragraph({
                  alignment: !header && numeric.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                  spacing: { line: 240, after: 20 },
                  children: [new TextRun({ text: c, font: FONT, size: 16, bold: header || bold })],
                }),
              ],
            }),
        ),
      });
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        columnWidths: widths.map((s) => Math.round(s * 8640)),
        rows: [mk(columns, true, true), ...rows.map((r, i) => mk(r, false, boldRows.includes(i)))],
      }),
    );
    children.push(p([], { after: 120 }));
  };

  let enclosures = false;
  let encl = 0;
  const item = (label: string, text: string) =>
    children.push(p([run(label), run(`\t${text}`)], { align: AlignmentType.JUSTIFIED, indent: { left: 1080, hanging: 360 }, after: 80 }));
  for (const b of d.body) {
    if (b.type === "heading") {
      children.push(p([run(b.text.toUpperCase(), { bold: true, size: 21, underline: true })], { before: 200, after: 100 }));
      enclosures = /^enclosures?$/i.test(b.text);
    } else if (b.type === "para") {
      if (enclosures) item(`${++encl}.`, b.text);
      else numbered(b.text);
    } else if (b.type === "list") {
      b.items.forEach((x, i) => item(enclosures ? `${++encl}.` : `(${letter(i)})`, x));
    } else {
      addTable(b.columns, b.rows, b.numeric, b.boldRows);
    }
  }

  if (d.records) {
    children.push(p([run("RECORDS RELIED UPON", { bold: true, size: 21, underline: true })], { before: 240, after: 100 }));
    addTable(d.records.columns, d.records.rows, [], []);
  }
  if (d.verification?.length) {
    children.push(p([run("VERIFICATION", { bold: true, size: 21, underline: true })], { before: 240, after: 100 }));
    for (const v of d.verification) children.push(p([run(v.replace("{{LAST}}", String(n)))], { align: AlignmentType.JUSTIFIED }));
  }

  if (d.signature) {
    children.push(p([run(`Place: ${d.place}`, { size: 21 })], { before: 240, after: 40 }));
    children.push(p([run(`Date: ${d.date}`, { size: 21 })], { after: 400 }));
    const sign = (text: string, bold = false) => children.push(p([run(text, { bold, size: 21 })], { align: AlignmentType.RIGHT, after: 40 }));
    sign("Yours faithfully,");
    children.push(p([], { after: 400 }));
    sign(d.signature.name, true);
    for (const line of d.signature.lines) sign(line);
  }
  if (d.note) children.push(p([run(d.note, { italic: true, size: 16 })], { align: AlignmentType.JUSTIFIED, before: 300 }));

  const doc = new DocxDocument({
    creator: "JanataKanoon.ai",
    title: d.title,
    sections: [
      {
        // A4 portrait (11906 × 16838 twips), one-inch margins.
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: "Page ", font: FONT, size: 16 }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16 }),
                  new TextRun({ text: " of ", font: FONT, size: 16 }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16 }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  return Packer.toBuffer(doc);
}

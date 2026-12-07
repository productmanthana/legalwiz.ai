import PDFDocument from "pdfkit";
import type { KanoonDocument } from "./indianKanoon";

/**
 * Renders a judgment copy as a print-ready A4 PDF: Times, one-inch margins,
 * justified paragraphs and a footer carrying the Indian Kanoon attribution the
 * API terms require. Used for the direct "download judgment" link.
 */

const M = 72; // one inch
const W = 595.28 - M * 2; // A4 width less margins
const BODY = 10.5;
const LEAD = 4.5;

/** Times in pdfkit has no ₹ or typographic dashes. */
const pdfText = (s: string) =>
  s
    .replace(/\(₹\)/g, "(Rs.)")
    .replace(/₹\s?/g, "Rs. ")
    .replace(/[−–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/\u00a0/g, " ")
    .trim();

const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function longDate(value: string | null): string | null {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return value;
  return `${Number(m[3])} ${month[Number(m[2]) - 1]} ${m[1]}`;
}

/** The official "powered by IKanoon" mark, fetched once and kept unaltered. */
let logoPromise: Promise<Buffer | null> | null = null;
function kanoonLogo(): Promise<Buffer | null> {
  if (!logoPromise) {
    logoPromise = fetch("https://api.indiankanoon.org/static/pics/ikanoon6_powered_transparent.png")
      .then((r) => (r.ok ? r.arrayBuffer().then((b) => Buffer.from(b)) : null))
      .catch(() => null);
  }
  return logoPromise;
}

export async function renderJudgmentPdf(d: KanoonDocument): Promise<Buffer> {
  const logo = await kanoonLogo();
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margins: { top: 60, bottom: 110, left: M, right: M },
      bufferPages: true,
      info: { Title: d.title, Author: d.court ?? "Judgment", Subject: "Judgment copy — Indian Kanoon" },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // — Cause title ——————————————————————————————————————
    doc.font("Times-Bold").fontSize(11).fillColor("#000").text(pdfText(d.court ?? "JUDGMENT"), { align: "center" });
    doc.moveDown(0.35);
    doc.font("Times-Bold").fontSize(14).text(pdfText(d.title), { align: "center" });
    const dated = longDate(d.date);
    if (dated) {
      doc.moveDown(0.25);
      doc.font("Times-Roman").fontSize(10).text(`Decided on ${dated}`, { align: "center" });
    }
    doc.moveDown(0.5);
    const y = doc.y;
    doc.moveTo(M, y).lineTo(M + W, y).strokeColor("#000").lineWidth(0.8).stroke();
    doc.moveTo(M, y + 2).lineTo(M + W, y + 2).strokeColor("#000").lineWidth(0.4).stroke();
    doc.y = y + 14;

    // — Body: one paragraph per line of the judgment —————————
    doc.font("Times-Roman").fontSize(BODY).fillColor("#000");
    for (const raw of d.text.split("\n")) {
      const line = pdfText(raw);
      if (!line) {
        doc.moveDown(0.45);
        continue;
      }
      doc.text(line, M, doc.y, { width: W, align: "justify", lineGap: LEAD });
      doc.moveDown(0.45);
    }

    // — Footer: attribution mark and page numbers ————————————
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const foot = doc.page.height - 84;
      doc.moveTo(M, foot - 8).lineTo(M + W, foot - 8).strokeColor("#999").lineWidth(0.4).stroke();
      if (logo) {
        try {
          doc.image(logo, M, foot, { width: 150, height: 61 });
        } catch {
          // A missing image must never stop the copy from downloading.
        }
      }
      // Writing below the bottom margin makes pdfkit start a new page; lift it for the footer.
      const bottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.font("Times-Roman").fontSize(8).fillColor("#555");
      doc.text(`Source: Indian Kanoon — indiankanoon.org/doc/${d.tid}/`, M + 165, foot + 6, { width: W - 165 - 90, align: "left", lineBreak: false });
      doc.text(`Page ${i + 1} of ${range.count}`, M + W - 90, foot + 6, { width: 90, align: "right", lineBreak: false });
      doc.page.margins.bottom = bottom;
    }
    doc.end();
  });
}

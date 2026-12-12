import { createHash } from "node:crypto";
import PDFDocument from "pdfkit";
import type { UserDeclaration } from "@workspace/db";

/**
 * The declaration every user signs before using the workspace. Change the text → bump VERSION,
 * and everyone is asked to sign the new version on their next visit (older signed copies are kept).
 */
export const DECLARATION_VERSION = "2026-12-09";

export interface DeclarationBody {
  title: string;
  intro: string;
  points: { head: string; text: string }[];
  closing: string;
}

const ROLE_LABEL: Record<string, string> = {
  advocate: "Advocate",
  chartered_accountant: "Chartered Accountant",
  individual: "Individual",
  investigation_officer: "Authorised / investigating officer",
  admin: "Administrator",
};
export const roleLabel = (r: string | null | undefined) => (r ? ROLE_LABEL[r] ?? r : "User");

export function declarationBody(p: { name: string; role: string | null; firm: string | null }): DeclarationBody {
  const who = `${p.name}, ${roleLabel(p.role)}${p.firm ? `, of ${p.firm}` : ""}`;
  return {
    title: "User Declaration and Undertaking",
    intro: `I, ${who}, a user of janatakanoon.ai, solemnly declare and undertake as follows:`,
    points: [
      { head: "Information only", text: "I understand that janatakanoon.ai is a technology platform for legal research, record-keeping and case organisation. Its content, AI answers, judgment summaries, drafts and podcasts are general information. They are not legal advice and do not create an advocate–client relationship." },
      { head: "No solicitation", text: "I have come to this platform of my own accord. No one has solicited me, and I understand that nothing on it is an advertisement for any advocate or firm under Rule 36 of the Bar Council of India Rules." },
      { head: "AI is a suggestion", text: "I will treat every AI output as a suggestion. I will verify judgments, citations and figures against the official source before relying on them in any proceeding. The platform does not decide guilt, innocence or legal validity." },
      { head: "Lawful data", text: "I am authorised to upload every document and record I add. I obtained them lawfully, and I have the consent of the persons named in them where the Digital Personal Data Protection Act, 2023 requires it." },
      { head: "Truthful use", text: "I will not use the platform to fabricate, alter or suppress evidence, to mislead any court, authority or officer, or for any purpose that is unlawful." },
      { head: "Confidentiality", text: "I will keep my password secret, will not share my account, and will use case data shared with me only for the lawful purpose for which it was shared." },
      { head: "Protected identities and courts", text: "I will not disclose the identity of victims of sexual offences (BNS s.72), child victims (POCSO Act s.23) or children in cases under the Juvenile Justice Act (s.74). I will not post anything that scandalises any court or interferes with a pending case." },
      { head: "Reports", text: "I understand that reports and schedules produced here are working papers prepared from my records. They are not certified copies or official filings." },
      { head: "Data and consent", text: "I consent to my data being processed as set out in the Privacy notice, including by AI service providers to produce answers. I may withdraw this consent by writing to the Grievance Officer." },
      { head: "Terms", text: "I have read and accept the Disclaimer and Terms of use. Indian law governs them, and courts at Bengaluru, Karnataka have jurisdiction." },
    ],
    closing: "I sign this declaration electronically and agree that it is valid and binding as an electronic record under Sections 4 and 10A of the Information Technology Act, 2000, in the same way as a signed paper declaration.",
  };
}

export const bodyHash = (json: string) => createHash("sha256").update(json).digest("hex");

/** Times in pdfkit has no typographic dashes or quotes. */
const t = (s: string) => s.replace(/[−–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...");

function istStamp(d: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(d) + " IST";
}

/** One A4 page. `signed` null renders the unsigned preview. */
export function renderDeclarationPdf(body: DeclarationBody, signed: Pick<UserDeclaration, "id" | "signedName" | "email" | "acceptedAt" | "ipAddress" | "version" | "bodySha256"> | null): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const M = 50;
    const doc = new PDFDocument({ size: "A4", margins: { top: 44, bottom: 30, left: M, right: M }, info: { Title: body.title, Author: "janatakanoon.ai", Subject: signed ? `Signed by ${signed.signedName}` : "Unsigned preview" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    const W = doc.page.width - M * 2;

    doc.font("Helvetica-Bold").fontSize(9).fillColor("#1f8a7a").text("JANATAKANOON.AI", M, 44, { characterSpacing: 1.5 });
    doc.font("Times-Bold").fontSize(17).fillColor("#111").text(t(body.title), M, 58, { width: W, align: "center" });
    doc.moveDown(0.5);
    doc.font("Times-Roman").fontSize(11.2).text(t(body.intro), { width: W, align: "justify" });
    doc.moveDown(0.55);
    body.points.forEach((p, i) => {
      doc.font("Times-Bold").text(`${i + 1}. ${t(p.head)}. `, { continued: true, width: W, align: "justify" }).font("Times-Roman").text(t(p.text), { width: W, align: "justify" });
      doc.moveDown(0.42);
    });
    doc.moveDown(0.15);
    doc.font("Times-Italic").text(t(body.closing), { width: W, align: "justify" });

    // Signature block
    const y = Math.max(doc.y + 14, 640);
    doc.lineWidth(0.6).strokeColor("#999").rect(M, y, W, 128).stroke();
    const row = (label: string, value: string, yy: number) => {
      doc.font("Helvetica").fontSize(8).fillColor("#666").text(label.toUpperCase(), M + 12, yy, { width: 120, characterSpacing: 0.5 });
      doc.font("Helvetica").fontSize(9.5).fillColor("#111").text(value, M + 132, yy - 1, { width: W - 144 });
    };
    if (signed) {
      doc.font("Times-BoldItalic").fontSize(16).fillColor("#13235a").text(t(signed.signedName), M + 12, y + 10, { width: W - 24 });
      row("Signed by", t(signed.signedName), y + 36);
      row("Email", signed.email, y + 50);
      row("Date and time", istStamp(signed.acceptedAt), y + 64);
      row("IP address", signed.ipAddress ?? "not recorded", y + 78);
      row("Reference", `VG-DECL-${String(signed.id).padStart(6, "0")} · version ${signed.version}`, y + 92);
      doc.font("Helvetica").fontSize(6.5).fillColor("#777").text(`Text fingerprint (SHA-256): ${signed.bodySha256}`, M + 12, y + 110, { width: W - 24 });
    } else {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#b45309").text("UNSIGNED PREVIEW", M + 12, y + 14);
      doc.font("Helvetica").fontSize(9).fillColor("#444").text("Tick the box, type your full name and press Submit in the app to sign this declaration.", M + 12, y + 34, { width: W - 24 });
    }
    doc.font("Helvetica").fontSize(7).fillColor("#888").text("Electronically signed on janatakanoon.ai. Signed copies are kept on record and are available to the user and the platform administrators.", M, y + 136, { width: W, align: "center", lineBreak: false });
    doc.end();
  });
}

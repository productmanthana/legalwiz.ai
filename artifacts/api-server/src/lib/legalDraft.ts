import type { CaseRow } from "@workspace/db";

/**
 * Turns an AI answer (Markdown) into a document laid out the way an Indian chamber drafts
 * a submission, letter or note: forum and cause title at the top, numbered paragraphs,
 * place/date and a signature block, page numbers in the footer.
 *
 * Layout follows the standard court/tax practice: cause title centred and underlined,
 * continuous paragraph numbering (a table or a lettered sub-list does not break the
 * numbering), prayer and verification only where the document is a pleading, and
 * "Yours faithfully" with the advocate's block at the end of a letter.
 */

export type LegalKind = "pleading" | "letter" | "note";

export type LegalBlock =
  | { type: "heading"; text: string }
  | { type: "para"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; columns: string[]; rows: string[][]; numeric: number[]; boldRows: number[] };

export type LegalDoc = {
  kind: LegalKind;
  title: string;
  forum: string[];
  causeTitle: string[];
  submissionLine?: string;
  caseLine?: string;
  subject?: string;
  reference?: string;
  addressee?: string[];
  salutation?: string;
  body: LegalBlock[];
  verification?: string[];
  place: string;
  date: string;
  /** Absent for a free-standing draft that already carries its own signature/verification block. */
  signature?: { name: string; lines: string[] };
  records?: { columns: string[]; rows: string[][] };
  note?: string;
};

type Message = { content: string; createdAt: Date; citations: { kind: string; id: number; label: string }[] };

/** Strips inline Markdown so the text reads as a filed document. */
const plain = (s: string) =>
  s
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__([^_].*?)__/g, "$1")
    .replace(/(^|\s)[*_]([^\s_].*?[^\s_]|[^\s_])[*_](?=\s|$|[.,;:])/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .trim();

const longDate = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "long", year: "numeric" });
/** "2021-02-15" → "15 February 2021"; other text is left as it is. */
const isoDate = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? longDate(new Date(`${s}T00:00:00+05:30`)) : s;
};

const FORUM = /^(before\b|in the (high court|supreme court|session|district|court|tribunal|national)|in re\b)/i;
const MATTER = /^in the matter of\b/i;

const PLEADING_WORDS = /\b(reply|rejoinder|submission|submissions|objection|objections|written statement|counter[- ]?claim|affidavit|petition|application|plaint|suit|appeal|complaint|memorandum of appeal|response to (the )?(notice|show cause)|show cause)\b/i;
const LETTER_WORDS = /\b(letter|notice|representation|memorandum|communication|correspondence)\b/i;

/** Headings that read oddly inside a filed document. */
function headingText(text: string): string {
  const t = plain(text);
  if (/^in short$/i.test(t)) return "Summary";
  if (/^coverage$/i.test(t)) return "Coverage of records searched";
  return t;
}

const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => plain(c));
const isNumberCell = (s: string) => /^(Rs\.?\s*|₹\s*)?-?[\d,]+(\.\d+)?%?$/.test(s.trim());

function tableFrom(block: string[]): LegalBlock | null {
  const rows = block.filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l)).map(cellsOf);
  if (rows.length < 1) return null;
  const columns = rows[0]!;
  const body = rows.slice(1);
  const numeric = columns
    .map((_, c) => c)
    .filter((c) => {
      const filled = body.map((r) => r[c] ?? "").filter(Boolean);
      return filled.length > 0 && filled.filter(isNumberCell).length >= Math.ceil(filled.length * 0.8);
    });
  return {
    type: "table",
    columns,
    rows: body.map((r) => columns.map((_, c) => r[c] ?? "")),
    numeric,
    boldRows: body.map((r, i) => (/^(total|grand total|net)\b/i.test(r[0] ?? "") ? i : -1)).filter((i) => i >= 0),
  };
}

function parseBlocks(lines: string[]): LegalBlock[] {
  const out: LegalBlock[] = [];
  let para: string[] = [];
  let items: string[] = [];
  const flushPara = () => {
    const text = plain(para.join(" "));
    if (text) out.push({ type: "para", text });
    para = [];
  };
  const flushItems = () => {
    if (items.length) out.push({ type: "list", items });
    items = [];
  };
  const flush = () => {
    flushPara();
    flushItems();
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Markdown section rules ("---") separate parts; they are not paragraphs.
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      continue;
    }
    if (/^\s*\|/.test(line)) {
      flush();
      const block: string[] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) block.push(lines[i++]!);
      i--;
      const t = tableFrom(block);
      if (t) out.push(t);
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.*)/);
    if (heading) {
      flush();
      out.push({ type: "heading", text: headingText(heading[1]!) });
      continue;
    }
    // A note under a list item ("  > Held: ...", e.g. a judgment's summary) continues that item.
    const note = line.match(/^\s*>\s?(.*)/);
    if (note && items.length) {
      const text = plain(note[1]!);
      if (text) items[items.length - 1] += ` — ${text}`;
      continue;
    }
    const bullet = line.match(/^\s*[-*+]\s+(.*)/);
    if (bullet) {
      flushPara();
      const item = plain(bullet[1]!);
      if (item) items.push(item);
      continue;
    }
    // A numbered line in the answer is one point: keep it a paragraph of its own.
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (ordered) {
      flush();
      const text = plain(ordered[1]!);
      if (text) out.push({ type: "para", text });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    flushItems();
    // The renderer numbers every paragraph, so drop the answer's own list markers.
    para.push(line.trim().replace(/^>\s?/, "").replace(/^\d+[.)]\s+/, ""));
  }
  flush();
  return out;
}

/** Authority line, e.g. "BEFORE THE HON'BLE KARNATAKA LOKAYUKTA, BENGALURU". */
function forumFor(c: CaseRow): string[] {
  const authority = c.investigatingAuthority?.trim();
  if (!authority) return [];
  const honourable = /lokayukta|court|tribunal|commission/i.test(authority);
  const place = c.jurisdiction?.trim();
  return [`${honourable ? "BEFORE THE HON'BLE " : "BEFORE THE "}${authority.toUpperCase()}${place ? `, ${place.toUpperCase()}` : ""}`];
}

/**
 * Builds the standard-format document for one assistant answer.
 * A pleading gets prayer and verification; a letter gets an addressee and "Yours faithfully";
 * anything else is an internal note signed "Prepared by".
 */
export function buildLegalDoc(c: CaseRow, question: string, m: Message, author: string): LegalDoc {
  const lines = m.content.split("\n");
  const date = longDate(m.createdAt);
  const place = c.jurisdiction?.trim() || "[place]";
  let subject = plain(question).replace(/\s+/g, " ").slice(0, 220) || undefined;

  // Leading forum / cause-title headings, if the answer already carries them.
  let start = 0;
  const leading: string[] = [];
  for (let i = 0; i < lines.length && leading.length < 4; i++) {
    const line = lines[i]!;
    if (!line.trim()) continue;
    const h = line.match(/^#{1,3}\s+(.*)/);
    if (!h || !(FORUM.test(h[1]!) || MATTER.test(h[1]!))) break;
    leading.push(plain(h[1]!));
    start = i + 1;
  }

  // A draft often opens with its court line in bold or plain text, then the case number and the
  // parties, then the "# APPLICATION FOR …" title. Keep that block as the cause title.
  const written: string[] = [];
  if (!leading.length) {
    const at = lines.findIndex((l) => l.trim());
    const firstLine = at >= 0 ? plain(lines[at]!.replace(/^#{1,6}\s+/, "")) : "";
    if (at >= 0 && FORUM.test(firstLine)) {
      leading.push(firstLine);
      start = at + 1;
      const titleAt = lines.findIndex((l, i) => i > at && i <= at + 45 && /^#\s+\S/.test(l));
      if (titleAt > 0) {
        for (const l of lines.slice(at + 1, titleAt)) {
          const t = plain(l.replace(/^#{1,6}\s+/, "").replace(/^[-*]\s+/, "")).replace(/\s+$/, "");
          if (t && !/^[-*_]{3,}$/.test(t)) written.push(t);
        }
        start = titleAt;
      }
    }
  }

  let title = "";
  const first = lines.findIndex((l, i) => i >= start && l.trim());
  if (first >= 0) {
    const h = lines[first]!.match(/^#\s+(.*)/);
    if (h) {
      title = plain(h[1]!).toUpperCase();
      start = first + 1;
    }
  }

  const kind: LegalKind = leading.some((l) => FORUM.test(l))
    ? "pleading"
    : PLEADING_WORDS.test(question)
      ? "pleading"
      : LETTER_WORDS.test(question)
        ? "letter"
        : "note";

  // A "Subject:" heading in the answer becomes the document's subject line.
  const rest = lines.slice(start);
  const subjectAt = rest.findIndex((l) => /^#{1,4}\s+subject\b/i.test(l));
  if (subjectAt >= 0) {
    const own = plain(rest[subjectAt]!.replace(/^#{1,4}\s+/, "").replace(/^subject\s*[:\-–]\s*/i, ""));
    if (own) subject = own.slice(0, 240);
    rest.splice(subjectAt, 1);
  }

  const body = parseBlocks(rest);
  const forum = leading.filter((l) => FORUM.test(l)).map((l) => l.toUpperCase());
  const inMatter = leading.filter((l) => MATTER.test(l));

  const causeTitle: string[] = [...written];
  if (kind === "pleading" && !written.length) {
    causeTitle.push(inMatter[0]?.toUpperCase() ?? "IN THE MATTER OF");
    if (c.subjectName) causeTitle.push(c.subjectName);
    causeTitle.push(c.title);
    if (c.referenceNumber) causeTitle.push(`Reference No. ${c.referenceNumber}`);
    if (c.noticeDate) causeTitle.push(`Notice dated ${isoDate(c.noticeDate)}`);
  }

  const doc: LegalDoc = {
    kind,
    title: title || (kind === "pleading" ? "WRITTEN SUBMISSIONS" : kind === "letter" ? "COMMUNICATION" : "BRIEF NOTE"),
    forum: forum.length ? forum : kind === "pleading" ? forumFor(c) : [],
    causeTitle: kind === "pleading" ? causeTitle : [],
    submissionLine: kind === "pleading" ? `Submission on behalf of ${c.subjectName ?? c.title}` : undefined,
    caseLine: kind === "pleading" ? undefined : `Case: ${c.title}${c.referenceNumber ? ` (${c.referenceNumber})` : ""}`,
    subject,
    reference:
      kind !== "pleading" && c.referenceNumber
        ? `${c.referenceNumber}${c.noticeDate ? ` · notice dated ${isoDate(c.noticeDate)}` : ""}`
        : undefined,
    body,
    place,
    date,
    signature:
      kind === "note"
        ? { name: author, lines: [c.assignedAdvocate ? `Reviewed by: ${c.assignedAdvocate}` : "For internal review"] }
        : {
            name: c.assignedAdvocate?.trim() || author,
            lines: ["Advocate / Authorised Representative", `For ${c.subjectName ?? c.title}`, "Enrolment No.: [to be inserted]"],
          },
    note: "AI-assisted draft. Verify every fact, figure and citation against the source records before filing.",
  };

  if (kind === "letter") {
    doc.addressee = [
      "To",
      c.investigatingAuthority?.trim() || "The Authority Concerned",
      c.jurisdiction?.trim() ?? "",
      c.officerDetails?.trim() ?? "",
    ].filter(Boolean);
    doc.salutation = "Dear Sir/Madam,";
  }

  if (kind === "pleading") {
    doc.addressee = undefined;
    doc.salutation = "Respected Sir/Madam,";
    // Paragraph numbers are counted by the renderer; the verification quotes the same range.
    doc.verification = [
      `I, ${c.subjectName ?? "the noticee"}, do hereby verify that the contents of paragraphs 1 to {{LAST}} of this submission are true and correct to the best of my knowledge, information and belief, and that nothing material has been concealed therefrom.`,
      `Verified at ${place} on this ${date}.`,
    ];
  }

  if (m.citations.length) {
    doc.records = {
      columns: ["Type", "Record", "Reference"],
      rows: m.citations.map((x) => [x.kind.replace(/_/g, " "), String(x.id), x.label]),
    };
  }

  return doc;
}

/**
 * The same layout for an answer with no case behind it (general mode). The draft's own cause title,
 * verification and signature lines are kept as written, so nothing case-specific is added.
 */
export function buildGeneralLegalDoc(question: string, answer: string, createdAt: Date, author: string): LegalDoc {
  const blank = { title: "", subjectName: null, referenceNumber: null, noticeDate: null, jurisdiction: null, assignedAdvocate: null, investigatingAuthority: null, officerDetails: null, caseType: "custom" } as unknown as CaseRow;
  const d = buildLegalDoc(blank, question, { content: answer, createdAt, citations: [] }, author);
  const drafted = d.forum.length > 0 || /\bverif(y|ication)\b|\bdeponent\b|\bsignature\b/i.test(answer);
  // The question is not a subject line for a free-standing draft; only the draft's own "Subject:" is kept.
  const ownSubject = /^#{1,4}\s+subject\b/im.test(answer);
  return {
    ...d,
    subject: ownSubject ? d.subject : undefined,
    causeTitle: d.forum.length ? d.causeTitle.filter((l) => l && l !== "IN THE MATTER OF") : [],
    submissionLine: undefined,
    caseLine: undefined,
    reference: undefined,
    addressee: d.kind === "letter" ? ["To", "The Authority Concerned"] : undefined,
    salutation: d.kind === "letter" ? d.salutation : undefined,
    verification: undefined,
    signature: drafted ? undefined : { name: author, lines: ["For internal review"] },
  };
}


// Adds a "Judgment copy" link after each case named in the answer's final
// (judicial precedents) section. Links are built here, never by the model:
// when the case was found on Indian Kanoon during this answer (or is in the
// library), the link downloads an A4 PDF of the judgment directly — no other
// screen — otherwise it opens an Indian Kanoon search for the case name.
type LibraryJudgment = { title: string; sourceUrl: string | null };
export type OnlineJudgment = { tid: string; title: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(v|vs|versus)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const sameCase = (a: string, b: string) => norm(a).includes(norm(b)) || norm(b).includes(norm(a));

export const tidFromUrl = (url: string | null) => url?.match(/indiankanoon\.org\/doc\/(\d+)/)?.[1] ?? null;

const pdfUrl = (tid: string) => `/api/legal-kanoon/doc/${encodeURIComponent(tid)}/pdf`;

/** The direct PDF download for a case name, when the judgment is known. */
function judgmentPdf(caseName: string, library: LibraryJudgment[], online: OnlineJudgment[]): string | null {
  const hit = online.find((j) => sameCase(j.title, caseName));
  if (hit) return pdfUrl(hit.tid);
  const lib = library.find((j) => j.sourceUrl && sameCase(j.title, caseName));
  const tid = lib ? tidFromUrl(lib.sourceUrl) : null;
  return tid ? pdfUrl(tid) : null;
}

export function judgmentUrl(caseName: string, library: LibraryJudgment[], online: OnlineJudgment[] = []): string {
  return judgmentPdf(caseName, library, online) ?? `https://indiankanoon.org/search/?formInput=${encodeURIComponent(caseName)}`;
}

export function addJudgmentLinks(answer: string, library: LibraryJudgment[], label: string, online: OnlineJudgment[] = [], skip: Set<string> = new Set()): string {
  const lines = answer.split("\n");
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^#{1,6}\s/.test(lines[i]!)) { start = i; break; }
  if (start < 0) return answer;
  for (let i = start + 1; i < lines.length; i++) {
    const m = lines[i]!.match(/^\s*[-*]\s+\*\*([^*]+?)\*\*/);
    // Skip only when the PDF copy is already linked; a plain Indian Kanoon link still gets the direct download.
    // A judgment marked "not found on Indian Kanoon" gets no copy link: there is no confirmed copy.
    if (/^\s*>\s*⚠/.test(lines[i + 1] ?? "")) continue;
    if (!m || !/\bv(s)?\.?\s/i.test(m[1]!) || /\]\(\/api\/legal-kanoon\/doc\/[^)]*\/pdf\)/.test(lines[i]!)) continue;
    const name = m[1]!.trim();
    if (skip.has(name)) continue;
    const pdf = judgmentPdf(name, library, online);
    const link = pdf ? `[${label} (PDF)](${pdf})` : `[${label}](${judgmentUrl(name, library, online)})`;
    lines[i] = `${lines[i]!.trimEnd()} ${link}`;
  }
  return lines.join("\n");
}

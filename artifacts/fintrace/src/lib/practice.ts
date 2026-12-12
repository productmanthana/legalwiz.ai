import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/declaration";

export type Hearing = { id: number; caseId: number; hearingDate: string; court: string | null; bench: string | null; stage: string | null; outcome: string | null; nextDate: string | null; nextPurpose: string | null; createdAt: string };
export type Limitation = { id: number; caseId: number; ruleKey: string; label: string; provision: string | null; startDate: string; excludedDays: number; deadline: string; note: string | null; status: "open" | "filed" | "dropped"; createdAt: string };
export type MockTurn = { role: "judge" | "advocate"; text: string };
export type Prep = {
  id: number; caseId: number; kind: "brief" | "mock" | "client_update"; title: string; createdAt: string; updatedAt: string;
  data: { markdown?: string; language?: string; focus?: string; turns?: MockTurn[]; side?: string; stage?: string; feedback?: string; ended?: boolean };
};

export const hearingsKey = (caseId: number) => ["hearings", caseId] as const;
export const limitationsKey = (caseId: number) => ["limitations", caseId] as const;
export const prepKey = (caseId: number, kind: string) => ["prep", caseId, kind] as const;

export const useHearings = (caseId: number) => useQuery({ queryKey: hearingsKey(caseId), queryFn: () => getJson<Hearing[]>(`cases/${caseId}/hearings`) });
export const useLimitations = (caseId: number) => useQuery({ queryKey: limitationsKey(caseId), queryFn: () => getJson<Limitation[]>(`cases/${caseId}/limitations`) });
export const usePrep = (caseId: number, kind: Prep["kind"]) => useQuery({ queryKey: prepKey(caseId, kind), queryFn: () => getJson<Prep[]>(`cases/${caseId}/prep?kind=${kind}`) });

export const post = <T,>(path: string, body: unknown) => getJson<T>(path, { method: "POST", body: JSON.stringify(body) });
export const patch = <T,>(path: string, body: unknown) => getJson<T>(path, { method: "PATCH", body: JSON.stringify(body) });
export const del = (path: string) => getJson<unknown>(path, { method: "DELETE" });

export const CLIENT_LANGS: { v: string; label: string }[] = [
  { v: "en", label: "English" }, { v: "hi", label: "हिन्दी (Hindi)" }, { v: "kn", label: "ಕನ್ನಡ (Kannada)" }, { v: "ta", label: "தமிழ் (Tamil)" },
  { v: "te", label: "తెలుగు (Telugu)" }, { v: "ml", label: "മലയാളം (Malayalam)" }, { v: "mr", label: "मराठी (Marathi)" }, { v: "bn", label: "বাংলা (Bengali)" },
  { v: "gu", label: "ગુજરાતી (Gujarati)" }, { v: "pa", label: "ਪੰਜਾਬੀ (Punjabi)" }, { v: "or", label: "ଓଡ଼ିଆ (Odia)" }, { v: "ur", label: "اردو (Urdu)" },
];

/** Browser speech codes for the app's language codes (Indian locales). */
export const SPEECH_LOCALE: Record<string, string> = {
  en: "en-IN", hi: "hi-IN", kn: "kn-IN", ta: "ta-IN", te: "te-IN", ml: "ml-IN", mr: "mr-IN", bn: "bn-IN", gu: "gu-IN", pa: "pa-IN", or: "or-IN", ur: "ur-IN",
};

// ── Limitation periods ──────────────────────────────────────────

export type LimitationRule = { key: string; group: string; label: string; provision: string; period: { n: number; unit: "days" | "months" | "years" }; from: string; note?: string };

/**
 * Common limitation periods. Days are counted excluding the starting day (Limitation Act s.12(1));
 * months and years run to the same date in the later month/year (General Clauses Act s.3(35)).
 */
export const LIMITATION_RULES: LimitationRule[] = [
  { key: "suit-money", group: "Civil suits (Limitation Act, Schedule)", label: "Suit for money lent / price of goods", provision: "Arts. 19, 14 — Limitation Act, 1963", period: { n: 3, unit: "years" }, from: "Date the loan was made / goods delivered (see the Article for the exact starting point)" },
  { key: "suit-specific-performance", group: "Civil suits (Limitation Act, Schedule)", label: "Suit for specific performance of a contract", provision: "Art. 54 — Limitation Act, 1963", period: { n: 3, unit: "years" }, from: "Date fixed for performance, or date the plaintiff has notice that performance is refused" },
  { key: "suit-possession-title", group: "Civil suits (Limitation Act, Schedule)", label: "Suit for possession of immovable property based on title", provision: "Art. 65 — Limitation Act, 1963", period: { n: 12, unit: "years" }, from: "Date the defendant's possession becomes adverse to the plaintiff" },
  { key: "suit-residuary", group: "Civil suits (Limitation Act, Schedule)", label: "Any other suit (residuary)", provision: "Art. 113 — Limitation Act, 1963", period: { n: 3, unit: "years" }, from: "Date the right to sue accrues" },
  { key: "appeal-cpc-hc", group: "Civil appeals, review, revision", label: "Civil appeal (CPC) to the High Court", provision: "Art. 116(a) — Limitation Act, 1963", period: { n: 90, unit: "days" }, from: "Date of the decree or order", note: "Exclude the day of judgment and time taken to obtain the certified copy (s.12(2))." },
  { key: "appeal-cpc-other", group: "Civil appeals, review, revision", label: "Civil appeal (CPC) to any other court", provision: "Art. 116(b) — Limitation Act, 1963", period: { n: 30, unit: "days" }, from: "Date of the decree or order", note: "Exclude time taken to obtain the certified copy (s.12(2))." },
  { key: "appeal-intra-court", group: "Civil appeals, review, revision", label: "Intra-court appeal from a High Court decree/order", provision: "Art. 117 — Limitation Act, 1963", period: { n: 30, unit: "days" }, from: "Date of the decree or order" },
  { key: "review", group: "Civil appeals, review, revision", label: "Review of judgment (court other than Supreme Court)", provision: "Art. 124 — Limitation Act, 1963", period: { n: 30, unit: "days" }, from: "Date of the decree or order" },
  { key: "revision", group: "Civil appeals, review, revision", label: "Revision (CPC / criminal procedure)", provision: "Art. 131 — Limitation Act, 1963", period: { n: 90, unit: "days" }, from: "Date of the decree, order or sentence" },
  { key: "set-aside-exparte", group: "Civil appeals, review, revision", label: "Set aside an ex parte decree", provision: "Art. 123 — Limitation Act, 1963", period: { n: 30, unit: "days" }, from: "Date of the decree, or when the applicant knew of it (where summons not duly served)" },
  { key: "execution", group: "Civil appeals, review, revision", label: "Execution of a decree", provision: "Art. 136 — Limitation Act, 1963", period: { n: 12, unit: "years" }, from: "Date the decree becomes enforceable" },
  { key: "application-residuary", group: "Civil appeals, review, revision", label: "Any other application (residuary)", provision: "Art. 137 — Limitation Act, 1963", period: { n: 3, unit: "years" }, from: "Date the right to apply accrues" },
  { key: "slp", group: "Supreme Court", label: "Special Leave Petition", provision: "Order XXII r.2 — Supreme Court Rules, 2013", period: { n: 90, unit: "days" }, from: "Date of the judgment or order under challenge" },
  { key: "sc-review", group: "Supreme Court", label: "Review petition in the Supreme Court", provision: "Order XLVII r.2 — Supreme Court Rules, 2013", period: { n: 30, unit: "days" }, from: "Date of the judgment or order" },
  { key: "crl-appeal-hc", group: "Criminal", label: "Criminal appeal against conviction to the High Court", provision: "Art. 115(b)(i) — Limitation Act, 1963", period: { n: 60, unit: "days" }, from: "Date of the sentence or order" },
  { key: "crl-appeal-other", group: "Criminal", label: "Criminal appeal against conviction to any other court", provision: "Art. 115(b)(ii) — Limitation Act, 1963", period: { n: 30, unit: "days" }, from: "Date of the sentence or order" },
  { key: "crl-appeal-acquittal", group: "Criminal", label: "State appeal against acquittal (with leave)", provision: "Art. 114(a) — Limitation Act, 1963", period: { n: 90, unit: "days" }, from: "Date of the order of acquittal" },
  { key: "crl-complaint-fine", group: "Criminal", label: "Taking cognizance — offence punishable with fine only", provision: "BNSS s.514 (CrPC s.468)", period: { n: 6, unit: "months" }, from: "Date of the offence (or knowledge — see BNSS s.515)" },
  { key: "crl-complaint-1y", group: "Criminal", label: "Taking cognizance — imprisonment up to 1 year", provision: "BNSS s.514 (CrPC s.468)", period: { n: 1, unit: "years" }, from: "Date of the offence (or knowledge — see BNSS s.515)" },
  { key: "crl-complaint-3y", group: "Criminal", label: "Taking cognizance — imprisonment over 1 year up to 3 years", provision: "BNSS s.514 (CrPC s.468)", period: { n: 3, unit: "years" }, from: "Date of the offence (or knowledge — see BNSS s.515)" },
  { key: "ni138-notice", group: "Cheque bounce (NI Act)", label: "Demand notice after cheque dishonour", provision: "s.138 proviso (b) — NI Act, 1881", period: { n: 30, unit: "days" }, from: "Date the bank's dishonour memo is received" },
  { key: "ni138-complaint", group: "Cheque bounce (NI Act)", label: "Complaint after notice period expires", provision: "s.142(1)(b) — NI Act, 1881", period: { n: 1, unit: "months" }, from: "Day after the 15-day payment period (from receipt of notice) expires" },
  { key: "arb-34", group: "Arbitration & commercial", label: "Application to set aside arbitral award", provision: "s.34(3) — Arbitration and Conciliation Act, 1996", period: { n: 3, unit: "months" }, from: "Date the award is received", note: "Court may allow a further 30 days on sufficient cause, but not beyond." },
  { key: "ws-commercial", group: "Arbitration & commercial", label: "Written statement in a commercial suit", provision: "Order VIII r.1 CPC (Commercial Courts Act)", period: { n: 30, unit: "days" }, from: "Date of service of summons", note: "Extendable to 120 days at most; the right is forfeited after that." },
  { key: "ws-civil", group: "Arbitration & commercial", label: "Written statement in an ordinary civil suit", provision: "Order VIII r.1 CPC", period: { n: 30, unit: "days" }, from: "Date of service of summons", note: "Court may extend up to 90 days for recorded reasons." },
  { key: "consumer-complaint", group: "Consumer", label: "Consumer complaint", provision: "s.69 — Consumer Protection Act, 2019", period: { n: 2, unit: "years" }, from: "Date the cause of action arises" },
  { key: "consumer-appeal-state", group: "Consumer", label: "Appeal to State Commission", provision: "s.41 — Consumer Protection Act, 2019", period: { n: 45, unit: "days" }, from: "Date of the District Commission's order" },
  { key: "consumer-appeal-national", group: "Consumer", label: "Appeal to National Commission", provision: "s.51 — Consumer Protection Act, 2019", period: { n: 30, unit: "days" }, from: "Date of the State Commission's order" },
  { key: "it-cita", group: "Income Tax", label: "Appeal to CIT(A)", provision: "s.249(2) — Income-tax Act, 1961", period: { n: 30, unit: "days" }, from: "Date of service of the notice of demand / order" },
  { key: "it-itat", group: "Income Tax", label: "Appeal to ITAT", provision: "s.253(3) — Income-tax Act, 1961", period: { n: 60, unit: "days" }, from: "Date the order is communicated" },
  { key: "it-hc", group: "Income Tax", label: "Appeal to High Court", provision: "s.260A(2)(a) — Income-tax Act, 1961", period: { n: 120, unit: "days" }, from: "Date the ITAT order is received" },
  { key: "caveat", group: "Other", label: "Caveat stays in force", provision: "s.148A(5) CPC", period: { n: 90, unit: "days" }, from: "Date the caveat is lodged" },
];

function addPeriod(iso: string, p: LimitationRule["period"]): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  if (p.unit === "days") return new Date(Date.UTC(y, m - 1, d + p.n)).toISOString().slice(0, 10);
  const months = p.unit === "years" ? p.n * 12 : p.n;
  const ty = y + Math.floor((m - 1 + months) / 12);
  const tm = ((m - 1 + months) % 12) + 1;
  const last = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return `${ty}-${String(tm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Last date to file: start + period + excluded days (s.12 / s.14 exclusions). */
export function limitationDeadline(start: string, period: LimitationRule["period"], excludedDays = 0): string {
  const base = addPeriod(start, period);
  return excludedDays ? addPeriod(base, { n: excludedDays, unit: "days" }) : base;
}

export function daysUntil(iso: string): number {
  const t = new Date(); const today = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
}

export const periodLabel = (p: LimitationRule["period"]) => `${p.n} ${p.n === 1 ? p.unit.replace(/s$/, "") : p.unit}`;

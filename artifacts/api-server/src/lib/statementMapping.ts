import { completeJson } from "./ai";
import { suggestCategory } from "./classify";
import { ASSET_OUTFLOW_CATEGORIES, EXPENDITURE_CATEGORIES, INCOME_CATEGORIES, NEUTRAL_CATEGORIES, RECEIPT_CATEGORIES, formatINR, round2 } from "./finance";

/**
 * Mapping of statement rows to heads. The model proposes a head for each row in batches;
 * code checks that every row received a usable result, asks again for the ones that did not,
 * and lists whatever is still unmapped. Results are suggestions until a person approves them.
 */
export const MAP_CATEGORIES = [...INCOME_CATEGORIES, ...RECEIPT_CATEGORIES, ...EXPENDITURE_CATEGORIES, ...ASSET_OUTFLOW_CATEGORIES, ...NEUTRAL_CATEGORIES, "other"];
const VALID = new Set(MAP_CATEGORIES);
const CREDIT_ONLY = new Set(["salary", "business_income", "rental_income", "agricultural_income", "bank_loan", "inheritance", "property_sale", "investment_redemption", "cash_deposit"]);
const DEBIT_ONLY = new Set([...EXPENDITURE_CATEGORIES, ...ASSET_OUTFLOW_CATEGORIES, "cash_withdrawal"]);

export type MapRow = { no: number; page: number; date: string; ref: string; particulars: string; debit: number | null; credit: number | null };
export type MapResult = { category: string | null; party: string | null; reason: string; by: "ai" | "rule" | "none" };
export type RawResult = { no?: unknown; category?: unknown; party?: unknown; reason?: unknown };
export type Classifier = (rows: MapRow[]) => Promise<RawResult[]>;
export type Coverage = { total: number; mapped: number; byModel: number; byRule: number; unmapped: number[] };

const fits = (category: string, r: MapRow) => !((CREDIT_ONLY.has(category) && !r.credit) || (DEBIT_ONLY.has(category) && !r.debit));

/** Runs `fn` over the items with at most `limit` running at once. */
async function pooled<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]!);
  }));
}

const batches = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/**
 * Maps every row. Guarantees one result per row: from the model, else from the keyword rules,
 * else an explicit "not mapped" result — a row is never silently left out.
 */
export async function mapAllRows(rows: MapRow[], classify: Classifier, familyNames: string[] = [], batchSize = 60): Promise<{ results: Map<number, MapResult>; coverage: Coverage }> {
  const results = new Map<number, MapResult>();
  /** Rows the model answered without a usable head, with its reason. */
  const declined = new Map<number, string>();
  const ask = async (batch: MapRow[]) => {
    let raw: RawResult[];
    try {
      raw = await classify(batch);
    } catch {
      return; // these rows stay without a result and are asked again
    }
    const byNo = new Map(batch.map((r) => [r.no, r]));
    for (const x of Array.isArray(raw) ? raw : []) {
      const row = byNo.get(Number(x?.no));
      if (!row || results.has(row.no)) continue;
      const category = String(x.category ?? "").trim().toLowerCase();
      const reason = String(x.reason ?? "").trim().slice(0, 200);
      if (VALID.has(category) && fits(category, row)) {
        results.set(row.no, { category, party: String(x.party ?? "").trim().slice(0, 120) || null, reason, by: "ai" });
        declined.delete(row.no);
      } else if (category === "unidentified") {
        declined.set(row.no, reason || "The narration does not show what this entry is");
      } else if (VALID.has(category)) {
        declined.set(row.no, `The suggested head (${category.replace(/_/g, " ")}) does not fit a ${row.credit ? "credit" : "debit"} entry`);
      }
    }
  };
  await pooled(batches(rows, batchSize), 3, ask);
  // Coverage check: every row that has no usable result is asked once more, in smaller batches.
  const missing = rows.filter((r) => !results.has(r.no) && !declined.has(r.no));
  if (missing.length) await pooled(batches(missing, Math.max(10, Math.floor(batchSize / 3))), 3, ask);
  let byRule = 0;
  for (const r of rows) {
    if (results.has(r.no)) continue;
    const rule = suggestCategory(r.particulars, r.debit ?? 0, r.credit ?? 0, familyNames);
    if (rule && fits(rule.category, r)) {
      results.set(r.no, { category: rule.category, party: null, reason: rule.reason, by: "rule" });
      byRule++;
    } else {
      results.set(r.no, { category: null, party: null, reason: declined.get(r.no) ?? "No result was returned for this row", by: "none" });
    }
  }
  const unmapped = rows.filter((r) => !results.get(r.no)?.category).map((r) => r.no);
  const mapped = rows.length - unmapped.length;
  return { results, coverage: { total: rows.length, mapped, byModel: mapped - byRule, byRule, unmapped } };
}

const HEAD_NOTES: Record<string, string> = {
  salary: "salary, pension, DA arrears, government pay credits",
  business_income: "business or professional receipts",
  rental_income: "rent received",
  agricultural_income: "sale of crops, APMC or mandi receipts",
  bank_loan: "loan disbursed by a bank or financial institution",
  personal_loan: "hand loan from or to a person, and its return",
  gift: "gift",
  inheritance: "inheritance",
  property_sale: "sale proceeds of land, site, house or vehicle",
  investment_redemption: "FD maturity, mutual fund redemption, insurance maturity, interest and dividends",
  family_transfer: "transfer from or to a family member",
  cash_deposit: "cash deposited",
  household_expenditure: "household spending: shops, utilities, fuel, card and UPI purchases",
  education_expenditure: "school, college or tuition fees",
  medical_expenditure: "hospital, clinic, pharmacy",
  loan_repayment: "EMI or loan repayment",
  insurance: "insurance premium",
  tax_payment: "income tax, TDS, advance tax, property tax",
  property_purchase: "payment towards land, site, house, registration or stamp duty",
  investment: "FD, RD, mutual fund, shares, PPF, chit fund",
  own_account_transfer: "transfer between the holder's own accounts",
  cash_withdrawal: "ATM or cash withdrawal",
  other: "identified, but none of the heads fits (bank charges, reversals)",
};

const SYSTEM = `You map rows of an Indian bank statement to heads for a financial investigation (Lokayukta disproportionate-assets and Income Tax scrutiny).
For every row given, choose exactly one head from this list:
${MAP_CATEGORIES.map((c) => `- ${c}: ${HEAD_NOTES[c] ?? c.replace(/_/g, " ")}`).join("\n")}
- unidentified: the narration does not show what the entry is (bare cheque numbers, unnamed IMPS/UPI/NEFT, clearing entries). Use this instead of guessing.
Rules:
- A debit row is money going out and a credit row is money coming in; the head must fit the direction.
- "party" is the other person or organisation named in the narration, copied as printed, or "" when none is named.
- "reason" is at most 12 words naming the words in the narration that decided the head.
- Return one entry for EVERY row, using the row's own number. Never skip, merge or add rows.
Return JSON: {"rows": [{"no": number, "category": string, "party": string, "reason": string}]}`;

/** The model-backed classifier used in the app. */
export function modelClassifier(context: { subject?: string | null; familyNames?: string[] } = {}): Classifier {
  const about = [
    context.subject ? `Account holder / person under enquiry: ${context.subject}.` : "",
    context.familyNames?.length ? `Family members: ${context.familyNames.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
  return async (rows) => {
    const lines = rows.map((r) => JSON.stringify({ no: r.no, date: r.date, particulars: `${r.particulars}${r.ref ? ` [ref ${r.ref}]` : ""}`.slice(0, 220), ...(r.debit ? { debit: r.debit } : {}), ...(r.credit ? { credit: r.credit } : {}) }));
    const out = await completeJson<{ rows?: RawResult[] }>(SYSTEM, `${about}\n${rows.length} rows:\n${lines.join("\n")}`, 16000);
    return Array.isArray(out.rows) ? out.rows : [];
  };
}

const head = (c: string | null) => (c ? c.replace(/_/g, " ").replace(/^./, (m) => m.toUpperCase()) : "Not mapped");
const cell = (s: string) => s.replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const inr = (n: number | null | undefined) => (n ? formatINR(n) : "");

export type MappedRow = MapRow & { category: string | null; party: string | null; reason: string | null; needsCheck?: boolean };
export type MappingTables = { summary: string; rows: string };

/** The mapping as Markdown tables, built from the stored rows so nothing is typed by the model. */
export function mappingTables(rows: MappedRow[]): { tables: MappingTables; byHead: { head: string; entries: number; debit: number; credit: number }[] } {
  const groups = new Map<string, { head: string; entries: number; debit: number; credit: number }>();
  for (const r of rows) {
    const key = r.category ?? "";
    const g = groups.get(key) ?? { head: head(r.category), entries: 0, debit: 0, credit: 0 };
    g.entries++;
    g.debit = round2(g.debit + (r.debit ?? 0));
    g.credit = round2(g.credit + (r.credit ?? 0));
    groups.set(key, g);
  }
  const order = [...MAP_CATEGORIES, ""].filter((c) => groups.has(c));
  const byHead = order.map((c) => groups.get(c)!);
  const totalDr = round2(rows.reduce((s, r) => s + (r.debit ?? 0), 0));
  const totalCr = round2(rows.reduce((s, r) => s + (r.credit ?? 0), 0));
  const summary = [
    "| Head | Entries | Debit (₹) | Credit (₹) |",
    "|---|---:|---:|---:|",
    ...byHead.map((g) => `| ${g.head} | ${g.entries} | ${inr(g.debit)} | ${inr(g.credit)} |`),
    `| **Total** | **${rows.length}** | **${inr(totalDr)}** | **${inr(totalCr)}** |`,
  ].join("\n");
  const list = [
    "| # | Date | Page | Particulars | Debit (₹) | Credit (₹) | Suggested head | Party | Basis |",
    "|---:|---|---:|---|---:|---:|---|---|---|",
    ...rows.map((r) => `| ${r.no} | ${cell(r.date)} | ${r.page} | ${cell(r.particulars)}${r.needsCheck ? " ⚠ check original" : ""} | ${inr(r.debit)} | ${inr(r.credit)} | ${head(r.category)} | ${cell(r.party ?? "")} | ${cell(r.reason ?? "")} |`),
    `| | | | **Total (${rows.length} rows)** | **${inr(totalDr)}** | **${inr(totalCr)}** | | | |`,
  ].join("\n");
  return { tables: { summary, rows: list }, byHead };
}

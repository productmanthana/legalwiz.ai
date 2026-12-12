import { useMemo, useState } from "react";
import { Check, ClipboardList, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Blanks the assistant leaves in a draft: "[to be inserted: father's name]" or plain "[to be inserted]". */
const BLANK = /\[\s*to be inserted\s*(?::\s*([^\]]*?))?\s*\]/gi;
const LONG = /address|facts|ground|description|details of|particulars of|reason|circumstance|brief|history|narrat/i;
/** Narrative or optional items: shown under "More details", not in the main table. */
const OPTIONAL = /otherwise|not applicable|if any|circumstance|ground|reason|antecedent|character|health|medical|family|employment|business|occupation of|fact|particulars of|description|history|brief|undertaking|surety|condition/i;

type Field = { key: string; label: string; context: string; count: number; optional: boolean };
type Hit = { start: number; end: number; key: string; label: string; context: string };

const OTHER = /\b(respondent|defendant|opposite|complainant|other side|accused no|victim|witness|landlord|tenant|husband|wife|seller|buyer|purchaser|vendor|lessor|lessee|drawer|payee)\b/;

/** One plain name per kind of fact, so "Name", "Name of applicant" and "Full name of accused" share a row. */
function canonical(label: string, before: string): { key: string; label: string } | null {
  const l = label.toLowerCase();
  const b = before.toLowerCase().replace(/[*_#]/g, "").replace(/\s+/g, " ").slice(-50);
  const who = OTHER.test(l) ? "other" : "client";
  const pick = (key: string, name: string) => ({ key: who === "other" && /^(name|father|age|address|occupation)$/.test(key) ? `other-${key}` : key, label: who === "other" && /^(name|father|age|address|occupation)$/.test(key) ? `${name} (other side)` : name });
  const firDated = /(fir|crime)[^\n]{0,40}dated\s*$/.test(b);
  if (l) {
    if (/^(date|dated)$/.test(l) && firDated) return { key: "fir-date", label: "FIR date" };
    if (/father|parent|s\/o|d\/o|w\/o|husband.?s name|spouse/.test(l)) return pick("father", "Father's / husband's name");
    if (/advocate|counsel|enrol/.test(l)) return { key: "advocate", label: "Advocate's name" };
    if (/police station|\bps\b/.test(l)) return { key: "ps", label: "Police station" };
    if (/court|designation|bench|forum|tribunal|magistrate|judge/.test(l)) return { key: "court", label: "Court" };
    if (/\bfir\b|crime/.test(l) && /date/.test(l)) return { key: "fir-date", label: "FIR date" };
    if (/\bfir\b|crime no|crime number/.test(l)) return { key: "fir", label: "FIR / Crime No." };
    if (/section|offence|provision/.test(l)) return { key: "sections", label: "Sections / offences" };
    if (/arrest/.test(l) && /date/.test(l)) return { key: "arrest-date", label: "Date of arrest" };
    if (/^(full )?(name|names)$|name of (the )?(accused|applicant|petitioner|plaintiff|appellant|deponent|client|complainant)|(accused|applicant|petitioner|plaintiff|appellant|deponent|client).{0,10}name/.test(l)) return pick("name", "Client's name");
    if (/\bname\b/.test(l) && OTHER.test(l)) return pick("name", "Name");
    if (/\bage\b|aged/.test(l)) return pick("age", "Age");
    if (/address|residing|resident/.test(l)) return pick("address", "Address");
    if (/^occupation|profession/.test(l)) return pick("occupation", "Occupation");
    if (/^place$|place of signing|place of verification/.test(l)) return { key: "place", label: "Place" };
    if (/^date$|date of (signing|verification|filing)/.test(l)) return { key: "date", label: "Date of signing" };
    if (/(case|application|petition|suit|appeal|complaint|misc).{0,12}(no|number)/.test(l)) return { key: "case-no", label: "Case / application No." };
    return null;
  }
  // Unlabelled blank: read the words just before it.
  if (/(s\/o|d\/o|w\/o|son of|daughter of|wife of)\s*$/.test(b)) return pick("father", "Father's / husband's name");
  if (/aged about\s*$|age\s*:?\s*$/.test(b)) return pick("age", "Age");
  if (/(residing at|resident of|r\/o|address\s*:?)\s*$/.test(b)) return pick("address", "Address");
  if (/(fir|crime)[^.]{0,20}no\.?\s*$/.test(b)) return { key: "fir", label: "FIR / Crime No." };
  if (firDated) return { key: "fir-date", label: "FIR date" };
  if (/(police station\s*:?|registered at|registered with)\s*$/.test(b)) return { key: "ps", label: "Police station" };
  if (/sections?\s*$/.test(b)) return { key: "sections", label: "Sections / offences" };
  if (/place\s*:?\s*$/.test(b)) return { key: "place", label: "Place" };
  if (/date\s*:?\s*$/.test(b)) return { key: "date", label: "Date of signing" };
  if (/(application|petition|case|suit|appeal|misc)[^.]{0,15}no\.?\s*$/.test(b)) return { key: "case-no", label: "Case / application No." };
  if (/(court of the|before the)\s*$/.test(b)) return { key: "court", label: "Court" };
  if (/(accused\/applicant|applicant|accused|petitioner|plaintiff|deponent|i)\s*,?\s*$/.test(b)) return pick("name", "Client's name");
  if (/arrested on\s*$/.test(b)) return { key: "arrest-date", label: "Date of arrest" };
  return null;
}

/** Every blank in the text, with the row it belongs to. Fill and table use the same keys. */
function scan(text: string): Hit[] {
  const hits: Hit[] = [];
  let unnamed = 0;
  for (const m of text.matchAll(BLANK)) {
    const raw = (m[1] ?? "").replace(/\s+/g, " ").trim();
    const before = text.slice(Math.max(0, m.index! - 80), m.index!).replace(/\[[^\]]*\]/g, "…");
    const c = canonical(raw, before);
    const context = around(text, m.index!, m[0].length);
    if (c) hits.push({ start: m.index!, end: m.index! + m[0].length, key: c.key, label: c.label, context });
    else if (raw) hits.push({ start: m.index!, end: m.index! + m[0].length, key: `l:${raw.toLowerCase()}`, label: raw[0]!.toUpperCase() + raw.slice(1), context });
    else hits.push({ start: m.index!, end: m.index! + m[0].length, key: `u:${++unnamed}`, label: "Other detail", context });
  }
  return hits;
}

/** One row per kind of fact; the same fact used in many places is typed once. */
export function draftBlanks(text: string): Field[] {
  const fields: Field[] = [];
  for (const h of scan(text)) {
    const f = fields.find((x) => x.key === h.key);
    if (f) { f.count++; continue; }
    const optional = h.key.startsWith("u:") || (h.key.startsWith("l:") && (OPTIONAL.test(h.label) || h.label.split(" ").length > 6));
    fields.push({ key: h.key, label: h.label, context: h.context, count: 1, optional });
  }
  return fields;
}

/** The words just before a blank, so a row can be told apart ("…Crime No. ___"). */
function around(text: string, at: number, len: number): string {
  const before = text.slice(Math.max(0, at - 60), at).replace(/^[^[]*?\]/, "…").replace(/[*#_>`]/g, "").replace(/\s+/g, " ").replace(/\[[^\]]*\]/g, "…").trim();
  const after = text.slice(at + len, at + len + 30).replace(/\[[^\]]*$/, "…").replace(/[*#_>`]/g, "").replace(/\s+/g, " ").replace(/\[[^\]]*\]/g, "…").trim();
  return `${before.length >= 55 ? "…" : ""}${before.split(" ").slice(-7).join(" ")} ____ ${after.split(" ").slice(0, 4).join(" ")}`.trim();
}

/** Puts the entered values into the draft; blanks left empty stay as they are. */
export function fillBlanks(text: string, values: Record<string, string>): string {
  let out = "";
  let last = 0;
  for (const h of scan(text)) {
    const v = values[h.key]?.trim();
    out += text.slice(last, h.start) + (v ? v : text.slice(h.start, h.end));
    last = h.end;
  }
  return out + text.slice(last);
}

/**
 * Shown under a draft that still has blanks: a table with one row per missing particular, so the
 * advocate types the address, FIR number, dates and so on once and they go into every place in the paper.
 */
export function DraftFillTable({ content, onApply }: { content: string; onApply: (filled: string) => Promise<void> | void }) {
  const fields = useMemo(() => draftBlanks(content), [content]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [more, setMore] = useState(false);
  if (!fields.length) return null;
  const main = fields.filter((f) => !f.optional);
  const extra = fields.filter((f) => f.optional);
  const shown = main.length ? (more ? [...main, ...extra] : main) : extra;
  const entered = fields.filter((f) => values[f.key]?.trim()).length;

  const apply = async () => {
    setSaving(true);
    try {
      await onApply(fillBlanks(content, values));
      setValues({});
    } finally { setSaving(false); }
  };

  const set = (key: string, val: string) => setValues((v) => ({ ...v, [key]: val }));

  return (
    <div className="mt-3 rounded-lg border bg-card" data-testid="draft-fill-table">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <ClipboardList className="h-4 w-4 text-[hsl(var(--teal))]" />
        <span className="text-sm font-medium">Fill in the details</span>
        <span className="text-[11px] text-muted-foreground">Type each detail once; it goes into every place in the document.</span>
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-2.5 p-3 sm:grid-cols-2">
        {shown.map((f, i) => (
          <label key={f.key} className={LONG.test(f.label) ? "sm:col-span-2 block" : "block"}>
            <span className="mb-1 block text-xs font-medium">
              {f.label}
              {f.optional && <span className="ml-1.5 font-normal text-muted-foreground">near “{f.context}”</span>}
            </span>
            {LONG.test(f.label) ? (
              <Textarea rows={2} className="min-h-[38px] text-sm" value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} data-testid={`fill-${i}`} />
            ) : (
              <Input className="h-9 text-sm" value={values[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} data-testid={`fill-${i}`} />
            )}
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2">
        {main.length > 0 && extra.length > 0 ? (
          <button type="button" onClick={() => setMore((v) => !v)} className="text-[11px] font-medium text-primary hover:underline" data-testid="button-fill-more">
            {more ? "Hide optional details" : `${extra.length} more optional ${extra.length === 1 ? "detail" : "details"}`}
          </button>
        ) : <span className="text-[11px] text-muted-foreground">Empty boxes stay as [to be inserted].</span>}
        <Button size="sm" onClick={apply} disabled={!entered || saving} data-testid="button-fill-apply">
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Put into the document
        </Button>
      </div>
    </div>
  );
}

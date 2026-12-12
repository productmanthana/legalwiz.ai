import { useMemo, useState } from "react";
import { ArrowRight, BarChart3, CalendarClock, Loader2, Repeat, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Field, Notice, PageHeader, Panel, Tag, nativeSelect } from "@/components/common";
import { LimitationCalculator } from "@/components/limitation-calculator";
import { KanoonDocDialog, type KanoonDocRef } from "@/components/kanoon-doc-dialog";
import { LAW_MAP, searchLawMap } from "@/lib/criminal-law-map";
import { KANOON_COURT_GROUPS } from "@/lib/kanoon-filters";
import { getJson } from "@/lib/declaration";
import { errMsg, fdate } from "@/lib/format";
import { cn } from "@/lib/utils";

function SectionFinder() {
  const [q, setQ] = useState(""); const [law, setLaw] = useState("");
  const rows = useMemo(() => searchLawMap(q, law), [q, law]);
  return (
    <Panel title="Old law → new law section finder" description="IPC → BNS, CrPC → BNSS and Evidence Act → BSA (in force from 1 July 2024). Type a section number from either law, or words like “cheating”.">
      <div className="flex flex-wrap gap-2 mb-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. 420, 498A, 438, 65B, murder" className="pl-8" data-testid="input-section-search" />
        </div>
        <select className={nativeSelect} value={law} onChange={(e) => setLaw(e.target.value)} data-testid="select-law">
          <option value="">All three laws</option><option>IPC → BNS</option><option>CrPC → BNSS</option><option>Evidence Act → BSA</option>
        </select>
      </div>
      {!rows.length ? <EmptyState icon={<Repeat className="h-6 w-6" />} title="Not in the quick table" body="Check the official correspondence table published by the Ministry of Home Affairs for this section." /> : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm" data-testid="table-sections">
            <thead className="bg-muted/50 text-xs text-muted-foreground"><tr><th className="px-3 py-2 text-left">Law</th><th className="px-3 py-2 text-left">Old section</th><th></th><th className="px-3 py-2 text-left">New section</th><th className="px-3 py-2 text-left">Subject</th></tr></thead>
            <tbody>
              {rows.slice(0, 80).map((r) => (
                <tr key={`${r.law}-${r.old}-${r.next}`} className="border-t align-top">
                  <td className="px-3 py-2 whitespace-nowrap"><Tag tone={r.law.startsWith("IPC") ? "navy" : r.law.startsWith("CrPC") ? "teal" : "brass"}>{r.law}</Tag></td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap">{r.old}</td>
                  <td className="py-2"><ArrowRight className="h-3.5 w-3.5 text-muted-foreground" /></td>
                  <td className="px-3 py-2 font-semibold whitespace-nowrap text-[hsl(var(--teal))]">{r.next}</td>
                  <td className="px-3 py-2">{r.subject}{r.note && <div className="text-xs text-muted-foreground mt-0.5">{r.note}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{LAW_MAP.length} commonly used sections. Wording and punishment sometimes changed — read the new section before citing. Offences committed before 1 July 2024 are still tried under the old law.</p>
    </Panel>
  );
}

type BenchResult = { judge: string; topic: string; found: number; sampled: number; byYear: Record<string, number>; byCourt: Record<string, number>; results: (KanoonDocRef & { summary: string | null })[] };

function Bars({ data, label }: { data: Record<string, number>; label: string }) {
  const entries = Object.entries(data).sort((a, b) => (label === "year" ? b[0].localeCompare(a[0]) : b[1] - a[1])).slice(0, 10);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div className="space-y-1">
      {entries.map(([k, v]) => (
        <div key={k} className="flex items-center gap-2 text-xs">
          <span className="w-32 truncate text-muted-foreground" title={k}>{k}</span>
          <div className="h-3 flex-1 rounded bg-muted"><div className="h-3 rounded bg-[hsl(var(--teal))]" style={{ width: `${(v / max) * 100}%` }} /></div>
          <span className="w-6 text-right font-medium">{v}</span>
        </div>
      ))}
    </div>
  );
}

function BenchAnalytics() {
  const [judge, setJudge] = useState(""); const [topic, setTopic] = useState(""); const [court, setCourt] = useState("");
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<BenchResult | null>(null); const [open, setOpen] = useState<KanoonDocRef | null>(null);
  const run = async () => {
    setBusy(true); setErr(null);
    try { setRes(await getJson<BenchResult>(`bench-analytics?${new URLSearchParams({ judge, topic, court }).toString()}`)); }
    catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Panel title="Bench analytics" description="Judgments written by a judge, searched on Janata Kanoon — with a year-wise and court-wise count of the latest judgments, and the list to read.">
      <form className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_200px_auto] items-end mb-3" onSubmit={(e) => { e.preventDefault(); if (judge.trim().length >= 3) run(); }}>
        <Field label="Judge's name"><Input value={judge} onChange={(e) => setJudge(e.target.value)} placeholder="Surname is enough, e.g. Nagarathna" data-testid="input-bench-judge" /></Field>
        <Field label="Subject (optional)"><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. anticipatory bail" data-testid="input-bench-topic" /></Field>
        <Field label="Court">
          <select className={nativeSelect + " w-full"} value={court} onChange={(e) => setCourt(e.target.value)} data-testid="select-bench-court">
            {KANOON_COURT_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value || "all"} value={o.value}>{o.label}</option>)}</optgroup>)}
          </select>
        </Field>
        <Button type="submit" disabled={busy || judge.trim().length < 3} data-testid="button-bench-search">{busy ? <Loader2 className="animate-spin" /> : <BarChart3 />}Analyse</Button>
      </form>
      {err && <Notice tone="danger">{err}</Notice>}
      {res && (
        <div className="space-y-4" data-testid="result-bench">
          <div className="text-sm"><span className="font-semibold">{res.found.toLocaleString("en-IN")}</span> judgments found for <b>{res.judge}</b>{res.topic && <> on “{res.topic}”</>}. Breakdown below is of the latest {res.sampled}.</div>
          {res.sampled > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div><div className="mb-1.5 text-xs font-semibold text-muted-foreground">By year</div><Bars data={res.byYear} label="year" /></div>
              <div><div className="mb-1.5 text-xs font-semibold text-muted-foreground">By court</div><Bars data={res.byCourt} label="court" /></div>
            </div>
          )}
          <div className="divide-y rounded-md border">
            {res.results.map((r) => (
              <button key={r.tid} type="button" onClick={() => setOpen({ ...r, query: res.topic || null })} className="block w-full px-3 py-2 text-left hover:bg-muted/40">
                <div className="text-sm font-medium" dangerouslySetInnerHTML={{ __html: r.title }} />
                <div className="text-xs text-muted-foreground">{[r.court, r.date && fdate(r.date)].filter(Boolean).join(" · ")}</div>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">Counts show what has been published, not how a judge will decide. Do not use them to predict the outcome of a case.</p>
        </div>
      )}
      <KanoonDocDialog doc={open} onClose={() => setOpen(null)} onOpen={setOpen} />
    </Panel>
  );
}

const TOOLS = [
  { k: "limitation", label: "Limitation calculator", icon: CalendarClock },
  { k: "sections", label: "IPC → BNS finder", icon: Repeat },
  { k: "bench", label: "Bench analytics", icon: BarChart3 },
] as const;

export default function LawTools() {
  const [tool, setTool] = useState<(typeof TOOLS)[number]["k"]>(() => (new URLSearchParams(window.location.search).get("tool") as "limitation") || "limitation");
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Practice tools" title="Law Tools" description="Quick tools for daily practice. To save a limitation date on a matter, open the case → Hearings & Dates." />
      <div className="flex flex-wrap gap-2">
        {TOOLS.map((t) => (
          <button key={t.k} type="button" onClick={() => setTool(t.k)} data-testid={`tab-tool-${t.k}`}
            className={cn("inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium", tool === t.k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary")}>
            <t.icon className="h-4 w-4" />{t.label}
          </button>
        ))}
      </div>
      {tool === "limitation" && <Panel title="Limitation calculator" description="Pick what you are filing and the starting date to get the last date."><LimitationCalculator /></Panel>}
      {tool === "sections" && <SectionFinder />}
      {tool === "bench" && <BenchAnalytics />}
    </div>
  );
}

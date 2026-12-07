import { useEffect, useRef, useState } from "react";
import { Globe, ExternalLink, Plus, Loader2, Check, BookOpen, Zap, Filter, X } from "lucide-react";
import { useCreateLegalReference } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel, Tag, Field, nativeSelect } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/format";
import { AskAiButton } from "@/components/judgment-chat";
import { KanoonDocDialog, type KanoonDocRef } from "@/components/kanoon-doc-dialog";
import { KANOON_COURT_GROUPS } from "@/lib/kanoon-filters";
import { KanoonAttribution } from "@/components/kanoon-attribution";

type OnlineJudgment = { tid?: string; title: string; court: string | null; date: string | null; url: string; summary: string | null };

type Filters = { doctypes: string; from: string; to: string; cite: string; author: string; judge: "author" | "bench"; title: string };
const EMPTY: Filters = { doctypes: "", from: "", to: "", cite: "", author: "", judge: "author", title: "" };

type State = { loading: boolean; q?: string; results?: OnlineJudgment[]; found?: number; error?: string; cached?: boolean; source?: string; page?: number };

function queryString(term: string, f: Filters, page: number): string {
  // Newest first, so judgments up to today appear before older decisions.
  const p = new URLSearchParams({ q: term, sort: "mostrecent" });
  if (f.doctypes) p.set("doctypes", f.doctypes);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.cite.trim()) p.set("cite", f.cite.trim());
  if (f.author.trim()) p.set(f.judge, f.author.trim());
  if (f.title.trim()) p.set("title", f.title.trim());
  if (page > 0) p.set("page", String(page));
  return p.toString();
}

/**
 * Judgment search over Indian Kanoon with the API's own filters: court/tribunal
 * (doctypes), date range, citation, judge (author/bench) and title words.
 * Results are cached for a day and each judgment is downloaded once.
 */
export function LegalOnlineResults({ query, onAdded }: { query: string; onAdded: () => void }) {
  const [state, setState] = useState<State>({ loading: false });
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [openDoc, setOpenDoc] = useState<KanoonDocRef | null>(null);
  const cr = useCreateLegalReference();
  const { toast } = useToast();
  const q = query.trim();
  const term = q || filters.cite.trim();
  const active = term.length >= 3;
  const fkey = JSON.stringify(filters);
  const filterCount = Object.entries(filters).filter(([k, v]) => k !== "judge" && String(v).trim()).length;

  const kanoon = `https://indiankanoon.org/search/?formInput=${encodeURIComponent(`${term} sortby: mostrecent`)}`;
  const latest = useRef("");

  const run = async (searchTerm: string, f: Filters, page: number, append: boolean) => {
    latest.current = searchTerm;
    setState((s) => ({ ...s, loading: true, q: searchTerm }));
    try {
      let res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/search?${queryString(searchTerm, f, page)}`, { credentials: "include" });
      // Indian Kanoon not configured on this workspace: fall back to the web search.
      if (res.status === 503) res = await fetch(`${import.meta.env.BASE_URL}api/legal-online-search?q=${encodeURIComponent(searchTerm)}`, { credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Search failed");
      if (latest.current !== searchTerm) return;
      setState((s) => ({
        loading: false,
        q: searchTerm,
        results: append ? [...(s.results ?? []), ...(body.results ?? [])] : body.results,
        found: body.found,
        cached: body.cached,
        source: body.source,
        page,
      }));
    } catch (e) {
      if (latest.current === searchTerm) setState({ loading: false, q: searchTerm, error: errMsg(e) });
    }
  };

  // Search runs by itself once the user stops typing or changes a filter.
  useEffect(() => {
    if (!active) {
      latest.current = "";
      setState({ loading: false });
      return;
    }
    const t = setTimeout(() => run(term, filters, 0, false), 900);
    return () => clearTimeout(t);
  }, [term, fkey]);

  const set = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v }));

  const add = (r: OnlineJudgment) =>
    cr.mutate(
      { data: { sourceType: "judgment", title: r.title, court: r.court, decisionDate: r.date, sourceUrl: r.url, summary: r.summary, categories: [], bindingStatus: "not_assessed" } },
      { onSuccess: () => { setAdded((s) => new Set(s).add(r.url)); onAdded(); }, onError: (e) => toast({ title: "Failed", description: errMsg(e), variant: "destructive" }) },
    );

  if (!active) return null;
  const shown = state.results?.length ?? 0;
  return (
    <>
      <Panel className="mt-6" title="Judgments online" description="Supreme Court, High Courts and tribunals via Indian Kanoon. Research leads only: verify before citing."
        actions={<div className="flex gap-2">
          {state.cached && <Tag tone="teal">Cached — no cost</Tag>}
          <Button variant="outline" size="sm" asChild><a href={kanoon} target="_blank" rel="noreferrer"><ExternalLink />Indian Kanoon (newest)</a></Button>
          <Button size="sm" onClick={() => run(term, filters, 0, false)} disabled={state.loading} data-testid="button-search-online">{state.loading ? <Loader2 className="animate-spin" /> : <Globe />}Refresh</Button>
        </div>}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mb-4">
          <Field label="Court or tribunal">
            <select className={nativeSelect} value={filters.doctypes} onChange={(e) => set("doctypes", e.target.value)} data-testid="select-doctypes">
              {KANOON_COURT_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Published from"><Input type="date" value={filters.from} onChange={(e) => set("from", e.target.value)} data-testid="input-from-date" /></Field>
          <Field label="Published to"><Input type="date" value={filters.to} onChange={(e) => set("to", e.target.value)} data-testid="input-to-date" /></Field>
          <Field label="Citation"><Input placeholder="e.g. 1993 AIR" value={filters.cite} onChange={(e) => set("cite", e.target.value)} data-testid="input-cite" /></Field>
          <Field label="Judge">
            <div className="flex gap-2">
              <Input placeholder="e.g. arijit pasayat" value={filters.author} onChange={(e) => set("author", e.target.value)} data-testid="input-judge" />
              <select className={nativeSelect} value={filters.judge} onChange={(e) => set("judge", e.target.value)} data-testid="select-judge-mode">
                <option value="author">Wrote it</option>
                <option value="bench">On the bench</option>
              </select>
            </div>
          </Field>
          <Field label="Words in title"><Input placeholder="e.g. disproportionate assets" value={filters.title} onChange={(e) => set("title", e.target.value)} data-testid="input-title-words" /></Field>
        </div>
        <div className="flex items-center gap-2 mb-3 text-[11px] text-muted-foreground">
          <Filter className="h-3 w-3" />
          <span>Combine words with <b>ANDD</b>, <b>ORR</b>, <b>NOTT</b> (capitalised, spaces around). NCLT/NCLAT are not covered by Indian Kanoon.</span>
          {!!filterCount && <Button size="sm" variant="ghost" className="h-6 ml-auto" onClick={() => setFilters(EMPTY)} data-testid="button-clear-filters"><X />Clear filters</Button>}
        </div>

        <div className="mb-2"><KanoonAttribution /></div>

        {state.loading && !shown ? <p className="text-sm text-muted-foreground">Searching Indian Kanoon for “{state.q}”…</p>
          : state.error ? <p className="text-sm text-destructive">{state.error}</p>
          : !state.results ? <p className="text-sm text-muted-foreground">Searching for “{term}” shortly…</p>
          : !state.results.length ? <p className="text-sm text-muted-foreground">No judgments found for “{state.q}”. Try fewer filters or other words.</p>
          : <>
            <div className="text-xs text-muted-foreground mb-2" data-testid="text-found">Showing {shown} of {state.found ?? shown} judgment(s)</div>
            <ul className="divide-y" data-testid="online-results">{state.results.map((r) => (
              <li key={r.url} className="py-3 flex gap-3 items-start">
                <div className="flex-1 min-w-0">
                  <a href={r.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{r.title}</a>
                  <div className="text-xs text-muted-foreground">{[r.court, r.date].filter(Boolean).join(" · ")}</div>
                  {r.summary && <p className="text-sm mt-1 line-clamp-3">{r.summary}</p>}
                </div>
                <div className="flex flex-col items-end gap-1">
                  {r.tid && <Button size="sm" variant="outline" onClick={() => setOpenDoc({ tid: r.tid!, title: r.title, court: r.court, date: r.date, url: r.url, query: term })} data-testid={`button-open-${r.tid}`}><BookOpen />Read</Button>}
                  <AskAiButton judgment={r} />
                  <Button size="sm" variant="ghost" disabled={added.has(r.url) || cr.isPending} onClick={() => add(r)}>
                    {added.has(r.url) ? <><Check />Added</> : <><Plus />Add to library</>}
                  </Button>
                </div>
              </li>
            ))}</ul>
            {shown < (state.found ?? 0) && (
              <div className="pt-3 flex justify-center">
                <Button variant="outline" size="sm" disabled={state.loading} onClick={() => run(term, filters, (state.page ?? 0) + 1, true)} data-testid="button-load-more">
                  {state.loading ? <Loader2 className="animate-spin" /> : null}Load more
                </Button>
              </div>
            )}
          </>}
        {state.source === "indiankanoon" && <p className="text-[11px] text-muted-foreground mt-3 flex items-center gap-1"><Zap className="h-3 w-3" />Searches are cached for 24 hours per filter set and each judgment is stored once, so repeat use costs nothing.</p>}
      </Panel>
      <KanoonDocDialog doc={openDoc} onClose={() => setOpenDoc(null)} onOpen={setOpenDoc} />
    </>
  );
}

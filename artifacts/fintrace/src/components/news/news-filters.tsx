import { useEffect, useState } from "react";
import { Filter, Search, X } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";

/** Every filter a news listing offers. Empty string means "no restriction". */
export type NewsFilterValue = {
  q: string;
  court: string;
  topic: string;
  outcome: string;
  law: string;
  from: string;
  to: string;
  audio: boolean;
  sort: "newest" | "oldest";
};

export const EMPTY_FILTERS: NewsFilterValue = {
  q: "", court: "", topic: "", outcome: "", law: "", from: "", to: "", audio: false, sort: "newest",
};

/** The choices the filter offers, read from the reports themselves. */
export type NewsFacets = {
  courts: { key: string; name: string; short: string; count: number }[];
  topics: { name: string; count: number }[];
  outcomes: string[];
  laws: string[];
};

export function activeFilterCount(v: NewsFilterValue): number {
  return [v.q, v.court, v.topic, v.outcome, v.law, v.from, v.to].filter(Boolean).length
    + (v.audio ? 1 : 0) + (v.sort === "oldest" ? 1 : 0);
}

const select = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";
const label = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";
const LAWS = "news-law-options";

/** Types a value only once the user pauses, so each keystroke is not a new request. */
function useTyped(value: string, onCommit: (v: string) => void) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const t = setTimeout(() => onCommit(text), 350);
    return () => clearTimeout(t);
  }, [text]);
  return [text, setText] as const;
}

/**
 * The filter bar on every news listing (Supreme Court, High Courts, each High Court, topics and
 * search): court, topic, outcome, Act or section, judgment dates, audio and reading order.
 */
export function NewsFilters({ value, facets, total, allowAllCourt, allowAllTopic, onChange, onClear }: {
  value: NewsFilterValue;
  facets?: NewsFacets;
  total?: number;
  allowAllCourt: boolean;
  allowAllTopic: boolean;
  onChange: (patch: Partial<NewsFilterValue>) => void;
  onClear: () => void;
}) {
  const [q, setQ] = useTyped(value.q, (v) => onChange({ q: v }));
  const [law, setLaw] = useTyped(value.law, (v) => onChange({ law: v }));
  const count = activeFilterCount(value);

  return (
    <section aria-label="Filter the reports" className="border-y py-4" data-testid="news-filters">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary"><Filter className="size-4" /> Filter the reports</p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {typeof total === "number" && <span data-testid="text-filter-total">{total} {total === 1 ? "report" : "reports"}</span>}
          {count > 0 && <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={onClear} data-testid="button-clear-filters"><X /> Clear all</Button>}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={label}>Search this list</span>
          <span className="relative mt-1 block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="A party, a section, a word from the headline" className="!pl-9" aria-label="Search this list" data-testid="input-filter-search" />
          </span>
        </label>

        <label className="block">
          <span className={label}>Court</span>
          <select className={`${select} mt-1`} value={value.court} onChange={(e) => onChange({ court: e.target.value })} aria-label="Court" data-testid="select-filter-court">
            {allowAllCourt && <option value="">All courts</option>}
            {(facets?.courts ?? []).map((c) => (
              <option key={c.key} value={c.key}>{c.short} ({c.count})</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={label}>Topic</span>
          <select className={`${select} mt-1`} value={value.topic} onChange={(e) => onChange({ topic: e.target.value })} aria-label="Topic" data-testid="select-filter-topic">
            {allowAllTopic && <option value="">All topics</option>}
            {(facets?.topics ?? []).map((t) => (
              <option key={t.name} value={t.name}>{t.name} ({t.count})</option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={label}>Outcome</span>
          <select className={`${select} mt-1`} value={value.outcome} onChange={(e) => onChange({ outcome: e.target.value })} aria-label="Outcome" data-testid="select-filter-outcome">
            <option value="">Any outcome</option>
            {(facets?.outcomes ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>

        <label className="block">
          <span className={label}>Act or section</span>
          <Input list={LAWS} value={law} onChange={(e) => setLaw(e.target.value)} placeholder="e.g. S. 138 NI Act" className="mt-1" aria-label="Act or section" data-testid="input-filter-law" />
          <datalist id={LAWS}>{(facets?.laws ?? []).map((l) => <option key={l} value={l} />)}</datalist>
        </label>

        <label className="block">
          <span className={label}>Judgment from</span>
          <Input type="date" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ from: e.target.value })} className="mt-1" aria-label="Judgment from" data-testid="input-filter-from" />
        </label>

        <label className="block">
          <span className={label}>Judgment to</span>
          <Input type="date" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ to: e.target.value })} className="mt-1" aria-label="Judgment to" data-testid="input-filter-to" />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className={label}>Order</span>
            <select className={`${select} mt-1`} value={value.sort} onChange={(e) => onChange({ sort: e.target.value === "oldest" ? "oldest" : "newest" })} aria-label="Order" data-testid="select-filter-sort">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
          <label className="block">
            <span className={label}>Audio</span>
            <Button
              type="button"
              variant={value.audio ? "default" : "outline"}
              size="sm"
              aria-pressed={value.audio}
              onClick={() => onChange({ audio: !value.audio })}
              className="mt-1 h-9 w-full"
              data-testid="button-filter-audio"
            >
              With audio
            </Button>
          </label>
        </div>
      </div>
    </section>
  );
}

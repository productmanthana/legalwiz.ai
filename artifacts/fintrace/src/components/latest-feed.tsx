import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, Gavel, Newspaper, MapPin } from "lucide-react";
import { KanoonAttribution } from "@/components/kanoon-attribution";
import { cn } from "@/lib/utils";

type Judgment = { court: string; title: string; date: string | null; url: string; summary: string | null; query: string };
type Brief = { id: number; title: string; summary: string | null; url: string | null; court: string | null; state: string | null; publishedOn: string | null };
type Feed = { state: string | null; judgments: Judgment[]; news: Brief[]; queries: string[]; fetchedAt: string; notice: string | null };

const LS_STATE = "vg-feed-state";
const GEO_KEY = "vg-feed-geo";

/** The visitor's state, remembered once they pick one, otherwise guessed from their network. */
async function detectState(): Promise<string> {
  const saved = localStorage.getItem(LS_STATE);
  if (saved !== null) return saved === "ALL" ? "" : saved;
  const cached = sessionStorage.getItem(GEO_KEY);
  if (cached !== null) return cached;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 3500);
    const res = await fetch("https://ipapi.co/json/", { signal: ctl.signal });
    clearTimeout(timer);
    const data = (await res.json()) as { region?: string };
    const region = String(data.region ?? "").trim();
    sessionStorage.setItem(GEO_KEY, region);
    return region;
  } catch {
    sessionStorage.setItem(GEO_KEY, "");
    return "";
  }
}

const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * The home-page feed: the visitor's High Court and the Supreme Court latest judgment from
 * Indian Kanoon, plus the briefs a super admin has published for their state.
 */
export function LatestFeed() {
  const [states, setStates] = useState<string[]>([]);
  const [state, setState] = useState("");
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/briefs/states")
      .then((r) => (r.ok ? (r.json() as Promise<{ states: string[] }>) : Promise.reject(new Error(String(r.status)))))
      .then(async (d) => {
        if (!live) return;
        setStates(d.states);
        const detected = await detectState();
        const match = d.states.find((s) => s.toLowerCase() === detected.toLowerCase());
        if (live) setState(match ?? "");
      })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, []);

  useEffect(() => {
    let live = true;
    setFailed(false);
    fetch(`/api/briefs${state ? `?state=${encodeURIComponent(state)}` : ""}`)
      .then((r) => (r.ok ? (r.json() as Promise<Feed>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) { setFeed(d); setIndex(0); } })
      .catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [state]);

  const slides = useMemo(() => [
    ...(feed?.judgments ?? []).map((j) => ({ kind: "judgment" as const, ...j })),
    ...(feed?.news ?? []).map((n) => ({ kind: "news" as const, id: n.id, title: n.title, summary: n.summary, url: n.url, court: n.court, date: n.publishedOn, query: null as string | null })),
  ], [feed]);

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => setIndex((v) => (v + 1) % slides.length), 6000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const slide = slides[Math.min(index, Math.max(slides.length - 1, 0))];

  const pickState = (v: string) => {
    setState(v);
    localStorage.setItem(LS_STATE, v || "ALL");
  };

  return (
    <div className="relative rise" style={{ animationDelay: "120ms" }}>
      <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-[hsl(var(--teal)/0.16)] via-transparent to-[hsl(var(--brass)/0.14)] blur-2xl" aria-hidden />
      <div className="relative rounded-2xl border bg-card/90 backdrop-blur shadow-xl overflow-hidden" data-testid="panel-latest-feed">
        <div className="h-1 w-full bg-gradient-to-r from-[hsl(var(--teal))] via-[hsl(var(--brass))] to-[hsl(var(--primary))]" />

        <div className="flex items-center justify-between gap-3 px-5 pt-4">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--teal))]">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--teal))] opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[hsl(var(--teal))]" />
            </span>
            Latest judgments & news
          </span>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <MapPin className="h-3.5 w-3.5" />
            <select
              className="max-w-[150px] rounded-md border bg-card px-2 py-1 text-[11px] text-foreground"
              value={state}
              onChange={(e) => pickState(e.target.value)}
              aria-label="Your state"
              data-testid="select-feed-state"
            >
              <option value="">All India</option>
              {states.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>

        {/* The official "powered by IKanoon" mark sits above the results, as their terms require. */}
        <div className="flex justify-end px-5 pt-2">
          <KanoonAttribution />
        </div>

        <div className="px-5 pb-4 pt-2 min-h-[190px]">
          {failed ? (
            <p className="text-sm text-muted-foreground py-8">The latest judgments could not be loaded. Please refresh in a moment.</p>
          ) : !slide ? (
            <div className="py-8 space-y-2">
              <div className="h-3 w-2/3 rounded bg-muted animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-muted animate-pulse" />
            </div>
          ) : (
            <div key={`${slide.kind}-${index}`} className="rise">
              <div className="flex flex-wrap items-center gap-2 text-[10.5px] uppercase tracking-[0.12em]">
                <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold", slide.kind === "judgment" ? "border-[hsl(var(--teal)/0.35)] bg-[hsl(var(--teal)/0.08)] text-[hsl(var(--teal))]" : "border-[hsl(var(--brass)/0.4)] bg-[hsl(var(--brass)/0.1)] text-[hsl(var(--brass))]")}>
                  {slide.kind === "judgment" ? <Gavel className="h-3 w-3" /> : <Newspaper className="h-3 w-3" />}
                  {slide.kind === "judgment" ? "Judgment" : "News"}
                </span>
                {slide.court && <span className="text-muted-foreground normal-case tracking-normal text-[11px]">{slide.court}</span>}
                {slide.date && <span className="inline-flex items-center gap-1 text-muted-foreground normal-case tracking-normal text-[11px]"><CalendarDays className="h-3 w-3" />{fmt(slide.date)}</span>}
              </div>

              <div className="mt-2.5 text-[15px] font-semibold leading-snug line-clamp-2">{slide.title}</div>
              {slide.summary && <p className="mt-1.5 text-[12.5px] text-muted-foreground leading-relaxed line-clamp-2">{slide.summary}</p>}

              {slide.url && (
                <a href={slide.url} target="_blank" rel="noreferrer" className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-[hsl(var(--teal))] hover:underline" data-testid="link-feed-item">
                  {slide.kind === "judgment" ? "Open judgment on Indian Kanoon" : "Read the report"} <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              )}
              {slide.kind === "judgment" && slide.query && (
                <div className="mt-2 text-[10.5px] text-muted-foreground font-mono truncate" title={slide.query}>Searched: {slide.query}</div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t bg-muted/50 px-5 py-2">
          <div className="flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={`${s.kind}-${i}`}
                type="button"
                aria-label={`Show item ${i + 1}`}
                onClick={() => setIndex(i)}
                className={cn("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-[hsl(var(--teal))]" : "w-1.5 bg-border hover:bg-muted-foreground/40")}
              />
            ))}
          </div>
          <span className="text-[10px] text-muted-foreground truncate">
            {feed?.notice ? feed.notice : "Judgments live from Indian Kanoon · updated continuously"}
          </span>
        </div>
      </div>
    </div>
  );
}

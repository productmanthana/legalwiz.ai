import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Gavel, MapPin, Newspaper, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

type Judgment = {
  court: string;
  title: string;
  date: string | null;
  url: string;
  summary: string | null;
  outcome?: string | null;
  issue?: string | null;
  holding?: string | null;
  law?: string | null;
  query: string;
};
type Brief = { id: number; title: string; summary: string | null; url: string | null; court: string | null; state: string | null; publishedOn: string | null };
type Feed = { state: string | null; judgments: Judgment[]; news: Brief[]; queries: string[]; fetchedAt: string; notice: string | null };

const LS_STATE = "vg-feed-state";
const API = `${import.meta.env.BASE_URL}api`;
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

/** Removes Indian Kanoon's trailing "on 8 December, 2026" when the date badge is already shown. */
const cleanTitle = (title: string, hasDate: boolean) =>
  hasDate ? title.replace(/\s+on\s+\d{1,2}\s+[A-Za-z]+,?\s+\d{4}\s*$/i, "").trim() : title;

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
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`${API}/briefs/states`)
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

  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // A new state starts clean: the old state's judgments are not left on screen while the new ones load.
    const ctl = new AbortController();
    setFailed(false);
    setLoading(true);
    setFeed((f) => (f && (f.state ?? "") === state ? f : null));
    const load = async () => {
      // One automatic retry covers a brief network or server hiccup.
      for (let i = 0; i < 2; i++) {
        try {
          const r = await fetch(`${API}/briefs${state ? `?state=${encodeURIComponent(state)}` : ""}`, { signal: ctl.signal });
          if (!r.ok) throw new Error(String(r.status));
          return (await r.json()) as Feed;
        } catch (e) {
          if (ctl.signal.aborted) throw e;
          if (i === 0) await new Promise((res) => setTimeout(res, 1500));
          else throw e;
        }
      }
      throw new Error("unreachable");
    };
    load()
      .then((d) => { setFeed(d); setIndex(0); setLoading(false); })
      .catch(() => { if (!ctl.signal.aborted) { setFailed(true); setLoading(false); } });
    return () => ctl.abort();
  }, [state, attempt]);

  const slides = useMemo(() => [
    ...(feed?.judgments ?? []).map((j) => ({ kind: "judgment" as const, ...j })),
    ...(feed?.news ?? []).map((n) => ({
      kind: "news" as const,
      id: n.id,
      title: n.title,
      summary: n.summary,
      outcome: null as string | null,
      issue: null as string | null,
      holding: null as string | null,
      law: null as string | null,
      url: n.url,
      court: n.court,
      date: n.publishedOn,
      query: null as string | null,
    })),
  ], [feed]);

  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const timer = setInterval(() => setIndex((v) => (v + 1) % slides.length), 8500);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  const slide = slides[Math.min(index, Math.max(slides.length - 1, 0))];

  const pickState = (v: string) => {
    setState(v);
    localStorage.setItem(LS_STATE, v || "ALL");
  };

  return (
    <div
      className="relative rise"
      style={{ animationDelay: "120ms" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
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

        <div className="px-5 pb-4 pt-3 min-h-[210px]">
          {failed ? (
            <div className="py-8 space-y-3">
              <p className="text-sm text-muted-foreground">The latest judgments{state ? ` for ${state}` : ""} could not be loaded just now.</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="rounded-md border bg-card px-3 py-1.5 text-[12px] font-medium hover:bg-muted" data-testid="button-feed-retry">Try again</button>
            </div>
          ) : !slide || (loading && !feed) ? (
            <div className="py-8 space-y-2.5">
              <div className="h-3.5 w-1/2 rounded bg-muted animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-muted animate-pulse" />
              <div className="h-14 w-full rounded-lg bg-muted/70 animate-pulse" />
              {loading && <p className="pt-1 text-[11px] text-muted-foreground">Loading the latest judgments{state ? ` for ${state}` : ""}…</p>}
            </div>
          ) : (
            <div key={`${slide.kind}-${index}`} className="rise">
              <div className="flex flex-wrap items-center gap-2 text-[10.5px] uppercase tracking-[0.12em]">
                <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold", slide.kind === "judgment" ? "border-[hsl(var(--teal)/0.35)] bg-[hsl(var(--teal)/0.08)] text-[hsl(var(--teal))]" : "border-[hsl(var(--brass)/0.4)] bg-[hsl(var(--brass)/0.1)] text-[hsl(var(--brass))]")}>
                  {slide.kind === "judgment" ? <Gavel className="h-3 w-3" /> : <Newspaper className="h-3 w-3" />}
                  {slide.kind === "judgment" ? "Judgment" : "News"}
                </span>
                {slide.outcome && (
                  <span className="inline-flex items-center rounded-full border border-[hsl(var(--brass)/0.4)] bg-[hsl(var(--brass)/0.1)] px-2 py-0.5 text-[10.5px] font-semibold normal-case tracking-normal text-[hsl(var(--brass))]" data-testid="badge-feed-outcome">
                    {slide.outcome}
                  </span>
                )}
                {slide.court && <span className="text-muted-foreground normal-case tracking-normal text-[11px]">{slide.court}</span>}
                {slide.date && <span className="inline-flex items-center gap-1 text-muted-foreground normal-case tracking-normal text-[11px]"><CalendarDays className="h-3 w-3" />{fmt(slide.date)}</span>}
              </div>

              <div className="mt-2 text-[15px] font-semibold leading-snug line-clamp-2">
                {cleanTitle(slide.title, !!slide.date)}
              </div>

              {slide.issue || slide.holding ? (
                <div className="mt-2.5 rounded-lg border bg-muted/40 px-3 py-2 space-y-1.5 text-[12px] leading-snug" data-testid="feed-judgment-summary">
                  {slide.issue && (
                    <p className="text-foreground/90 line-clamp-2">
                      <span className="font-semibold text-foreground">Issue: </span>
                      {slide.issue}
                    </p>
                  )}
                  {slide.holding && (
                    <p className="text-muted-foreground line-clamp-2">
                      <span className="font-semibold text-foreground">Held: </span>
                      {slide.holding}
                    </p>
                  )}
                </div>
              ) : slide.summary ? (
                <p className="mt-2 text-[12.5px] text-muted-foreground leading-relaxed line-clamp-3">{slide.summary}</p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {slide.url ? (
                  <a href={slide.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] font-medium text-[hsl(var(--teal))] hover:underline" data-testid="link-feed-item">
                    {slide.kind === "judgment" ? "Open judgment on Indian Kanoon" : "Read the report"} <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                ) : <span />}
                {slide.law && (
                  <span className="inline-flex items-center gap-1 rounded-md border bg-muted/60 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground" data-testid="badge-feed-law">
                    <Scale className="h-3 w-3 shrink-0" />
                    {slide.law}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t bg-muted/50 px-5 py-2">
          <div className="flex items-center gap-1.5">
            {slides.length > 1 && (
              <button
                type="button"
                aria-label="Previous item"
                onClick={() => setIndex((v) => (v - 1 + slides.length) % slides.length)}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            )}
            {slides.map((s, i) => (
              <button
                key={`${s.kind}-${i}`}
                type="button"
                aria-label={`Show item ${i + 1}`}
                onClick={() => setIndex(i)}
                className={cn("h-1.5 rounded-full transition-all", i === index ? "w-5 bg-[hsl(var(--teal))]" : "w-1.5 bg-border hover:bg-muted-foreground/40")}
              />
            ))}
            {slides.length > 1 && (
              <button
                type="button"
                aria-label="Next item"
                onClick={() => setIndex((v) => (v + 1) % slides.length)}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <span className="text-[10px] text-muted-foreground truncate">
            {feed?.notice ? feed.notice : "Live from Indian Kanoon · AI summaries for information only — read the full judgment"}
          </span>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, ExternalLink, Headphones, Pin, Share2, Sparkles, EyeOff, Eye, RefreshCw } from "lucide-react";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Skeleton } from "@workspace/vakilgenius-news/components/ui/skeleton";
import { NewsLayout, useNewsMe, useNewsTitle } from "@/components/news/news-layout";
import { StoryContent, type NewsBrief } from "@/components/news/story-views";
import { LeadStoryDetail } from "@/components/news/lead-story-detail";
import { courtPhoto } from "@/components/news/court-photos";
import { CompactStoryAudio } from "@/components/news/story-audio";
import { Empty, newsDate, newsFetch, newsPhoto, photoAlt, SectionTitle, StoryCard, TextStory, ThumbStory, type NewsCard, type NewsStory } from "@/components/news/news-cards";
import { activeFilterCount, NewsFilters, type NewsFacets, type NewsFilterValue } from "@/components/news/news-filters";

type HomeData = {
  lead: NewsCard | null;
  latest: NewsCard[];
  supremeCourt: NewsCard[];
  highCourts: { key: string; name: string; short: string; count: number }[];
  byCourt: Record<string, NewsCard[]>;
  byTopic: Record<string, NewsCard[]>;
  total: number;
};
type ListData = { stories: NewsCard[]; total: number; page: number; pageSize: number; courtName: string | null; facets?: NewsFacets };


function Loading() {
  return (
    <div className="grid grid-cols-1 gap-8 py-8 md:grid-cols-[16rem_minmax(0,1fr)]">
      <Skeleton className="h-96 w-full" />
      <div className="space-y-4"><Skeleton className="h-[28rem] w-full" /><Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
    </div>
  );
}

function ErrorBox({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="my-10 border bg-muted/40 px-6 py-10 text-center">
      <p className="font-serif text-2xl">The news could not be loaded</p>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <Button className="mt-5" variant="outline" onClick={retry}>Try again</Button>
    </div>
  );
}

/** Super admins only: ask the news desk to write new stories now. */
function DeskButton() {
  const me = useNewsMe();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!me?.isSuperAdmin) return null;
  const run = async () => {
    setBusy(true);
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}api/admin/news/run`, { method: "POST", credentials: "same-origin" });
      const j = await r.json().catch(() => ({}));
      setMsg(j.message ?? j.error ?? "Done.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 border border-dashed px-4 py-3 text-sm">
      <span className="text-muted-foreground">Super admin:</span>
      <Button size="sm" variant="outline" onClick={run} disabled={busy} data-testid="button-news-run"><RefreshCw /> Write new stories now</Button>
      {msg && <span className="text-muted-foreground">{msg}</span>}
    </div>
  );
}

export function NewsHomePage() {
  useNewsTitle("Janata Kanoon News — Supreme Court and High Court judgments, clearly reported", "Free reports on the latest judgments of the Supreme Court and all High Courts of India, written from the judgments themselves.");
  const q = useQuery({ queryKey: ["news-home"], queryFn: () => newsFetch<HomeData>("/news/home") });
  const [court, setCourt] = useState<string>("all");

  if (q.isLoading) return <NewsLayout><Loading /></NewsLayout>;
  if (q.isError || !q.data) return <NewsLayout><ErrorBox message={(q.error as Error)?.message ?? ""} retry={() => q.refetch()} /></NewsLayout>;
  const d = q.data;
  // "All High Courts" first, then every High Court; the main column shows only the chosen one.
  const all = { key: "all", name: "All High Courts", short: "All High Courts", count: d.highCourts.reduce((n, c) => n + c.count, 0) };
  const courts = [all, ...d.highCourts];
  const selected = courts.find((c) => c.key === court) ?? all;
  const hc = d.byCourt[selected.key] ?? [];
  const isAll = selected.key === "all";
  // A chosen High Court leads with its own newest report, pictured with that court's building.
  const lead = isAll ? d.lead : hc[0] ?? null;
  const leadPhoto = lead ? courtPhoto(lead.courtType === "sc" ? "supreme-court" : lead.courtKey) : null;
  // All courts: one story per High Court, no photo repeated. One court: its other reports.
  const across: NewsCard[] = isAll ? [] : hc.slice(1, 7);
  if (isAll) for (const s of d.latest) {
    if (across.length >= 6) break;
    if (s.courtType !== "hc" || s.id === lead?.id) continue;
    if (across.some((a) => a.courtKey === s.courtKey || a.imageKey === s.imageKey)) continue;
    across.push(s);
  }
  const choose = (key: string) => {
    setCourt(key);
    document.getElementById("court-lead")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <NewsLayout>
      <div className="flex items-center justify-between gap-4 py-6">
        <div className="flex items-center gap-3"><span className="h-px w-8 bg-primary" /><p className="text-xs font-semibold uppercase tracking-widest text-primary">The legal brief</p></div>
        <p className="hidden text-xs text-muted-foreground sm:block">The judgments shaping India.</p>
      </div>
      <DeskButton />

      <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside aria-labelledby="your-court-title" className="min-w-0 md:sticky md:top-6">
          <div className="border bg-accent p-4">
            <h2 id="your-court-title" className="font-serif text-3xl leading-tight">Your High Court</h2>
            <p className="mb-4 mt-3 text-sm leading-relaxed text-muted-foreground">The decisions shaping your practice, closer to home.</p>
            <div className="grid max-h-[60vh] grid-cols-1 gap-1 overflow-y-auto pr-1" aria-label="High Court reports by state">
              {courts.map((c) => (
                <Button key={c.key} size="sm" variant={selected.key === c.key ? "default" : "ghost"} aria-pressed={selected.key === c.key}
                  aria-label={`${c.short}, ${c.count} ${c.count === 1 ? "story" : "stories"}`} className="w-full justify-between gap-2"
                  onClick={() => choose(c.key)} data-testid={`button-court-${c.key}`}>
                  <span className="whitespace-nowrap">{c.short}</span>
                  <span className="flex shrink-0 items-center gap-2"><span className="tabular-nums">{c.count}</span><ChevronRight className="size-4" /></span>
                </Button>
              ))}
            </div>
            <p className="mt-4 border-t pt-4 text-xs leading-relaxed text-muted-foreground">Reports from all {d.highCourts.length} High Courts.<br />Open to everyone. No subscription required.</p>
          </div>
        </aside>

        <div className="min-w-0">
          <div id="court-lead" className="grid scroll-mt-6 grid-cols-1 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
          {lead ? (
            <article className="relative isolate flex min-h-[26rem] items-end overflow-hidden bg-sidebar text-sidebar-foreground md:min-h-[36rem]">
              <img className="absolute inset-0 -z-20 h-full w-full object-cover" src={leadPhoto!.src} alt={`The ${lead.court} building`} fetchPriority="high" />
              {leadPhoto!.credit && <a href={leadPhoto!.credit} target="_blank" rel="noreferrer" className="absolute right-3 top-3 rounded bg-black/40 px-2 py-0.5 text-[10px] text-white/80 hover:text-white">Photo: Wikimedia Commons</a>}
              <div className="absolute inset-0 -z-10 bg-gradient-to-t from-sidebar via-sidebar/70 to-transparent" />
              <div className="w-full p-5 pt-24 md:p-10 md:pt-32">
                <div className="mb-5 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-widest"><Badge>Lead story</Badge><span>{lead.court}</span></div>
                <h1 className="max-w-3xl font-serif text-3xl font-medium leading-tight tracking-tight text-white md:text-5xl">
                  <Link href={`/news/${lead.slug}`} data-testid="link-lead-story">{lead.headline}</Link>
                </h1>
                <p className="mt-4 max-w-2xl text-sm leading-relaxed text-sidebar-foreground/85 md:text-base">{lead.standfirst}</p>
                <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 text-xs">
                  <span>{newsDate(lead)}</span><span className="h-3 border-l border-sidebar-foreground/40" /><span>{lead.readMinutes} min read</span>
                  {lead.law && <span className="font-mono">{lead.law}</span>}
                  {lead.outcome && <Badge variant="secondary">{lead.outcome}</Badge>}
                  <Link href={`/news/${lead.slug}`} className="flex items-center gap-2 font-medium sm:ml-auto">Read the story <ArrowRight className="size-4" /></Link>
                </div>
                {lead.hasAudio && <CompactStoryAudio slug={lead.slug} className="mt-5 max-w-xl text-white" />}
              </div>
            </article>
          ) : (
            isAll
              ? <Empty title="The first reports are on their way" text="Our news desk writes reports from the latest Supreme Court and High Court judgments every few hours. Please check back soon." />
              : <Empty title={`No ${selected.short} reports yet`} text="New judgments from this High Court will be reported here as soon as they are published." />
          )}
          {across.length > 0 && (
            <aside aria-labelledby="across-courts-title" className="min-w-0 border-t pt-5 xl:relative xl:self-stretch xl:border-l xl:border-t-0 xl:pt-0">
              {/* On wide screens the list is as tall as the lead story and scrolls on its own, so no gap opens beside it. */}
              <div className="xl:absolute xl:inset-0 xl:flex xl:flex-col xl:pl-6">
                <h2 id="across-courts-title" className="mb-5 font-serif text-2xl leading-tight">{isAll ? "Across the courts" : `More from ${selected.short}`}</h2>
                <div className="grid grid-cols-1 gap-5 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:pr-3" data-testid="list-across-courts">{across.map((s) => <ThumbStory key={s.id} s={s} />)}</div>
              </div>
            </aside>
          )}
          </div>
          {(() => {
            // Read every featured case in full right here: the chosen court's reports, or the lead + "Across the courts" stories.
            const featured = isAll ? [...(lead ? [lead] : []), ...across] : hc;
            return featured.map((c, i) => <LeadStoryDetail key={c.id} slug={c.slug} index={i} total={featured.length} />);
          })()}

          {isAll && <section id="high-courts" className="mt-12 scroll-mt-6" aria-labelledby="selected-court-title">
            <SectionTitle id="selected-court-title" kicker={selected.key === "all" ? "Latest from every High Court" : "High Court"} title={selected.name}
              href={`/news/court/${selected.key === "all" ? "high-courts" : selected.key}`} />
            <div aria-live="polite">
              {hc[0] ? (
                <>
                  <StoryCard s={hc[0]} large />
                  {hc.length > 1 && <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">{hc.slice(1).map((s) => <StoryCard key={s.id} s={s} />)}</div>}
                </>
              ) : <Empty title={`No ${selected.short} reports yet`} text="New judgments from this High Court will be reported here as soon as they are published." />}
            </div>
          </section>}

          <aside className="my-12 flex flex-col items-start justify-between gap-5 border-y bg-accent px-5 py-6 md:px-6">
            <div className="flex items-start gap-4"><Sparkles className="mt-1 size-5 shrink-0 text-primary" />
              <div><p className="font-serif text-2xl text-primary">Read the news. Understand the law.</p><p className="mt-1 text-sm text-muted-foreground">Go from a judgment to a researched answer with Janata Kanoon.</p></div>
            </div>
            <Button variant="outline" asChild><Link href="/sign-up">Ask Janata Kanoon about a judgment <ArrowUpRight /></Link></Button>
          </aside>

          <section className="mt-14 grid grid-cols-1 overflow-hidden bg-sidebar text-sidebar-foreground lg:grid-cols-2">
            <img src={newsPhoto("law-books")} alt={photoAlt("law-books")} className="h-56 w-full object-cover lg:h-full" loading="lazy" />
            <div className="p-6 md:p-8">
              <p className="flex items-center gap-2 text-xs uppercase tracking-widest"><Headphones className="size-4" /> The Janata Kanoon podcast</p>
              <h2 className="mt-5 font-serif text-3xl leading-tight text-white md:text-4xl">The law, in conversation.</h2>
              <p className="mt-4 text-sm leading-relaxed text-sidebar-foreground/80">Short episodes that explain important judgments and everyday legal questions in plain words.</p>
              <Button asChild variant="secondary" className="mt-6"><Link href="/podcasts">Listen to the podcast <ArrowRight /></Link></Button>
            </div>
          </section>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-y py-7">
            <div><h2 className="font-serif text-2xl">Put legal insight into practice.</h2><p className="mt-2 text-sm text-muted-foreground">Research the authorities. Build your argument. Draft with confidence.</p></div>
            <Button asChild><Link href="/sign-up">Try Janata Kanoon free <ArrowUpRight /></Link></Button>
          </div>
        </div>
      </div>
    </NewsLayout>
  );
}

/** Court, topic and search listings — each carrying the full filter bar. */
export function NewsListPage({ mode }: { mode: "court" | "topic" | "search" }) {
  const params = useParams<{ court?: string; topic?: string }>();
  const [loc, nav] = useLocation();
  const search = new URLSearchParams(useSearch());
  const section = mode === "court" ? params.court ?? "" : mode === "topic" ? params.topic ?? "" : "";
  const value: NewsFilterValue = {
    q: search.get("q") ?? "",
    court: mode === "court" ? section : search.get("court") ?? "",
    topic: mode === "topic" ? section : search.get("topic") ?? "",
    outcome: search.get("outcome") ?? "",
    law: search.get("law") ?? "",
    from: search.get("from") ?? "",
    to: search.get("to") ?? "",
    audio: search.get("audio") === "1",
    sort: search.get("sort") === "oldest" ? "oldest" : "newest",
  };
  const [page, setPage] = useState(0);
  // Any filter change starts the list again from its first page.
  const signature = JSON.stringify(value);
  useEffect(() => setPage(0), [signature]);

  const qs = new URLSearchParams({ page: String(page) });
  if (value.court) qs.set("court", value.court);
  if (value.topic) qs.set("topic", value.topic);
  if (value.q) qs.set("q", value.q);
  if (value.outcome) qs.set("outcome", value.outcome);
  if (value.law) qs.set("law", value.law);
  if (value.from) qs.set("from", value.from);
  if (value.to) qs.set("to", value.to);
  if (value.audio) qs.set("audio", "1");
  if (value.sort === "oldest") qs.set("sort", "oldest");
  const r = useQuery({ queryKey: ["news-list", mode, section, qs.toString()], queryFn: () => newsFetch<ListData>(`/news/list?${qs.toString()}`) });
  // Keep the last choices on screen while a filtered list loads, so the dropdowns never empty.
  const [facets, setFacets] = useState<NewsFacets | undefined>(undefined);
  useEffect(() => { if (r.data?.facets) setFacets(r.data.facets); }, [r.data]);
  const title = mode === "search" ? `Search: ${value.q}` : mode === "topic" ? (section === "Constitutional" ? "Constitutional law" : `${section} law`) : r.data?.courtName ?? "Reports";
  useNewsTitle(`${title} · Janata Kanoon News`);

  const path = loc.split("?")[0];
  // The filters live in the URL, so a filtered list can be shared, reloaded and walked back.
  const urlFor = (f: NewsFilterValue, base = path) => {
    const p = new URLSearchParams();
    if (f.q) p.set("q", f.q);
    if (mode !== "court" && f.court) p.set("court", f.court);
    if (mode !== "topic" && f.topic) p.set("topic", f.topic);
    if (f.outcome) p.set("outcome", f.outcome);
    if (f.law) p.set("law", f.law);
    if (f.from) p.set("from", f.from);
    if (f.to) p.set("to", f.to);
    if (f.audio) p.set("audio", "1");
    if (f.sort === "oldest") p.set("sort", "oldest");
    return p.toString() ? `${base}?${p}` : base;
  };
  const apply = (patch: Partial<NewsFilterValue>) => {
    // A court or a topic is a section with a page of its own.
    if (mode === "court" && patch.court !== undefined && patch.court !== section) {
      nav(urlFor({ ...value, court: "" }, `/news/court/${patch.court || "high-courts"}`));
      return;
    }
    if (mode === "topic" && patch.topic !== undefined && patch.topic !== section) {
      nav(urlFor({ ...value, topic: "" }, `/news/topic/${patch.topic}`));
      return;
    }
    nav(urlFor({ ...value, ...patch }), { replace: true });
  };

  return (
    <NewsLayout>
      <div className="py-8">
        <SectionTitle kicker={mode === "search" ? `${r.data?.total ?? 0} matching reports` : mode === "topic" ? "Topic" : "Court"} title={title} />
        <NewsFilters
          value={value}
          facets={facets}
          total={r.data?.total}
          allowAllCourt={mode !== "court"}
          allowAllTopic={mode !== "topic"}
          onChange={apply}
          onClear={() => nav(path, { replace: true })}
        />
        {r.isLoading ? <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-80 w-full" />)}</div>
          : r.isError || !r.data ? <ErrorBox message={(r.error as Error)?.message ?? ""} retry={() => r.refetch()} />
          : r.data.stories.length === 0 ? (
            activeFilterCount(value) > 0
              ? <Empty title="No report matches these filters" text="Try clearing one or two filters, widening the dates, or searching a different word." />
              : <Empty title="No reports yet" text={mode === "search" ? "Try a court name, a section such as S. 138 NI Act, or a broader topic." : "New judgments will be reported here as soon as they are published."} />
          )
          : <>
            <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{r.data.stories.map((s) => <StoryCard key={s.id} s={s} />)}</div>
            {r.data.total > r.data.pageSize && (
              <div className="mt-12 flex items-center justify-between border-t pt-5 text-sm">
                <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ArrowLeft /> Newer</Button>
                <span className="text-muted-foreground">Page {page + 1} of {Math.ceil(r.data.total / r.data.pageSize)}</span>
                <Button variant="outline" disabled={(page + 1) * r.data.pageSize >= r.data.total} onClick={() => setPage((p) => p + 1)}>Older <ArrowRight /></Button>
              </div>
            )}
          </>}
      </div>
    </NewsLayout>
  );
}

export function NewsStoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const me = useNewsMe();
  const qc = useQueryClient();
  const r = useQuery({ queryKey: ["news-story", slug], queryFn: () => newsFetch<{ story: NewsStory & { brief: NewsBrief | null }; related: NewsCard[] }>(`/news/stories/${encodeURIComponent(slug)}`) });
  const s = r.data?.story;
  useNewsTitle(s ? `${s.headline} · Janata Kanoon News` : "Janata Kanoon News", s?.standfirst);
  const [copied, setCopied] = useState(false);

  if (r.isLoading) return <NewsLayout><div className="mx-auto max-w-3xl space-y-4 py-10"><Skeleton className="h-6 w-40" /><Skeleton className="h-24 w-full" /><Skeleton className="aspect-video w-full" /></div></NewsLayout>;
  if (r.isError || !s) return <NewsLayout><div className="py-10"><Empty title="This story is not available" text="It may have been removed. Browse the latest reports instead." /><div className="mt-6 text-center"><Button asChild variant="outline"><Link href="/">Back to Janata Kanoon News</Link></Button></div></div></NewsLayout>;

  const shareUrl = `${location.origin}${import.meta.env.BASE_URL}api/share/news/${s.slug}`;
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: s.headline, text: s.standfirst, url: shareUrl }); } catch { /* closed */ }
      return;
    }
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const admin = async (body: { hidden?: boolean; pinned?: boolean }) => {
    await fetch(`${import.meta.env.BASE_URL}api/admin/news/${s.id}`, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    qc.invalidateQueries({ queryKey: ["news-home"] });
    if (body.hidden) location.assign(import.meta.env.BASE_URL);
    else r.refetch();
  };

  return (
    <NewsLayout>
      <article className="mx-auto max-w-3xl py-8 md:py-12">
        <Button variant="ghost" size="sm" className="-ml-3 mb-4" onClick={() => (history.length > 1 ? history.back() : location.assign(import.meta.env.BASE_URL))} data-testid="button-story-back"><ArrowLeft /> Back</Button>
        <br />
        <Link href={`/news/court/${s.courtKey}`} className="text-xs font-semibold uppercase tracking-wider text-primary hover:underline">{s.court}</Link>
        <h1 className="mt-4 font-serif text-3xl font-medium leading-tight tracking-tight md:text-5xl" data-testid="text-story-headline">{s.headline}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{s.standfirst}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>{newsDate(s)}</span><span>·</span><span>{s.readMinutes} min read</span>
          {s.outcome && <Badge variant="secondary">{s.outcome}</Badge>}
          {s.law && <span className="font-mono">{s.law}</span>}
          <Button size="sm" variant="ghost" className="ml-auto" onClick={share} data-testid="button-share-story"><Share2 /> {copied ? "Link copied" : "Share"}</Button>
        </div>
        {me?.isSuperAdmin && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border border-dashed px-3 py-2 text-sm">
            <span className="text-muted-foreground">Super admin:</span>
            <Button size="sm" variant="outline" onClick={() => admin({ pinned: !s.pinned })}><Pin /> {s.pinned ? "Unpin" : "Pin as lead"}</Button>
            <Button size="sm" variant="outline" onClick={() => admin({ hidden: true })}><EyeOff /> Hide story</Button>
            {s.hidden && <span className="flex items-center gap-1 text-muted-foreground"><Eye className="size-4" /> Hidden</span>}
          </div>
        )}
        <StoryContent s={s} />

        <div className="mt-10 border bg-accent p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">The judgment</p>
          <p className="mt-2 font-serif text-xl leading-snug">{s.judgmentTitle}</p>
          <p className="mt-1 text-sm text-muted-foreground">{s.court}{s.judgmentDate ? ` · ${newsDate(s)}` : ""}{s.bench ? ` · ${s.bench}` : ""}</p>
          <Button asChild variant="outline" size="sm" className="mt-4"><a href={s.judgmentUrl} target="_blank" rel="noreferrer">Read the full judgment <ExternalLink /></a></Button>
        </div>

        <Separator className="my-10" />
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-serif text-2xl text-primary">Have a case like this?</p><p className="mt-1 text-sm text-muted-foreground">Research the law, find related judgments and draft with Janata Kanoon.</p></div>
          <Button asChild><Link href={me ? "/assistant" : "/sign-up"}>Ask Janata Kanoon <ArrowUpRight /></Link></Button>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">This report is written from the judgment for general information only. It is not legal advice. Please read the full judgment before relying on it.</p>
      </article>

      {r.data!.related.length > 0 && (
        <section className="pb-4">
          <SectionTitle kicker="Keep reading" title="Related reports" />
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">{r.data!.related.map((x) => <StoryCard key={x.id} s={x} />)}</div>
        </section>
      )}
    </NewsLayout>
  );
}

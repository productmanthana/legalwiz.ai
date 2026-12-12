import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, Building2, Search, UserRound } from "lucide-react";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Skeleton } from "@workspace/vakilgenius-news/components/ui/skeleton";
import { NewsLayout, useNewsTitle } from "@/components/news/news-layout";
import { Empty, newsFetch, newsPhoto } from "@/components/news/news-cards";
import { counselName } from "@/components/news/counsel";
import { CompactStoryAudio } from "@/components/news/story-audio";

type LawFirmCase = { slug: string; headline: string; court: string; courtKey: string; imageKey: string; judgmentDate: string | null; side: string; outcome: string | null; hasAudio?: boolean };
type LawFirmEntry = { key: string; name: string; kind: "firm" | "advocate"; senior: boolean; government: boolean; members: string[]; cases: LawFirmCase[] };

const SIDE: Record<string, string> = { petitioner: "For the petitioner / appellant", respondent: "For the respondent", other: "Appeared" };
const FILTERS = [
  { id: "all", label: "All" },
  { id: "firm", label: "Law firms" },
  { id: "advocate", label: "Advocates" },
  { id: "senior", label: "Senior Advocates" },
  { id: "government", label: "Government counsel" },
] as const;

const fmtDate = (d: string | null) => d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

function EntryCard({ e }: { e: LawFirmEntry }) {
  const Icon = e.kind === "firm" ? Building2 : UserRound;
  return (
    <article className="flex h-full min-w-0 flex-col border bg-card p-5 shadow-sm" data-testid={`law-firm-${e.key}`}>
      <div className="flex min-h-[5.25rem] items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center bg-accent text-primary"><Icon className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-medium leading-snug">{counselName(e.name)}</h2>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge variant="outline">{e.kind === "firm" ? "Law firm" : "Advocate"}</Badge>
            {e.senior && <Badge variant="secondary">Senior Advocate</Badge>}
            {e.government && <Badge variant="secondary">Government counsel</Badge>}
            <Badge variant="outline">{e.cases.length} {e.cases.length === 1 ? "case" : "cases"}</Badge>
          </div>
        </div>
      </div>
      {e.members.length > 0 && (
        <p className="mt-4 text-sm text-muted-foreground"><span className="font-medium text-foreground">Counsel: </span>{e.members.map(counselName).join(", ")}</p>
      )}
      <ul className="mt-4 divide-y border-t">
        {e.cases.map((c) => (
          <li key={c.slug} className="group flex gap-3 py-3">
            <Link href={`/news/${c.slug}`} className="w-24 shrink-0 self-start overflow-hidden bg-muted" tabIndex={-1} aria-hidden="true">
              <img src={newsPhoto(c.imageKey)} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
            </Link>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">{c.court} · {fmtDate(c.judgmentDate)}</p>
              <Link href={`/news/${c.slug}`} className="mt-1 block font-medium leading-snug hover:text-primary">{c.headline}</Link>
              <p className="mt-1 flex flex-col items-start gap-1 text-xs text-muted-foreground">
                <span>{SIDE[c.side] ?? SIDE.other}</span>
                {c.outcome && <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-secondary-foreground">{c.outcome}</span>}
              </p>
              {c.hasAudio && <CompactStoryAudio slug={c.slug} className="mt-2 text-primary" />}
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function NewsLawFirmsPage() {
  useNewsTitle("Law Firms & Counsel · Janata Kanoon News", "The law firms and advocates appearing in the Supreme Court and High Court judgments reported on Janata Kanoon News.");
  const r = useQuery({ queryKey: ["news-law-firms"], queryFn: () => newsFetch<{ entries: LawFirmEntry[]; stories: number }>("/news/law-firms") });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (r.data?.entries ?? []).filter((e) =>
      (filter === "all" || (filter === "firm" || filter === "advocate" ? e.kind === filter : e[filter])) &&
      (!needle || [e.name, ...e.members, ...e.cases.map((c) => c.court)].some((t) => t.toLowerCase().includes(needle))));
  }, [r.data, q, filter]);

  return (
    <NewsLayout>
      <div className="pb-10 pt-4 md:pt-6">
        <div className="flex items-center gap-3"><span className="h-px w-8 bg-primary" /><p className="text-xs font-semibold uppercase tracking-widest text-primary">Law Firms</p></div>
        <h1 className="mt-3 font-serif text-4xl font-medium leading-tight tracking-tight md:text-5xl">Law firms &amp; counsel in the courts</h1>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
          The law firms and advocates who appeared in the judgments we report, taken from each judgment's own appearance lines.
          Open any case to read the full report.
        </p>

        <div className="mt-6 flex flex-col gap-4 border-y py-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter counsel">
            {FILTERS.map((f) => (
              <Button key={f.id} size="sm" variant={filter === f.id ? "default" : "outline"} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} data-testid={`filter-${f.id}`}>{f.label}</Button>
            ))}
          </div>
          <div className="relative md:w-80">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a firm, advocate or court" className="!pl-9" aria-label="Search law firms and advocates" data-testid="input-law-firm-search" />
          </div>
        </div>

        {r.isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 w-full" />)}</div>
        ) : !shown.length ? (
          <div className="mt-8"><Empty title={r.data?.entries.length ? "No match" : "Counsel lists are being prepared"} text={r.data?.entries.length ? "Try another name or filter." : "Counsel appear here as our news desk reads the appearance lines of each reported judgment."} /></div>
        ) : (
          <>
            <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground"><Briefcase className="size-4" aria-hidden="true" /> {shown.length} {shown.length === 1 ? "entry" : "entries"} from {r.data?.stories ?? 0} reported judgments</p>
            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">{shown.map((e) => <EntryCard key={e.key} e={e} />)}</div>
          </>
        )}
        <p className="mt-10 text-xs text-muted-foreground">Names are shown as printed in the judgments. Listing here is not an endorsement or advertisement of any advocate or firm.</p>
      </div>
    </NewsLayout>
  );
}

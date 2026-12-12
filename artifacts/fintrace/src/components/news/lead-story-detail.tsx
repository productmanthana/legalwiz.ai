import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Skeleton } from "@workspace/vakilgenius-news/components/ui/skeleton";
import { StoryContent, type NewsBrief } from "@/components/news/story-views";
import { CompactStoryAudio } from "@/components/news/story-audio";
import { newsDate, newsFetch, newsPhoto, photoAlt, type NewsStory } from "@/components/news/news-cards";

/** One of the selected court's stories, read in full on the home page (same views as the story page). */
export function LeadStoryDetail({ slug, index, total }: { slug: string; index: number; total: number }) {
  // Same query key as the story page, so opening the story afterwards is instant.
  const r = useQuery({
    queryKey: ["news-story", slug],
    queryFn: () => newsFetch<{ story: NewsStory & { brief: NewsBrief | null } }>(`/news/stories/${encodeURIComponent(slug)}`),
  });
  if (r.isLoading) return <div className="mt-10 space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (!r.data) return null;
  const s = r.data.story;
  return (
    <section className="mt-12 max-w-4xl overflow-hidden border bg-card shadow-sm" aria-label={`Details: ${s.headline}`} data-testid="lead-story-detail">
      <header className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="relative min-h-52 overflow-hidden bg-muted">
          <img src={newsPhoto(s.imageKey)} alt={photoAlt(s.imageKey)} className="absolute inset-0 size-full object-cover" loading="lazy" />
          <span className="absolute left-3 top-3 bg-primary px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-primary-foreground">CASE {index + 1} / {total}</span>
        </div>
        <div className="flex min-w-0 flex-col p-6 md:p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">{s.court}</p>
          <h2 className="mt-3 font-serif text-2xl font-medium leading-tight md:text-3xl">{s.headline}</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">{s.standfirst}</p>
          <div className="mt-auto flex flex-wrap items-center gap-3 pt-5 text-xs text-muted-foreground">
            <span>{newsDate(s)}</span><span>·</span><span>{s.readMinutes} min read</span>
            {s.outcome && <Badge variant="secondary">{s.outcome}</Badge>}
            {s.law && <span className="font-mono">{s.law}</span>}
          </div>
          {s.hasAudio && <CompactStoryAudio slug={s.slug} className="text-primary" />}
        </div>
      </header>
      <div className="border-t px-6 pb-8 md:px-8 [&>aside:first-child]:mt-6">
        <StoryContent s={s} />
        <Link href={`/news/${s.slug}`} className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
          Open the full story page <ArrowRight className="size-4" />
        </Link>
      </div>
    </section>
  );
}

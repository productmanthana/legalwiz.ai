import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@workspace/vakilgenius-news/components/ui/skeleton";
import { StoryContent, type NewsBrief } from "@/components/news/story-views";
import { newsFetch, type NewsStory } from "@/components/news/news-cards";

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
    <section className="mt-12 max-w-3xl border-t pt-10 first:border-t-0" aria-label={`Details: ${s.headline}`} data-testid="lead-story-detail">
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">Case {index + 1} of {total} · {s.court}</p>
      <h2 className="mt-3 font-serif text-2xl font-medium leading-tight md:text-3xl">{s.headline}</h2>
      <p className="mt-3 leading-relaxed text-muted-foreground">{s.standfirst}</p>
      <StoryContent s={s} />
      <Link href={`/news/${s.slug}`} className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-primary">
        Open the full story page <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}

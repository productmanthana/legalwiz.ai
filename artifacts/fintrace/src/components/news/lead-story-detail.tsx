import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@workspace/vakilgenius-news/components/ui/skeleton";
import { StoryContent, type NewsBrief } from "@/components/news/story-views";
import { newsFetch, type NewsStory } from "@/components/news/news-cards";

/** The selected court's lead story, read in full on the home page (same views as the story page). */
export function LeadStoryDetail({ slug }: { slug: string }) {
  // Same query key as the story page, so opening the story afterwards is instant.
  const r = useQuery({
    queryKey: ["news-story", slug],
    queryFn: () => newsFetch<{ story: NewsStory & { brief: NewsBrief | null } }>(`/news/stories/${encodeURIComponent(slug)}`),
  });
  if (r.isLoading) return <div className="mt-10 space-y-4"><Skeleton className="h-40 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (!r.data) return null;
  const s = r.data.story;
  return (
    <section className="mt-10 max-w-3xl" aria-label={`Details: ${s.headline}`} data-testid="lead-story-detail">
      <StoryContent s={s} />
      <Link href={`/news/${s.slug}`} className="mt-8 inline-flex items-center gap-2 text-sm font-medium text-primary">
        Open the full story page <ArrowRight className="size-4" />
      </Link>
    </section>
  );
}

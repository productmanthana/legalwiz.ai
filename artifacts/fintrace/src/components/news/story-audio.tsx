import { Headphones } from "lucide-react";
import { cn } from "@workspace/vakilgenius-news/lib/utils";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

function Player({ slug, className }: { slug: string; className?: string }) {
  return (
    <audio
      src={`${API_BASE}/news/stories/${encodeURIComponent(slug)}/audio`}
      controls
      controlsList="nodownload"
      onContextMenu={(e) => e.preventDefault()}
      preload="none"
      className={cn("w-full", className)}
      data-testid="player-story-audio"
    />
  );
}

/** "Listen": two hosts discuss the judgment. Streams only; the player offers no download. */
export function StoryAudio({ slug }: { slug: string }) {
  return (
    <section className="mt-6 border bg-accent px-4 py-4 md:px-5" aria-label="Listen to this story" data-testid="story-audio">
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Headphones className="size-4" aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Listen: a quick discussion of this judgment</p>
          <p className="text-xs text-muted-foreground">Under 2 minutes · AI voices</p>
        </div>
      </div>
      <Player slug={slug} />
    </section>
  );
}

/** Small podcast player for story lists and the lead story on the news home. */
export function CompactStoryAudio({ slug, className }: { slug: string; className?: string }) {
  return (
    <div className={cn("mt-3", className)} aria-label="Listen to this story" data-testid={`compact-audio-${slug}`}>
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-80">
        <Headphones className="size-3.5" aria-hidden="true" /> Podcast · 2 min
      </p>
      <Player slug={slug} className="h-9" />
    </div>
  );
}

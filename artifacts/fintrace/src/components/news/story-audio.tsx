import { Headphones } from "lucide-react";

const API_BASE = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api`;

/** "Listen": Priya and Arjun discuss the judgment. Streams only; the player offers no download. */
export function StoryAudio({ slug }: { slug: string }) {
  return (
    <section className="mt-6 border bg-accent px-4 py-4 md:px-5" aria-label="Listen to this story" data-testid="story-audio">
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Headphones className="size-4" aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Listen: Priya &amp; Arjun discuss this judgment</p>
          <p className="text-xs text-muted-foreground">About 3 minutes · AI voices</p>
        </div>
      </div>
      <audio
        src={`${API_BASE}/news/stories/${encodeURIComponent(slug)}/audio`}
        controls
        controlsList="nodownload"
        onContextMenu={(e) => e.preventDefault()}
        preload="none"
        className="w-full"
        data-testid="player-story-audio"
      />
    </section>
  );
}

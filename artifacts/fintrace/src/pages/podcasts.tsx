import { useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Heart, MessageCircle, Eye, Mic, Play, Share2, Copy, Check, Loader2, Pin, ArrowLeft, Clock, Users } from "lucide-react";
import {
  useListPodcasts, useGetPodcast, useTogglePodcastLike, useAddPodcastComment, getGetPodcastQueryKey, getListPodcastsQueryKey,
  type PodcastEpisode, type PodcastEpisodeDetail,
} from "@workspace/api-client-react";
import { PublicPage } from "@/components/public-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { errMsg, fdate } from "@/lib/format";
import { useSeo } from "@/lib/seo";
import { cn } from "@/lib/utils";

const API = `${import.meta.env.BASE_URL}api/`;
const src = (u: string | null | undefined) => (!u ? null : /^https?:/.test(u) ? u : `${API}${u}`);
const NAME_KEY = "vg-commenter-name";

function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return fdate(iso);
}

export function Cover({ e, className }: { e: PodcastEpisode; className?: string }) {
  const img = src(e.coverUrl);
  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-xl bg-sidebar", className)}>
      {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" /> : (
        <div className="h-full w-full grid grid-cols-1 place-items-center"><Mic className="h-10 w-10 text-sidebar-primary" /></div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
      <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-primary">
        <Play className="h-3 w-3 fill-current" />{e.youtubeId ? "Watch" : e.mediaType === "video" ? "Watch" : "Listen"}
        {e.durationMinutes ? <span className="font-normal text-muted-foreground">· {e.durationMinutes} min</span> : null}
      </span>
    </div>
  );
}

export function Counts({ e, className }: { e: PodcastEpisode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 text-[12px] text-muted-foreground", className)}>
      <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" />{e.likes}</span>
      <span className="inline-flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" />{e.comments}</span>
      <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{e.views}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ list */

export function PodcastsPage() {
  const list = useListPodcasts({ query: { queryKey: getListPodcastsQueryKey() } });
  const [cat, setCat] = useState("");
  const episodes = list.data ?? [];
  const cats = useMemo(() => [...new Set(episodes.map((e) => e.category).filter(Boolean) as string[])], [episodes]);
  const shown = cat ? episodes.filter((e) => e.category === cat) : episodes;
  const [first, ...rest] = shown;
  useSeo({
    title: "Podcasts — Indian law, explained",
    description: "Conversations on Indian law, courts, Lokayukta and tax matters from the janatakanoon.ai team. Watch, like, comment and share.",
  });

  return (
    <PublicPage>
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-6">
        <div className="text-[11px] font-semibold tracking-[0.18em] text-sidebar-primary uppercase">janatakanoon.ai podcast</div>
        <h1 className="text-4xl md:text-5xl font-medium mt-2">Indian law, explained in plain words</h1>
        <p className="text-muted-foreground mt-3 max-w-2xl">Judgments, procedure and practice — discussed by lawyers for lawyers, students and anyone facing a legal problem. Every episode has a question for you to answer in the comments.</p>
        {cats.length > 1 && (
          <div className="flex flex-wrap gap-2 mt-6">
            {["", ...cats].map((c) => (
              <button key={c || "all"} type="button" onClick={() => setCat(c)} className={cn("rounded-full border px-3 py-1 text-[12px]", cat === c ? "bg-primary text-primary-foreground border-primary" : "bg-card hover:bg-muted")}>{c || "All"}</button>
            ))}
          </div>
        )}
      </section>

      <section className="max-w-6xl mx-auto px-6 pb-20">
        {list.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-video rounded-xl" />)}</div>
        ) : list.isError ? (
          <div className="py-16 text-center text-sm text-muted-foreground">The episodes could not be loaded. <button className="underline" onClick={() => list.refetch()}>Try again</button></div>
        ) : !first ? (
          <div className="py-20 text-center rounded-xl border border-dashed">
            <Mic className="h-8 w-8 mx-auto text-sidebar-primary" />
            <p className="mt-3 font-medium">The first episode is coming soon.</p>
            <p className="text-sm text-muted-foreground mt-1">Check back shortly.</p>
          </div>
        ) : (
          <>
            <Link href={`/podcasts/${first.slug}`} className="group grid grid-cols-1 md:grid-cols-[1.3fr_1fr] gap-8 items-center rounded-2xl border bg-card p-4 md:p-6 hover:shadow-md transition-shadow" data-testid={`card-episode-${first.id}`}>
              <Cover e={first} />
              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-sidebar-primary">Latest episode{first.category ? ` · ${first.category}` : ""}</div>
                <h2 className="text-2xl md:text-3xl font-medium mt-2 group-hover:underline underline-offset-4">{first.title}</h2>
                {first.guests && <p className="text-sm mt-2 text-muted-foreground inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />{first.guests}</p>}
                {first.description && <p className="text-sm mt-3 text-muted-foreground line-clamp-3">{first.description}</p>}
                {first.question && <p className="mt-4 rounded-lg bg-muted/70 px-3 py-2 text-sm"><span className="font-semibold">Question of the episode: </span>{first.question}</p>}
                <Counts e={first} className="mt-4" />
              </div>
            </Link>
            {rest.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-10">
                {rest.map((e) => (
                  <Link key={e.id} href={`/podcasts/${e.slug}`} className="group block" data-testid={`card-episode-${e.id}`}>
                    <Cover e={e} />
                    <h3 className="font-medium mt-3 leading-snug group-hover:underline underline-offset-4">{e.title}</h3>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-[12px] text-muted-foreground">{e.publishedAt ? fdate(e.publishedAt) : ""}</span>
                      <Counts e={e} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </PublicPage>
  );
}

/* ------------------------------------------------------------------ episode */

function Player({ e }: { e: PodcastEpisodeDetail }) {
  if (e.youtubeId) {
    return (
      <div className="aspect-video overflow-hidden rounded-xl bg-black">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${e.youtubeId}?rel=0&modestbranding=1`}
          title={e.title}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          data-testid="player-youtube"
        />
      </div>
    );
  }
  if (e.mediaUrl && e.mediaType === "video") {
    return <video src={src(e.mediaUrl)!} poster={src(e.coverUrl) ?? undefined} controls controlsList="nodownload" disablePictureInPicture onContextMenu={(ev) => ev.preventDefault()} preload="metadata" className="w-full aspect-video rounded-xl bg-black" data-testid="player-video" />;
  }
  if (e.mediaUrl) {
    return (
      <div className="rounded-xl border bg-card overflow-hidden">
        <Cover e={e} className="rounded-none" />
        <audio src={src(e.mediaUrl)!} controls controlsList="nodownload" onContextMenu={(ev) => ev.preventDefault()} preload="metadata" className="w-full p-3" data-testid="player-audio" />
      </div>
    );
  }
  return <Cover e={e} />;
}

function ShareBar({ e }: { e: PodcastEpisodeDetail }) {
  const [copied, setCopied] = useState(false);
  // Shared links go through the server's preview page so WhatsApp / LinkedIn / X show the title and picture.
  const shareUrl = `${location.origin}${API}share/podcast/${e.slug}`;
  const text = e.question ? `${e.title} — ${e.question}` : e.title;
  const links = [
    { label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${text}\n${shareUrl}`)}`, cls: "bg-[#25D366] text-white", id: "whatsapp" },
    { label: "X", href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}`, cls: "bg-black text-white", id: "x" },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`, cls: "bg-[#0A66C2] text-white", id: "linkedin" },
  ];
  const nativeShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[12px] text-muted-foreground inline-flex items-center gap-1 mr-1"><Share2 className="h-3.5 w-3.5" />Share</span>
      {links.map((l) => (
        <a key={l.id} href={l.href} target="_blank" rel="noopener noreferrer" className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold", l.cls)} data-testid={`button-share-${l.id}`}>{l.label}</a>
      ))}
      <button type="button" className="rounded-full border bg-card px-3 py-1.5 text-[12px] inline-flex items-center gap-1.5 hover:bg-muted" data-testid="button-copy-link"
        onClick={async () => {
          if (nativeShare && /Mobi/.test(navigator.userAgent)) { try { await navigator.share({ title: e.title, text, url: shareUrl }); return; } catch { /* closed */ } }
          await navigator.clipboard.writeText(shareUrl); setCopied(true); setTimeout(() => setCopied(false), 1800);
        }}>
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

function LikeButton({ e }: { e: PodcastEpisodeDetail }) {
  const qc = useQueryClient();
  const like = useTogglePodcastLike();
  const key = getGetPodcastQueryKey(e.slug);
  return (
    <button type="button" disabled={like.isPending}
      onClick={() => {
        // Shown at once; corrected by the server's answer.
        qc.setQueryData<PodcastEpisodeDetail>(key, (d) => d && { ...d, liked: !d.liked, likes: d.likes + (d.liked ? -1 : 1) });
        like.mutate({ episodeId: e.id }, {
          onSuccess: (r) => qc.setQueryData<PodcastEpisodeDetail>(key, (d) => d && { ...d, liked: r.liked, likes: r.likes }),
          onError: () => qc.invalidateQueries({ queryKey: key }),
        });
      }}
      className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-colors", e.liked ? "bg-rose-50 border-rose-200 text-rose-600" : "bg-card hover:bg-muted")}
      aria-pressed={e.liked} data-testid="button-like">
      <Heart className={cn("h-4 w-4", e.liked && "fill-current")} />{e.likes} {e.likes === 1 ? "like" : "likes"}
    </button>
  );
}

function CommentForm({ e }: { e: PodcastEpisodeDetail }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const add = useAddPodcastComment();
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const submit = () => {
    if (!name.trim() || !body.trim()) { toast({ title: "Please write your name and your comment", variant: "destructive" }); return; }
    add.mutate({ episodeId: e.id, data: { name: name.trim(), body: body.trim(), website } }, {
      onSuccess: () => {
        localStorage.setItem(NAME_KEY, name.trim());
        setBody("");
        qc.invalidateQueries({ queryKey: getGetPodcastQueryKey(e.slug) });
      },
      onError: (err) => toast({ title: "Your comment was not posted", description: errMsg(err), variant: "destructive" }),
    });
  };
  return (
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <Input value={name} onChange={(ev) => setName(ev.target.value)} placeholder="Your name" maxLength={60} className="max-w-xs" data-testid="input-comment-name" />
      <Textarea value={body} onChange={(ev) => setBody(ev.target.value)} placeholder={e.question ? "Your answer or comment…" : "Your comment…"} maxLength={1500} rows={3} data-testid="input-comment-body" />
      {/* Hidden from people; bots fill it in and are rejected. */}
      <input value={website} onChange={(ev) => setWebsite(ev.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" name="website" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] text-muted-foreground leading-snug">No sign-in needed. Be respectful to everyone, including judges and courts. Never name or hint at victims of sexual offences or children in cases, and don't post phone numbers or addresses. Comments that break the <a href={`${import.meta.env.BASE_URL}terms#community`} className="underline">rules</a> are removed.</span>
        <Button size="sm" onClick={submit} disabled={add.isPending} data-testid="button-post-comment">{add.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Post comment</Button>
      </div>
    </div>
  );
}

export function PodcastEpisodePage() {
  const { slug } = useParams<{ slug: string }>();
  const q = useGetPodcast(slug, { query: { queryKey: getGetPodcastQueryKey(slug), retry: false } });
  const e = q.data;
  useSeo({
    title: e?.title,
    description: e ? (e.question ? `${e.question} ` : "") + (e.description ?? "").slice(0, 160) : undefined,
    image: e ? (src(e.coverUrl)?.startsWith("http") ? src(e.coverUrl) : `${location.origin}${src(e.coverUrl) ?? ""}`) : null,
    jsonLd: e ? {
      "@context": "https://schema.org",
      "@type": e.youtubeId || e.mediaType === "video" ? "VideoObject" : "PodcastEpisode",
      name: e.title,
      description: e.description ?? e.title,
      uploadDate: e.publishedAt ?? e.createdAt,
      datePublished: e.publishedAt ?? e.createdAt,
      thumbnailUrl: src(e.coverUrl) ?? undefined,
      ...(e.youtubeId ? { embedUrl: `https://www.youtube.com/embed/${e.youtubeId}` } : {}),
      interactionStatistic: [
        { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: e.likes },
        { "@type": "InteractionCounter", interactionType: "https://schema.org/CommentAction", userInteractionCount: e.comments },
      ],
    } : null,
  });

  if (q.isLoading) return <PublicPage><div className="max-w-4xl mx-auto px-6 py-10 space-y-4"><Skeleton className="aspect-video rounded-xl" /><Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-full" /></div></PublicPage>;
  if (!e) {
    return (
      <PublicPage>
        <div className="max-w-xl mx-auto px-6 py-24 text-center">
          <p className="font-medium">{q.isError && (q.error as { status?: number })?.status !== 404 ? "This episode could not be loaded right now." : "This episode is not available."}</p>
          <Link href="/podcasts" className="text-sm underline mt-3 inline-block">See all episodes</Link>
        </div>
      </PublicPage>
    );
  }
  const pinned = e.commentList.filter((c) => c.pinned);
  const others = e.commentList.filter((c) => !c.pinned);

  return (
    <PublicPage>
      <article className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-10">
        <div className="min-w-0">
          <Link href="/podcasts" className="text-[12px] text-muted-foreground inline-flex items-center gap-1 hover:text-foreground"><ArrowLeft className="h-3.5 w-3.5" />All episodes</Link>
          <div className="mt-3"><Player e={e} /></div>
          <div className="mt-5">
            {e.category && <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-sidebar-primary">{e.category}</div>}
            <h1 className="text-2xl md:text-3xl font-medium mt-1" data-testid="text-episode-title">{e.title}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[12px] text-muted-foreground">
              {e.publishedAt && <span>{fdate(e.publishedAt)}</span>}
              {e.durationMinutes ? <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{e.durationMinutes} min</span> : null}
              {e.guests && <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" />{e.guests}</span>}
              <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />{e.views} views</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 mt-5 pb-5 border-b">
            <LikeButton e={e} />
            <ShareBar e={e} />
          </div>
          {e.description && <div className="mt-5 text-[15px] leading-relaxed whitespace-pre-line">{e.description}</div>}
          <p className="mt-5 rounded-lg border bg-muted/40 px-3.5 py-2.5 text-[12px] text-muted-foreground leading-relaxed" data-testid="text-episode-disclaimer">
            <strong className="text-foreground/80">For information and legal awareness only.</strong> Views are those of the speakers and guests, not legal advice, and not an advertisement or solicitation. Nothing here comments on the merits of any pending case or is meant to lower the authority of any court. <a href={`${import.meta.env.BASE_URL}terms#community`} className="underline">Read the rules</a>.
          </p>

          <section className="mt-10" aria-labelledby="comments-heading">
            {e.question && (
              <div className="rounded-xl bg-sidebar text-sidebar-foreground p-5 mb-5" data-testid="box-question">
                <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-sidebar-primary">Question of the episode</div>
                <p className="font-display text-xl text-white mt-1.5">{e.question}</p>
                <p className="text-[12px] text-sidebar-foreground/70 mt-1">Answer in the comments below.</p>
              </div>
            )}
            <h2 id="comments-heading" className="text-lg font-medium mb-3">{e.comments} {e.comments === 1 ? "comment" : "comments"}</h2>
            <CommentForm e={e} />
            <ul className="mt-6 space-y-5">
              {[...pinned, ...others].map((c) => (
                <li key={c.id} className="flex gap-3" data-testid={`comment-${c.id}`}>
                  <div className="h-9 w-9 shrink-0 rounded-full bg-muted grid grid-cols-1 place-items-center text-sm font-semibold text-primary">{c.name.slice(0, 1).toUpperCase()}</div>
                  <div className="min-w-0">
                    <div className="text-[13px]"><span className="font-semibold">{c.name}</span> <span className="text-muted-foreground">· {timeAgo(c.createdAt)}</span>
                      {c.pinned && <span className="ml-2 inline-flex items-center gap-0.5 text-[11px] text-sidebar-primary font-semibold"><Pin className="h-3 w-3" />Pinned</span>}</div>
                    <p className="text-sm mt-0.5 whitespace-pre-line break-words">{c.body}</p>
                    {c.reply && (
                      <div className="mt-2 rounded-lg bg-muted/70 px-3 py-2 text-sm">
                        <span className="text-[11px] font-semibold text-primary">janatakanoon.ai replied</span>
                        <p className="whitespace-pre-line mt-0.5">{c.reply}</p>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="lg:pt-8">
          {e.more.length > 0 && (
            <>
              <h2 className="text-sm font-semibold mb-3">More episodes</h2>
              <div className="space-y-5">
                {e.more.map((m) => (
                  <Link key={m.id} href={`/podcasts/${m.slug}`} className="group block">
                    <Cover e={m} />
                    <div className="text-sm font-medium mt-2 leading-snug group-hover:underline underline-offset-4">{m.title}</div>
                    <Counts e={m} className="mt-1" />
                  </Link>
                ))}
              </div>
            </>
          )}
        </aside>
      </article>
    </PublicPage>
  );
}

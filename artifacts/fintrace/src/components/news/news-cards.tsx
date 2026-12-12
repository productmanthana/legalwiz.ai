import { Link } from "wouter";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { cn } from "@workspace/vakilgenius-news/lib/utils";
import { CompactStoryAudio } from "@/components/news/story-audio";

export type NewsCard = {
  id: number;
  slug: string;
  courtType: "sc" | "hc";
  courtKey: string;
  court: string;
  headline: string;
  standfirst: string;
  outcome: string | null;
  law: string | null;
  topic: string;
  bench: string | null;
  judgmentTitle: string;
  judgmentDate: string | null;
  judgmentUrl: string;
  imageKey: string;
  hidden: boolean;
  pinned: boolean;
  publishedAt: string;
  readMinutes: number;
  hasAudio?: boolean;
};
export type NewsStory = NewsCard & { body: string; tid: string };

export const newsPhoto = (key: string) => `${import.meta.env.BASE_URL}images/news/${key}.jpg`;
export const newsDate = (s: Pick<NewsCard, "judgmentDate" | "publishedAt">) =>
  new Date(s.judgmentDate ? `${s.judgmentDate}T00:00:00` : s.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const PHOTO_ALT: Record<string, string> = {
  "supreme-court": "The Supreme Court of India", "high-court": "An Indian High Court building", courtroom: "An Indian courtroom",
  "gavel-files": "A judge's gavel beside case files", advocates: "Advocates outside a court", tax: "Tax papers and a calculator",
  property: "Land and property papers", family: "A family court setting", criminal: "Criminal law and justice",
  "law-books": "Law books in a library", consumer: "Consumer rights", constitution: "The Constitution of India",
  "road-accident": "A road accident on a highway", railway: "A railway platform", "prison-bail": "A jail gate", police: "A police station",
  "land-acquisition": "Surveyors measuring farmland", election: "A polling booth", labour: "Workers in a warehouse",
  "bank-cheque": "A cheque at a bank counter", insurance: "An insurance claim file", environment: "A forest and river",
  education: "A school classroom", medical: "A hospital corridor", children: "A child's school bag at home",
  marriage: "Wedding rings on legal papers", business: "Contract papers in a boardroom", housing: "Apartment buildings under construction",
  narcotics: "Sealed evidence packets", cyber: "A laptop and phone", "government-office": "Government files tied with red tape",
  pension: "A pension passbook", "power-water": "Electricity towers over fields", mining: "An open-cast mine",
};
export const photoAlt = (key: string) => PHOTO_ALT[key.replace(/-\d$/, "")] ?? "Indian law";

export async function newsFetch<T>(path: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}api${path}`);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "The news could not be loaded right now.");
  return r.json() as Promise<T>;
}

function Meta({ s }: { s: NewsCard }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {s.outcome && <Badge variant="secondary">{s.outcome}</Badge>}
      {s.law && <span className="font-mono text-xs text-muted-foreground">{s.law}</span>}
    </div>
  );
}

export function StoryCard({ s, large = false }: { s: NewsCard; large?: boolean }) {
  return (
    <article className="group min-w-0" data-testid={`card-story-${s.id}`}>
      <Link href={`/news/${s.slug}`} className="block overflow-hidden bg-muted">
        <img src={newsPhoto(s.imageKey)} alt={photoAlt(s.imageKey)} className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
      </Link>
      <div className="mt-5 flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">{s.court}</span>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </div>
      <h3 className={cn("mt-3 font-serif font-medium leading-tight tracking-tight", large ? "text-2xl md:text-3xl" : "text-xl md:text-2xl")}>
        <Link href={`/news/${s.slug}`} className="hover:text-primary">{s.headline}</Link>
      </h3>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.standfirst}</p>
      <Meta s={s} />
      <p className="mt-4 text-xs text-muted-foreground">{newsDate(s)} <span className="mx-2">·</span> {s.readMinutes} min read</p>
      {s.hasAudio && <CompactStoryAudio slug={s.slug} className="text-primary" />}
    </article>
  );
}

export function TextStory({ s, kicker, size = "md" }: { s: NewsCard; kicker?: string; size?: "md" | "sm" }) {
  return (
    <article className={cn(size === "md" ? "border-t pt-5" : "border-b pb-6")} data-testid={`row-story-${s.id}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{kicker ?? s.court}</p>
      <h3 className={cn("mt-3 font-serif font-medium leading-tight", size === "md" ? "text-xl md:text-2xl" : "text-xl")}>
        <Link href={`/news/${s.slug}`} className="hover:text-primary">{s.headline}</Link>
      </h3>
      {size === "md" && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.standfirst}</p>}
      <Meta s={s} />
      <p className="mt-3 text-xs text-muted-foreground">{newsDate(s)}{size === "md" && ` · ${s.readMinutes} min read`}</p>
      {s.hasAudio && <CompactStoryAudio slug={s.slug} className="text-primary" />}
    </article>
  );
}

/** Compact row with a thumbnail on the left, for side lists ("Across the courts", "Also from …"). */
export function ThumbStory({ s, kicker }: { s: NewsCard; kicker?: string }) {
  return (
    <article className="group min-w-0 border-b pb-5 last:border-b-0 last:pb-0" data-testid={`thumb-story-${s.id}`}>
      <div className="flex min-w-0 items-start gap-3">
        <Link href={`/news/${s.slug}`} className="block w-24 shrink-0 overflow-hidden bg-muted sm:w-28" tabIndex={-1} aria-hidden="true">
          <img src={newsPhoto(s.imageKey)} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
        </Link>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-primary">{kicker ?? s.court.replace(/ High Court$/, " HC")}</p>
          <h3 className="mt-1 font-serif text-base font-medium leading-snug">
            <Link href={`/news/${s.slug}`} className="hover:text-primary">{s.headline}</Link>
          </h3>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.standfirst}</p>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{newsDate(s)}</span>
        {s.outcome && <span className="rounded bg-secondary px-1.5 py-0.5 font-medium text-secondary-foreground">{s.outcome}</span>}
      </p>
      {s.hasAudio && <CompactStoryAudio slug={s.slug} className="text-primary" />}
    </article>
  );
}

export function SectionTitle({ title, kicker, href, id }: { title: string; kicker: string; href?: string; id?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-t border-foreground pt-4">
      <div>
        <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">{kicker}</p>
        <h2 id={id} className="font-serif text-3xl leading-tight tracking-tight md:text-4xl">{title}</h2>
      </div>
      {href && <Button variant="link" asChild><Link href={href}>All stories <ArrowRight /></Link></Button>}
    </div>
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="border bg-muted/40 px-6 py-10 text-center">
      <p className="font-serif text-2xl">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

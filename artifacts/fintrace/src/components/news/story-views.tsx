import { useState, type ReactNode } from "react";
import { BookOpenText, Gavel, ListChecks, Scale } from "lucide-react";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/vakilgenius-news/components/ui/tabs";
import { cn } from "@workspace/vakilgenius-news/lib/utils";
import { newsPhoto, photoAlt, type NewsStory } from "@/components/news/news-cards";
import { CounselList, type NewsCounsel } from "@/components/news/counsel";
import { StoryAudio } from "@/components/news/story-audio";

export type NewsBrief = {
  keyPoints: string[];
  catchwords: string[];
  caseNumber: string | null;
  plain: { whatHappened: string[]; whatCourtSaid: string[]; whatItMeans: string[] };
  lawyer: {
    issues: string[];
    held: string[];
    reasoning: string[];
    argumentsFor: string[];
    argumentsAgainst: string[];
    precedents: { name: string; point: string }[];
  };
  provisions: { provision: string; act: string; how: string }[];
  finalOrder: string[];
  counsel?: NewsCounsel[];
};

const VIEWS = [
  { id: "quick", label: "Quick read", icon: ListChecks },
  { id: "lawyer", label: "For lawyers", icon: Scale },
  { id: "sections", label: "Sections & law", icon: Gavel },
  { id: "full", label: "Full story", icon: BookOpenText },
] as const;

/** Section heading inside a view: small caps label, like the rest of the news pages. */
function Block({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-8 first:mt-0", className)}>
      <h3 className="mb-3 border-b pb-2 font-sans text-xs font-semibold uppercase tracking-widest text-primary">{title}</h3>
      {children}
    </section>
  );
}

function Points({ items, numbered = false }: { items: string[]; numbered?: boolean }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">Not stated in the judgment.</p>;
  const Tag = numbered ? "ol" : "ul";
  return (
    <Tag className="space-y-3">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3 leading-relaxed">
          {numbered
            ? <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-xs text-primary">{i + 1}</span>
            : <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />}
          <span>{t}</span>
        </li>
      ))}
    </Tag>
  );
}

/** "Key takeaways": always shown first, whichever view is chosen. */
export function KeyTakeaways({ brief }: { brief: NewsBrief }) {
  return (
    <aside className="mt-8 border-l-4 border-primary bg-accent px-5 py-5 md:px-6" aria-labelledby="takeaways-title" data-testid="box-key-takeaways">
      <h2 id="takeaways-title" className="font-sans text-xs font-semibold uppercase tracking-widest text-primary">Key takeaways · 30-second read</h2>
      <div className="mt-4"><Points items={brief.keyPoints} /></div>
      {brief.catchwords.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">{brief.catchwords.map((c) => <Badge key={c} variant="outline" className="bg-background">{c}</Badge>)}</div>
      )}
    </aside>
  );
}

function CaseDetails({ s, brief }: { s: NewsStory; brief: NewsBrief }) {
  const rows: [string, string | null][] = [
    ["Case", s.judgmentTitle],
    ["Case number", brief.caseNumber],
    ["Court", s.court],
    ["Bench", s.bench],
    ["Decided on", s.judgmentDate ? new Date(`${s.judgmentDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : null],
    ["Result", s.outcome],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border p-4 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:pt-0.5">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The story's reading body: takeaways + views when the AI brief exists, otherwise the plain report. */
export function StoryContent({ s }: { s: NewsStory & { brief: NewsBrief | null; hasAudio?: boolean } }) {
  const audio = s.hasAudio ? <StoryAudio slug={s.slug} /> : null;
  if (s.brief && s.brief.keyPoints.length > 0) return <>{audio}<KeyTakeaways brief={s.brief} /><StoryViews s={s} brief={s.brief} /></>;
  return (
    <>
      {audio}
      <img src={newsPhoto(s.imageKey)} alt={photoAlt(s.imageKey)} className="mt-8 aspect-video w-full object-cover" />
      <p className="mt-2 text-xs text-muted-foreground">Representative photograph.</p>
      <div className="mt-8 space-y-5">
        {s.body.split(/\n\s*\n/).map((p, i) => <p key={i} className={i === 0 ? "font-serif text-xl leading-relaxed" : "leading-relaxed"}>{p}</p>)}
      </div>
    </>
  );
}

export function StoryViews({ s, brief }: { s: NewsStory; brief: NewsBrief }) {
  const [view, setView] = useState<string>("quick");
  const L = brief.lawyer;

  return (
    <Tabs value={view} onValueChange={setView} className="mt-10">
      <p className="mb-3 text-xs text-muted-foreground">Read it your way.</p>
      <div>
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1">
          {VIEWS.map((v) => (
            <TabsTrigger key={v.id} value={v.id} className="gap-2 px-3 py-2" data-testid={`tab-view-${v.id}`}>
              <v.icon className="size-4" aria-hidden="true" />{v.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>

      <TabsContent value="quick" className="mt-8">
        <Block title="What happened"><Points items={brief.plain.whatHappened} /></Block>
        <Block title="What the court said"><Points items={brief.plain.whatCourtSaid} /></Block>
        <Block title="What the court ordered"><Points items={brief.finalOrder} /></Block>
        <Block title="What it means for people in a similar situation"><Points items={brief.plain.whatItMeans} /></Block>
        <Block title="Case details"><CaseDetails s={s} brief={brief} /></Block>
        <p className="mt-6 text-xs text-muted-foreground">Every case turns on its own facts. Please speak to an advocate before acting on this.</p>
      </TabsContent>

      <TabsContent value="lawyer" className="mt-8">
        <Block title="Issues before the court"><Points items={L.issues} numbered /></Block>
        <Block title="Held"><Points items={L.held} numbered /></Block>
        <Block title="Reasoning"><Points items={L.reasoning} /></Block>
        {(L.argumentsFor.length > 0 || L.argumentsAgainst.length > 0) && (
          <Block title="Arguments">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="min-w-0 border p-4"><p className="mb-3 text-sm font-semibold">Appellant / Petitioner</p><Points items={L.argumentsFor} /></div>
              <div className="min-w-0 border p-4"><p className="mb-3 text-sm font-semibold">Respondent</p><Points items={L.argumentsAgainst} /></div>
            </div>
          </Block>
        )}
        {L.precedents.length > 0 && (
          <Block title="Judgments relied on or distinguished">
            <ul className="divide-y border">
              {L.precedents.map((p, i) => (
                <li key={i} className="p-4"><p className="font-serif text-lg italic leading-snug">{p.name}</p><p className="mt-1 text-sm text-muted-foreground">{p.point}</p></li>
              ))}
            </ul>
          </Block>
        )}
        {brief.counsel && brief.counsel.length > 0 && <Block title="Counsel who appeared"><CounselList counsel={brief.counsel} /></Block>}
        <Block title="Final order"><Points items={brief.finalOrder} /></Block>
        <Block title="Case details"><CaseDetails s={s} brief={brief} /></Block>
      </TabsContent>

      <TabsContent value="sections" className="mt-8">
        <Block title="Laws and sections the court applied">
          {brief.provisions.length ? (
            <>
            <ul className="space-y-3 sm:hidden">
              {brief.provisions.map((p, i) => (
                <li key={i} className="border p-4">
                  <p className="font-mono text-sm font-medium text-primary">{p.provision}</p>
                  {p.act && <p className="mt-1 text-sm font-medium">{p.act}</p>}
                  {p.how && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.how}</p>}
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto border sm:block">
              <table className="w-full min-w-[32rem] text-sm">
                <thead className="bg-muted/60 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr><th className="p-3 font-semibold">Provision</th><th className="p-3 font-semibold">Law</th><th className="p-3 font-semibold">How it applied</th></tr>
                </thead>
                <tbody className="divide-y">
                  {brief.provisions.map((p, i) => (
                    <tr key={i} className="align-top">
                      <td className="whitespace-nowrap p-3 font-mono text-xs font-medium text-primary">{p.provision}</td>
                      <td className="p-3">{p.act || "—"}</td>
                      <td className="p-3 text-muted-foreground">{p.how || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : <p className="text-sm text-muted-foreground">The judgment does not turn on a specific section.</p>}
        </Block>
      </TabsContent>

      <TabsContent value="full" className="mt-8">
        <img src={newsPhoto(s.imageKey)} alt={photoAlt(s.imageKey)} className="aspect-video w-full object-cover" />
        <p className="mt-2 text-xs text-muted-foreground">Representative photograph.</p>
        <div className="mt-8 space-y-5">
          {s.body.split(/\n\s*\n/).map((p, i) => <p key={i} className={i === 0 ? "font-serif text-xl leading-relaxed" : "leading-relaxed"}>{p}</p>)}
        </div>
      </TabsContent>
    </Tabs>
  );
}

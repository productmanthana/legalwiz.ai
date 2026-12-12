import { useMemo, useState } from "react";
import { ArrowRight, Search, Sparkles, ArrowUpRight, Headphones, X, ChevronRight } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";

type Story = { court: string; title: string; summary: string; image: string; section: string; outcome: string; topic: string; date?: string };
const stories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for trial: prolonged custody is a ground for bail", summary: "The Court reiterates that a delayed trial cannot make pre-trial detention a substitute for punishment.", image: "supreme-court", section: "Art. 21 · Constitution", outcome: "Bail Granted", topic: "Criminal" },
  { court: "Karnataka High Court", title: "A civil dispute cannot be given the colour of a criminal offence", summary: "Criminal proceedings cannot continue without allegations that disclose the essential ingredients of an offence.", image: "high-court", section: "S. 482 CrPC", outcome: "FIR Quashed", topic: "Criminal" },
  { court: "Supreme Court", title: "Cheque dishonour: a legally enforceable debt must stand the test of evidence", summary: "The statutory presumption does not prevent an accused from raising a probable defence.", image: "gavel-files", section: "S. 138 NI Act", outcome: "Appeal Allowed", topic: "Commercial" },
  { court: "Delhi High Court", title: "A reasoned order is not a formality: public authorities must explain their decisions", summary: "The Court directs a fresh consideration of a representation after finding the rejection lacked reasons.", image: "advocates", section: "Art. 226", outcome: "Petition Allowed", topic: "Service" },
  { court: "Supreme Court", title: "Natural justice requires a real opportunity to be heard, not merely a notice", summary: "An adverse administrative order must follow meaningful consideration of the affected party’s response.", image: "constitution", section: "Art. 14 · Constitution", outcome: "Appeal Allowed", topic: "Constitution" },
  { court: "Supreme Court", title: "Courts must look beyond the label when deciding an application for interim relief", summary: "The balance of convenience and risk of irreparable harm remain central to the inquiry.", image: "courtroom", section: "O. XXXIX · CPC", outcome: "Appeal Dismissed", topic: "Civil" },
  { court: "Bombay High Court", title: "Tax demand cannot rest on material withheld from the assessee", summary: "The department must disclose the documents relied upon and give time for a meaningful response.", image: "tax", section: "S. 148A · Income-tax Act", outcome: "Notice Set Aside", topic: "Tax", date: "11 December 2026" },
  { court: "Madras High Court", title: "A property entry does not by itself settle a disputed title", summary: "Revenue authorities cannot decide questions of ownership reserved for a competent civil court.", image: "property", section: "Art. 226", outcome: "Petition Allowed", topic: "Property", date: "11 December 2026" },
  { court: "Delhi High Court", title: "A child’s welfare must guide every decision on interim custody", summary: "A workable arrangement must protect continuity in education and the child’s relationship with both parents.", image: "family", section: "S. 26 · Hindu Marriage Act", outcome: "Directions Issued", topic: "Family", date: "11 December 2026" },
  { court: "National Consumer Commission", title: "Homebuyers cannot be made to wait indefinitely for possession", summary: "An open-ended extension clause cannot defeat a consumer’s right to seek a refund for substantial delay.", image: "consumer", section: "Consumer Protection Act", outcome: "Refund Ordered", topic: "Consumer" },
  { court: "Karnataka High Court", title: "Public employment decisions must be supported by clear reasons", summary: "The appointing authority is directed to reconsider the applicant’s representation and pass a speaking order.", image: "advocates", section: "Art. 226 · Constitution", outcome: "Directions Issued", topic: "Service", date: "11 December 2026" },
  { court: "Allahabad High Court", title: "An employee must receive the material relied upon in disciplinary proceedings", summary: "A meaningful opportunity to defend a charge requires access to the documents on which it is founded.", image: "advocates", section: "Art. 311 · Constitution", outcome: "Order Set Aside", topic: "Service", date: "11 December 2026" },
  { court: "Kerala High Court", title: "Evidence of delay must be considered in a homebuyer’s complaint", summary: "The consumer complaint is restored for a fresh consideration of the record and the relief sought.", image: "consumer", section: "Consumer Protection Act", outcome: "Appeal Allowed", topic: "Consumer", date: "11 December 2026" },
  { court: "Calcutta High Court", title: "A municipal demolition order must follow a fair hearing", summary: "The civic authority must consider the property owner’s response before taking coercive action.", image: "property", section: "Art. 226 · Constitution", outcome: "Order Set Aside", topic: "Property", date: "10 December 2026" },
  { court: "Gujarat High Court", title: "A tax assessment must address the assessee’s objections", summary: "The matter is remitted after the assessment order fails to deal with the documents placed on record.", image: "tax", section: "Art. 226 · Constitution", outcome: "Matter Remanded", topic: "Tax", date: "10 December 2026" },
  { court: "Punjab & Haryana High Court", title: "Bail conditions must remain proportionate to their purpose", summary: "Conditions securing an accused’s presence should not make an order granting bail impossible to comply with.", image: "courtroom", section: "Art. 21 · Constitution", outcome: "Conditions Modified", topic: "Criminal", date: "11 December 2026" },
  { court: "Telangana High Court", title: "A land record cannot replace a civil court’s finding on title", summary: "Disputed ownership must be resolved on evidence, not solely on an entry in the revenue register.", image: "property", section: "Art. 226 · Constitution", outcome: "Directions Issued", topic: "Property", date: "10 December 2026" },
  { court: "Rajasthan High Court", title: "A transfer order must be examined against the applicable service rules", summary: "The authority is asked to consider the employee’s statutory representation through a reasoned decision.", image: "high-court", section: "Art. 226 · Constitution", outcome: "Directions Issued", topic: "Service", date: "10 December 2026" },
  { court: "Madhya Pradesh High Court", title: "Interim protection requires a careful assessment of the record", summary: "Courts must weigh the prima facie case, balance of convenience and risk of irreparable injury together.", image: "gavel-files", section: "O. XXXIX · CPC", outcome: "Matter Remanded", topic: "Civil", date: "11 December 2026" },
];
const courts = ["Karnataka", "Delhi", "Bombay", "Madras", "Allahabad", "Kerala", "Calcutta", "Gujarat", "Punjab & Haryana", "Telangana", "Rajasthan", "Madhya Pradesh"];
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
const anchor = (name: string) => name.toLowerCase().replaceAll(" ", "-");
const photo = (name: string) => `/__mockup/images/news/${name}.jpg`;
const dateOf = (story: Story) => story.date || "12 December 2026";

function Mark() {
  return <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"><svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M5 7h15M5 12h10M5 17h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="18" cy="18" r="5" stroke="currentColor" strokeWidth="2"/><path d="m22 22 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>;
}

export function NewsHome() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("Karnataka");
  const results = useMemo(() => stories.filter(s => `${s.title} ${s.court} ${s.topic} ${s.section}`.toLowerCase().includes(query.toLowerCase())), [query]);
  const highCourts = stories.filter(s => s.court === `${state} High Court`);
  const appUrl = "https://JanataKanoon.ai";
  const chooseCourt = (name: string, scroll = false) => {
    setState(name);
    if (scroll) document.getElementById("high-courts")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const searchFor = (term: string) => { setQuery(term); setSearchOpen(true); };
  const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  function StoryCard({ story, large = false }: { story: Story; large?: boolean }) {
    return <article className="group min-w-0">
      <a href={`#${anchor(story.title)}`} onClick={e => { e.preventDefault(); setSelected(story); }} className="block overflow-hidden bg-muted">
        <img src={photo(story.image)} alt={story.image === "high-court" ? "Indian High Court building" : `${story.topic} law and the Indian justice system`} className="aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy"/>
      </a>
      <div className="mt-5 flex items-start justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-wider text-primary">{story.court}</span><ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/></div>
      <h3 className={`mt-3 font-serif font-medium leading-tight tracking-tight ${large ? "text-3xl" : "text-2xl"}`}><a className="hover:text-primary" href={`#${anchor(story.title)}`} onClick={e => { e.preventDefault(); setSelected(story); }}>{story.title}</a></h3>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{story.summary}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{story.section}</span></div>
      <p className="mt-4 text-xs text-muted-foreground">{dateOf(story)} <span className="mx-2">·</span> 4 min read</p>
    </article>;
  }
  function SectionTitle({ title, subtitle, term = title }: { title: string; subtitle: string; term?: string }) {
    return <div className="mb-7 flex flex-wrap items-end justify-between gap-3 border-t border-foreground pt-5"><div><p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">{subtitle}</p><h2 className="font-serif text-4xl tracking-tight">{title}</h2></div><Button variant="link" onClick={() => searchFor(term)}>All stories <ArrowRight/></Button></div>;
  }

  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <style>{`
      .news-home-layout, .news-home-court, .news-home-pairs, .news-home-headlines { display: grid; grid-template-columns: minmax(0, 1fr); }
      @media (min-width: 48rem) {
        .news-home-layout { grid-template-columns: calc(var(--spacing) * 64) minmax(0, 1fr); }
        .news-home-desk { position: sticky; top: calc(var(--spacing) * 6); }
      }
      @media (min-width: 64rem) {
        .news-home-layout { grid-template-columns: calc(var(--spacing) * 72) minmax(0, 1fr); }
        .news-home-court { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); }
        .news-home-pairs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .news-home-headlines { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .news-home-across { border-top: 0; border-left: 1px solid hsl(var(--border)); padding-top: 0; padding-left: calc(var(--spacing) * 6); }
      }
    `}</style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;0,600;1,400&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"/>
    <div className="border-b bg-muted/40 px-5 md:px-12"><div className="mx-auto flex max-w-7xl items-center justify-between py-2 text-xs text-muted-foreground"><span>Saturday, 12 December 2026</span><span className="hidden sm:block">Independent reporting. Informed perspectives.</span><a className="text-primary" href={appUrl}>From JanataKanoon.ai <span aria-hidden="true">↗</span></a></div></div>
    <header className="px-5 md:px-12">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 py-6">
        <a href="#top-stories" onClick={e => { e.preventDefault(); jumpTo("top-stories"); }} className="flex items-center gap-3" aria-label="Janata Kanoon News home"><Mark/><span className="text-2xl font-semibold tracking-tight">Janata Kanoon <span className="font-serif text-3xl font-normal text-primary">News</span></span></a>
        <div className="flex items-center gap-2 md:gap-4"><Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search/></Button><Separator orientation="vertical" className="hidden h-6 md:block"/><Button asChild variant="ghost" className="hidden sm:inline-flex"><a href={`${appUrl}/login`}>Sign in</a></Button><Button asChild><a href={`${appUrl}/signup`}>Try Janata Kanoon free <ArrowUpRight/></a></Button></div>
      </div>
      <nav aria-label="News sections" className="mx-auto flex max-w-7xl gap-6 overflow-x-auto border-y py-4 text-sm font-medium">{nav.map((item, i) => <a key={item} href={`#${anchor(item)}`} onClick={e => { e.preventDefault(); jumpTo(anchor(item)); }} className={`shrink-0 hover:text-primary ${i === 0 ? "text-primary" : "text-muted-foreground"}`}>{item}</a>)}</nav>
    </header>

    <main id="top-stories" className="mx-auto max-w-7xl px-5 pb-16 md:px-12">
      <div className="flex items-center justify-between gap-4 py-6"><div className="flex items-center gap-3"><span className="h-px w-8 bg-primary"/><p className="text-xs font-semibold uppercase tracking-widest text-primary">The legal brief</p></div><p className="text-xs text-muted-foreground">The judgments shaping India.</p></div>
      <div className="news-home-layout items-start gap-8">
        <aside aria-labelledby="your-court-title" className="news-home-desk min-w-0">
          <div className="border bg-accent p-4">
            <h2 id="your-court-title" className="font-serif text-3xl leading-tight">Your High Court</h2>
            <p className="mb-4 mt-3 text-sm leading-relaxed text-muted-foreground">The decisions shaping your practice, closer to home.</p>
            <div className="grid grid-cols-1 gap-1" aria-label="High Court reports by state">{courts.map(c => {
              const count = stories.filter(s => s.court === `${c} High Court`).length;
              return <Button key={c} size="sm" variant={state === c ? "default" : "ghost"} aria-pressed={state === c} aria-label={`${c}, ${count} ${count === 1 ? "story" : "stories"}`} className="w-full justify-between gap-2" onClick={() => chooseCourt(c, true)}><span className="whitespace-nowrap">{c}</span><span className="flex shrink-0 items-center gap-2"><span className="tabular-nums">{count}</span><ChevronRight className="size-4"/></span></Button>;
            })}</div>
            <p className="mt-4 border-t pt-4 text-xs leading-relaxed text-muted-foreground">Reports from 12 High Courts.<br/>Open to everyone. No subscription required.</p>
          </div>
        </aside>

        <div className="min-w-0">
          <article className="relative isolate flex min-h-128 items-end overflow-hidden bg-sidebar text-sidebar-foreground md:min-h-144">
            <img className="absolute inset-0 -z-20 h-full w-full object-cover" src={photo("supreme-court")} alt="The Supreme Court of India framed by trees in New Delhi" fetchPriority="high"/>
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-sidebar via-sidebar/60 to-transparent"/>
            <div className="w-full p-6 pt-24 md:p-10 md:pt-32">
              <div className="mb-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-widest"><Badge>Lead story</Badge><span>Supreme Court</span></div>
              <h1 className="max-w-3xl font-serif text-4xl font-medium leading-tight tracking-tight md:text-5xl"><a href="#lead-story" onClick={e => { e.preventDefault(); setSelected(stories[0]); }}>Liberty cannot wait for trial: prolonged custody is a ground for bail</a></h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-sidebar-foreground/80 md:text-base">The Supreme Court reaffirms the primacy of personal liberty when a trial shows no sign of concluding. A closer look at the reasoning.</p>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-xs"><span>12 December 2026</span><span className="h-3 border-l border-sidebar-foreground/40"/><span>6 min read</span><span className="font-mono">Art. 21 · Constitution</span><Badge variant="secondary">Bail Granted</Badge><a href="#read-judgment" aria-label="Read lead story" onClick={e => { e.preventDefault(); setSelected(stories[0]); }} className="ml-auto flex items-center gap-2 font-medium">Read the story <ArrowRight className="size-4"/></a></div>
            </div>
          </article>
          <section id="high-courts" className="mt-12 scroll-mt-6" aria-labelledby="selected-court-title">
            <div className="mb-7 flex flex-wrap items-end justify-between gap-3 border-t border-foreground pt-5"><div><p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Across the benches</p><h2 id="selected-court-title" className="font-serif text-4xl leading-tight tracking-tight">{state} High Court</h2></div><Button variant="link" onClick={() => searchFor(`${state} High Court`)}>All reports <ArrowRight/></Button></div>
            <div className="news-home-court gap-8">
              <div className="min-w-0 space-y-8" aria-live="polite" aria-atomic="true">
                <StoryCard story={highCourts[0]} large/>
                {highCourts.slice(1).map(story => <article key={story.title} className="border-t pt-5"><p className="text-xs font-semibold uppercase tracking-wider text-primary">Also from {state}</p><h3 className="mt-3 font-serif text-2xl font-medium leading-tight"><a href={`#${anchor(story.title)}`} className="hover:text-primary" onClick={e => { e.preventDefault(); setSelected(story); }}>{story.title}</a></h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{story.summary}</p><div className="mt-4 flex flex-wrap items-center gap-3"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{story.section}</span></div><p className="mt-4 text-xs text-muted-foreground">{dateOf(story)} · 4 min read</p></article>)}
              </div>
              <aside aria-labelledby="across-courts-title" className="news-home-across min-w-0 border-t pt-5">
                <h2 id="across-courts-title" className="mb-5 font-serif text-2xl leading-tight">Across the courts</h2>
                <div className="space-y-6">{[stories[6], stories[7], stories[12]].map(story => <article key={story.title} className="border-b pb-6"><p className="text-xs font-semibold text-primary">{story.court}</p><h3 className="mt-3 font-serif text-xl font-medium leading-tight"><a href={`#${anchor(story.title)}`} className="hover:text-primary" onClick={e => { e.preventDefault(); setSelected(story); }}>{story.title}</a></h3><div className="mt-3"><Badge variant="secondary">{story.outcome}</Badge></div><p className="mt-3 text-xs text-muted-foreground">{dateOf(story)}</p></article>)}</div>
              </aside>
            </div>
          </section>

          <div className="mb-7 mt-12 flex flex-wrap items-center justify-between gap-3 border-t pt-5"><h2 className="font-serif text-3xl">In the headlines</h2><span className="text-xs uppercase tracking-wider text-muted-foreground">Selected by our editors</span></div>
          <div className="news-home-headlines gap-8">{stories.slice(1, 4).map(story => <div key={story.title} id={story.topic === "Service" ? "service" : undefined}><StoryCard story={story}/></div>)}</div>

          <aside className="my-12 flex flex-col items-start justify-between gap-5 border-y bg-accent px-6 py-6"><div className="flex items-start gap-4"><Sparkles className="mt-1 size-5 shrink-0 text-primary"/><div><p className="font-serif text-2xl text-primary">Read the news. Understand the law.</p><p className="mt-1 text-sm text-muted-foreground">Go from a judgment to a researched answer with Janata Kanoon.</p></div></div><Button variant="outline" asChild><a href={`${appUrl}/?ask=${encodeURIComponent(stories[0].title)}`}>Ask Janata Kanoon about this judgment <ArrowUpRight/></a></Button></aside>
          <section id="supreme-court" className="scroll-mt-6"><SectionTitle title="Supreme Court" subtitle="From the apex court"/><div className="news-home-pairs gap-8">{stories.slice(4, 6).map(story => <StoryCard key={story.title} story={story} large/>)}</div></section>
          <section id="criminal" className="mt-14 scroll-mt-6"><SectionTitle title="Criminal law" subtitle="Liberty · Procedure · Justice" term="Criminal"/><div className="news-home-pairs gap-8"><StoryCard story={{ ...stories[0], image: "criminal" }} large/><StoryCard story={stories[1]} large/></div></section>
          <section className="mt-14"><SectionTitle title="Law in everyday life" subtitle="Beyond the courtroom" term=""/><div className="news-home-pairs gap-x-8 gap-y-12">{[stories[6], stories[7], stories[8], stories[9]].map(story => <div id={anchor(story.topic)} className="scroll-mt-6" key={story.title}><p className="mb-4 border-b pb-3 text-sm font-semibold text-primary">{story.topic}</p><StoryCard story={story} large/></div>)}</div></section>
          <section id="podcasts" className="news-home-pairs mt-14 overflow-hidden bg-sidebar text-sidebar-foreground"><img src={photo("law-books")} alt="Legal volumes in a law library" className="h-64 w-full object-cover md:h-full" loading="lazy"/><div className="p-8"><p className="flex items-center gap-2 text-xs uppercase tracking-widest"><Headphones className="size-4"/> The Janata Kanoon briefing</p><h2 className="mt-5 font-serif text-4xl leading-tight">The law, in conversation.</h2><p className="mt-4 text-sm leading-relaxed text-sidebar-foreground/80">Our upcoming audio series unpacks the reasoning behind important judgments, with context for lawyers and curious minds alike.</p><div className="mt-6"><Badge variant="secondary">New series coming soon</Badge></div></div></section>
          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-y py-7"><div><h2 className="font-serif text-2xl">Put legal insight into practice.</h2><p className="mt-2 text-sm text-muted-foreground">Research the authorities. Build your argument. Draft with confidence.</p></div><Button asChild><a href={`${appUrl}/?task=draft`}>Draft a related petition <ArrowUpRight/></a></Button></div>
        </div>
      </div>
    </main>

    <footer className="border-t bg-muted/40 px-5 py-10 md:px-12"><div className="mx-auto max-w-7xl"><div className="flex flex-wrap items-center justify-between gap-6"><a href="#top-stories" onClick={e => { e.preventDefault(); jumpTo("top-stories"); }} className="flex items-center gap-3"><Mark/><span className="text-xl font-semibold tracking-tight">Janata Kanoon <span className="font-serif text-2xl font-normal text-primary">News</span></span></a><div className="flex gap-6 text-sm text-muted-foreground"><a href={`${appUrl}/about`}>About us</a><a href="mailto:news@JanataKanoon.ai">Contact editorial</a><a href={`${appUrl}/privacy`}>Privacy</a></div></div><Separator className="my-7"/><p className="text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p><div className="mt-3 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground"><span>© 2026 Janata Kanoon. All rights reserved.</span><span>Indian law. Clearly reported.</span></div></div></footer>
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Search legal news</DialogTitle><DialogDescription>Find judgments by court, topic or provision.</DialogDescription></DialogHeader><Input autoFocus aria-label="Search judgments, courts and sections" placeholder="Search judgments, courts, sections…" value={query} onChange={e => setQuery(e.target.value)}/><div className="max-h-96 overflow-y-auto">{results.length ? results.map(s => <Button key={s.title} variant="ghost" className="mb-2 h-auto w-full justify-start whitespace-normal py-4 text-left" onClick={() => { setSearchOpen(false); setSelected(s); }}><span><span className="mb-1 block text-xs text-muted-foreground">{s.court} · {s.section}</span>{s.title}</span><ArrowRight className="ml-auto shrink-0"/></Button>) : <div className="py-10 text-center"><Search className="mx-auto mb-4 size-8 text-muted-foreground"/><p>No matching reports</p><p className="my-3 text-sm text-muted-foreground">Try a court name or a broader legal topic.</p><Button variant="outline" onClick={() => setQuery("")}>Clear search <X/></Button></div>}</div></DialogContent></Dialog>
    <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-dvh max-w-3xl overflow-y-auto">{selected && <><DialogHeader><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-primary">{selected.court} · {dateOf(selected)}</p><DialogTitle className="font-serif text-3xl font-medium leading-tight">{selected.title}</DialogTitle><DialogDescription>{selected.summary}</DialogDescription></DialogHeader><img src={photo(selected.image)} alt={`${selected.court} legal report`} className="aspect-video w-full object-cover"/><div className="flex flex-wrap items-center gap-3"><Badge variant="secondary">{selected.outcome}</Badge><span className="font-mono text-xs">{selected.section}</span></div><p className="font-serif text-xl leading-relaxed">The Court emphasised that the exercise of judicial power must be supported by reasons and a careful consideration of the record. Procedural safeguards, it observed, are essential to a fair determination of the rights of the parties.</p><p className="text-sm leading-relaxed text-muted-foreground">The ruling turns on its particular facts. The applicable statutory provisions and the evidence in each matter remain central to any assessment of its legal effect.</p><Separator/><Button asChild><a href={`${appUrl}/?ask=${encodeURIComponent(selected.title)}`}>Ask Janata Kanoon about this judgment <ArrowUpRight/></a></Button><p className="text-xs text-muted-foreground">For information only, not legal advice.</p></>}</DialogContent></Dialog>
  </div>;
}

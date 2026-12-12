import { useMemo, useState } from "react";
import { ArrowRight, Search, ArrowUpRight, Headphones, Scale } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/vakilgenius-news/components/ui/select";

type Story = { court: string; title: string; summary: string; act: string; outcome: string; image?: string; topic?: string };
const lead: Story = {
  court: "Supreme Court",
  title: "Liberty cannot wait for trial: prolonged custody weighs in favour of bail",
  summary: "The Court reiterates that the seriousness of an allegation alone cannot justify indefinite incarceration when the trial is unlikely to conclude soon.",
  act: "Art. 21 · S. 439 CrPC", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal",
};
const latest: Story[] = [
  { court: "Karnataka High Court", title: "Criminal proceedings cannot become a tool to settle a civil dispute", summary: "Court finds no ingredients of cheating in a dispute arising from an unfulfilled commercial agreement.", act: "S. 482 CrPC", outcome: "FIR Quashed", topic: "Criminal" },
  { court: "Supreme Court", title: "Cheque dishonour: a legally enforceable debt must be established", summary: "The statutory presumption remains rebuttable on a preponderance of probabilities.", act: "S. 138 NI Act", outcome: "Appeal Dismissed", topic: "Consumer" },
  { court: "Delhi High Court", title: "Public employment: reasons must accompany rejection of a representation", summary: "Authority directed to reconsider the employee’s claim through a reasoned order.", act: "Art. 226", outcome: "Petition Allowed", topic: "Service" },
];
const top: Story[] = [
  { court: "Supreme Court", title: "A fair hearing is not a formality before an adverse tax order", summary: "An effective opportunity to respond must precede a decision that creates a tax liability, the Court observes.", act: "S. 75 CGST Act", outcome: "Order Set Aside", image: "tax", topic: "Tax" },
  { court: "Bombay High Court", title: "Mutation entries do not confer ownership of immovable property", summary: "Revenue records serve a fiscal purpose; a disputed title must be determined by the competent civil court.", act: "S. 34 Specific Relief Act", outcome: "Appeal Dismissed", image: "property", topic: "Property" },
  { court: "Kerala High Court", title: "Child’s welfare must remain at the heart of custody arrangements", summary: "Access to both parents should be considered alongside the child’s education, stability and well-being.", act: "S. 17 Guardians & Wards Act", outcome: "Petition Allowed", image: "family", topic: "Family" },
];
const courtStories: Story[] = [
  { court: "Supreme Court", title: "Arbitration clause survives termination of the underlying contract", summary: "The separability principle preserves the parties’ agreement to resolve disputes through arbitration.", act: "S. 16 Arbitration Act", outcome: "Appeal Allowed" },
  { court: "Supreme Court", title: "Written grounds of arrest are a safeguard, not an empty ritual", summary: "Meaningful communication of the grounds enables an accused to challenge the deprivation of liberty.", act: "Art. 22(1)", outcome: "Petition Allowed" },
  { court: "Madras High Court", title: "Natural justice requires disclosure of material relied upon by an authority", summary: "A fresh hearing ordered after the affected party was denied access to the inspection report.", act: "Art. 226", outcome: "Order Set Aside" },
  { court: "Karnataka High Court", title: "Delay alone cannot defeat a claim without examining sufficient cause", summary: "The Court calls for a reasoned assessment of the explanation offered by the applicant.", act: "S. 5 Limitation Act", outcome: "Petition Allowed" },
];
const allStories = [lead, ...latest, ...top, ...courtStories];
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
const slug = (text: string) => text.toLowerCase().replaceAll(" ", "-");

function Mark() {
  return <svg viewBox="0 0 36 36" aria-hidden="true" className="h-10 w-10 rounded-md bg-primary text-primary-foreground"><path d="M8 10h19M8 16h12M8 22h9" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="24" cy="23" r="4.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m27.5 26.5 4 4" stroke="currentColor" strokeWidth="2" /></svg>;
}
function Metadata({ story }: { story: Story }) {
  return <div className="mt-4 flex flex-wrap items-center gap-2 text-xs"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-muted-foreground">{story.act}</span><span className="text-muted-foreground">· 12 Dec 2026</span></div>;
}
function SectionHeading({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-t-2 border-foreground pt-4"><div className="flex items-baseline gap-4"><h2 className="font-serif text-3xl font-semibold">{title}</h2>{subtitle && <span className="hidden text-xs text-muted-foreground md:inline">{subtitle}</span>}</div>{children}</div>;
}

export function BroadsheetClassic() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const results = useMemo(() => allStories.filter(s => `${s.title} ${s.court} ${s.act} ${s.topic}`.toLowerCase().includes(query.toLowerCase())), [query]);
  const courtForState: Record<string, string> = { Maharashtra: "Bombay", "Tamil Nadu": "Madras" };
  const highCourts = [...latest, ...top, ...courtStories].filter(s => s.court.includes("High Court") && (state === "All states" || s.court.includes(courtForState[state] || state)));
  const open = (story: Story) => (event: React.MouseEvent) => { event.preventDefault(); setSelected(story); };
  const storyLink = (story: Story, className = "font-serif text-2xl font-semibold leading-tight") => <a href="#read-story" onClick={open(story)} className={`${className} hover:text-primary`}>{story.title}</a>;
  const compactStory = (story: Story) => <article key={story.title}><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{story.court}</p><h3>{storyLink(story)}</h3><p className="mt-2 font-serif text-lg leading-snug text-muted-foreground">{story.summary}</p><Metadata story={story} /></article>;

  return (
    <div className="min-h-dvh bg-background font-sans text-foreground">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600;6..72,700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
      <header className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex items-center justify-between border-b border-border py-3 text-xs">
          <span className="text-muted-foreground">Saturday, 12 December 2026 <span className="mx-2">|</span> New Delhi</span>
          <div className="flex items-center gap-2"><Button variant="ghost" size="sm" asChild><a href="https://JanataKanoon.ai">Sign in</a></Button><Button size="sm" asChild><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowUpRight /></a></Button></div>
        </div>
        <div className="relative flex flex-col items-center py-7">
          <span className="absolute left-0 top-10 hidden max-w-40 text-xs leading-relaxed text-muted-foreground lg:block">Independent reporting.<br />An informed legal community.</span>
          <a href="#top-stories" className="flex items-center gap-3 text-primary" aria-label="Janata Kanoon News home"><Mark /><span className="font-serif text-4xl font-semibold tracking-tight md:text-5xl">Janata Kanoon <span className="font-normal italic">News</span></span></a>
          <p className="mt-3 text-xs uppercase tracking-widest text-muted-foreground">The law. In perspective.</p>
          <div className="absolute right-0 top-9"><Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search /></Button></div>
        </div>
        <nav aria-label="News sections" className="flex flex-wrap justify-center gap-x-6 gap-y-3 border-y border-foreground py-4 text-xs font-semibold">
          {nav.map(item => <a key={item} href={`#${slug(item)}`} className="hover:text-primary">{item}</a>)}
        </nav>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3 text-xs"><div className="flex flex-wrap gap-4"><span className="font-semibold uppercase tracking-wider text-primary">In focus</span><a href="#criminal">Bail & personal liberty</a><span className="text-muted-foreground">/</span><a href="#tax">GST & natural justice</a><span className="text-muted-foreground">/</span><a href="#high-courts">From the High Courts</a></div><span className="text-muted-foreground">Open to everyone. Always.</span></div>
      </header>

      <main className="mx-auto max-w-7xl px-6 md:px-12">
        <section id="top-stories" className="py-7">
          <div className="mb-5 flex items-center justify-between"><h2 className="text-xs font-bold uppercase tracking-widest text-primary">The front page</h2><span className="text-xs text-muted-foreground">Judgments that matter. Context that helps.</span></div>
          <div className="grid gap-6 md:grid-cols-3">
            <article className="md:col-span-2 md:border-r md:border-border md:pr-6">
              <a href="#read-story" onClick={open(lead)}><img className="h-64 w-full object-cover md:h-80" src="/__mockup/images/news/supreme-court.jpg" alt="The Supreme Court of India in New Delhi" /></a>
              <p className="mt-2 text-xs text-muted-foreground">The Supreme Court of India, New Delhi. <span className="italic">File photograph</span></p>
              <p className="mb-3 mt-5 text-xs font-semibold uppercase tracking-wider text-primary">Supreme Court <span className="mx-2 text-muted-foreground">/</span> Constitutional rights</p>
              <h1>{storyLink(lead, "font-serif text-4xl font-semibold leading-tight md:text-5xl")}</h1>
              <p className="mt-4 max-w-2xl font-serif text-xl leading-relaxed text-muted-foreground">{lead.summary}</p>
              <Metadata story={lead} />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"><span className="text-xs text-muted-foreground">By the Janata Kanoon News Desk <span className="mx-1">·</span> 5 min read</span><a href="https://JanataKanoon.ai" className="flex items-center gap-2 text-xs font-semibold text-primary">Ask Janata Kanoon about this judgment <ArrowUpRight className="h-3 w-3" /></a></div>
            </article>
            <aside><div className="mb-5 flex items-center gap-3"><span className="text-xs font-bold uppercase tracking-widest">Also making news</span><div className="h-px flex-1 bg-border" /></div><div className="space-y-6">{latest.map((story, index) => <div key={story.title}>{index > 0 && <Separator className="mb-6" />}{compactStory(story)}</div>)}</div></aside>
          </div>
          <div className="mt-8 grid gap-6 border-t border-border pt-6 md:grid-cols-3">
            {top.map((story, index) => <article key={story.title} className={index < 2 ? "md:border-r md:border-border md:pr-6" : ""}><a href="#read-story" onClick={open(story)}><img src={`/__mockup/images/news/${story.image}.jpg`} alt={`${story.topic} law reporting`} className="mb-4 aspect-video w-full object-cover" /></a>{compactStory(story)}</article>)}
          </div>
        </section>

        <section id="supreme-court" className="py-7">
          <SectionHeading title="Supreme Court" subtitle="From the highest court in the land"><a className="flex items-center gap-2 text-xs font-semibold text-primary" href="#search" onClick={e => { e.preventDefault(); setQuery("Supreme Court"); setSearchOpen(true); }}>All Supreme Court reports <ArrowRight className="h-4 w-4" /></a></SectionHeading>
          <div className="grid gap-6 md:grid-cols-3"><div className="md:border-r md:border-border md:pr-6"><img src="/__mockup/images/news/constitution.jpg" alt="Constitution and Indian legal texts" className="mb-4 aspect-video w-full object-cover" /><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">Constitution & the citizen</p><h3 className="font-serif text-2xl font-semibold">Understanding the rights behind the headlines</h3><p className="mt-2 font-serif text-lg text-muted-foreground">Read our coverage of personal liberty, fair procedure and access to justice.</p><a href="#criminal" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-primary">Explore the latest reports <ArrowRight className="h-4 w-4" /></a></div>{courtStories.slice(0, 2).map(s => <div key={s.title}>{compactStory(s)}</div>)}</div>
        </section>

        <section id="high-courts" className="py-7">
          <SectionHeading title="High Courts" subtitle="Justice across the states"><Select value={state} onValueChange={setState}><SelectTrigger className="w-44" aria-label="Filter High Courts by state"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Maharashtra", "Kerala", "Tamil Nadu"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></SectionHeading>
          <div className="grid gap-6 md:grid-cols-3">{highCourts.slice(0, 3).map(s => <div key={s.title}>{compactStory(s)}</div>)}</div>
        </section>

        <div className="my-7 flex flex-col items-start justify-between gap-6 bg-accent p-6 md:flex-row md:items-center"><div className="flex items-center gap-4"><Scale className="h-8 w-8 shrink-0 text-primary" /><div><p className="font-serif text-2xl font-semibold">From reading the law to putting it to work.</p><p className="mt-1 text-sm text-muted-foreground">Research a judgment. Understand the precedent. Start your draft.</p></div></div><Button asChild><a href="https://JanataKanoon.ai">Draft a related petition <ArrowUpRight /></a></Button></div>

        <div className="grid gap-8 py-7 md:grid-cols-2">{["Criminal", "Tax"].map(topic => <section id={slug(topic)} key={topic}><SectionHeading title={`${topic} & ${topic === "Tax" ? "Commerce" : "Justice"}`} /><div className="mb-5 flex items-start gap-4"><img src={`/__mockup/images/news/${topic === "Tax" ? "tax" : "criminal"}.jpg`} alt={`${topic} legal coverage`} className="h-24 w-32 object-cover" /><div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{topic === "Tax" ? "Taxation" : "Personal liberty"}</p><h3>{storyLink(topic === "Tax" ? top[0] : lead)}</h3></div></div>{compactStory(topic === "Tax" ? top[0] : latest[0])}</section>)}</div>
        <div className="grid gap-6 py-7 md:grid-cols-3">{["Property", "Family", "Service", "Consumer"].map(topic => <section id={slug(topic)} key={topic}><SectionHeading title={topic} />{compactStory(allStories.find(s => s.topic === topic)!)}</section>)}<section id="podcasts" className="md:col-span-2"><SectionHeading title="The legal conversation" /><div className="flex items-center gap-5 bg-muted p-6"><Headphones className="h-10 w-10 shrink-0 text-primary" /><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">Podcasts · Editorial conversations</p><h3 className="mt-2 font-serif text-2xl font-semibold">The week in court, beyond the headlines</h3><p className="mt-2 text-sm text-muted-foreground">Conversations with the legal community. New episodes coming soon.</p></div></div></section></div>
      </main>
      <footer className="mt-6 border-t border-foreground">
        <div className="mx-auto max-w-7xl px-6 py-8 md:px-12"><p className="mb-6 text-center font-serif text-lg text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p><Separator /><div className="flex flex-wrap items-center justify-between gap-6 pt-6"><div className="flex items-center gap-3"><Mark /><div><p className="font-serif text-2xl font-semibold text-primary">Janata Kanoon News</p><p className="mt-1 text-xs text-muted-foreground">A part of JanataKanoon.ai</p></div></div><nav className="flex gap-5 text-xs"><a href="#top-stories">Back to top ↑</a><a href="https://JanataKanoon.ai">Legal research & drafting ↗</a><a href="mailto:news@JanataKanoon.ai">Contact the newsroom</a></nav></div><p className="mt-7 text-xs text-muted-foreground">© 2025 Janata Kanoon. All rights reserved. Independent legal reporting for India.</p></div>
      </footer>
      <Dialog open={!!selected} onOpenChange={value => { if (!value) setSelected(null); }}><DialogContent className="max-w-2xl"><DialogHeader><DialogDescription>{selected?.court} · 12 December 2026</DialogDescription><DialogTitle>{selected?.title}</DialogTitle></DialogHeader>{selected && <><p className="font-serif text-xl leading-relaxed">{selected.summary}</p><Metadata story={selected} /><p className="text-sm text-muted-foreground">The reporting highlights the legal principle and the outcome of the proceedings. The observations must be read in the context of the facts and the relief sought; they are not a substitute for independent legal advice.</p><Separator /><Button asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button></>}</DialogContent></Dialog>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Search legal news</DialogTitle><DialogDescription>Find reports by court, subject or statutory provision.</DialogDescription></DialogHeader><Input placeholder="Search judgments, courts, sections…" aria-label="Search legal news" value={query} onChange={e => setQuery(e.target.value)} /><div className="max-h-96 space-y-5 overflow-y-auto">{results.length ? results.map(s => <div key={s.title}><p className="mb-1 text-xs text-primary">{s.court}</p><a href="#read-story" className="font-serif text-xl hover:text-primary" onClick={e => { e.preventDefault(); setSearchOpen(false); setSelected(s); }}>{s.title}</a></div>) : <div className="py-8 text-center"><Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><h3 className="font-serif text-xl">No matching reports</h3><p className="mt-2 text-sm text-muted-foreground">Try a court name or a broader legal topic.</p><Button variant="link" onClick={() => setQuery("")}>Clear search</Button></div>}</div></DialogContent></Dialog>
    </div>
  );
}

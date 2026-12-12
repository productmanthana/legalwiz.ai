import { useState } from "react";
import { ArrowRight, ArrowUpRight, Search, Scale, Headphones, BookOpen, Sparkles } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/vakilgenius-news/components/ui/select";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";

type Story = { court: string; title: string; summary: string; act: string; outcome: string; image: string; topic: string };
const stories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for trial: prolonged custody must weigh in a bail decision", summary: "The Court reiterates that the seriousness of an allegation cannot, by itself, justify indefinite incarceration when a trial is unlikely to conclude soon.", act: "Art. 21 · Constitution", outcome: "Bail Granted", image: "supreme-court", topic: "Constitutional Law" },
  { court: "Karnataka High Court", title: "A civil dispute cannot be given a criminal colour without the essential ingredients of an offence", summary: "The Court examines the allegations in the complaint before allowing a plea to quash criminal proceedings.", act: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal" },
  { court: "Supreme Court", title: "Cheque dishonour: a probable defence need not be proved beyond reasonable doubt", summary: "The statutory presumption is rebuttable on the balance of probabilities, the Court explains.", act: "S. 138 NI Act", outcome: "Appeal Allowed", image: "gavel-files", topic: "Commercial Law" },
  { court: "Delhi High Court", title: "Tax demand must follow a meaningful opportunity to respond to the notice", summary: "A fresh hearing is directed where the assessee’s explanation was not considered in the assessment order.", act: "Art. 226 · Constitution", outcome: "Petition Allowed", image: "tax", topic: "Tax" },
  { court: "Supreme Court", title: "Reasons are the bridge between the evidence and a judicial conclusion", summary: "An appellate order must engage with the material grounds raised, not merely affirm the result.", act: "Art. 136 · Constitution", outcome: "Matter Remanded", image: "constitution", topic: "Judicial Process" },
  { court: "Supreme Court", title: "Public employment: eligibility must be assessed against the notified recruitment rules", summary: "Selection conditions cannot be altered midway through the process to the prejudice of candidates.", act: "Art. 14 & 16", outcome: "Appeal Dismissed", image: "advocates", topic: "Service" },
  { court: "Bombay High Court", title: "Society cannot withhold essential services over a disputed maintenance demand", summary: "The Court distinguishes recovery of dues from a resident’s access to essential facilities.", act: "Art. 226 · Constitution", outcome: "Interim Relief", image: "property", topic: "Property" },
  { court: "Madras High Court", title: "Welfare of the child remains central to an interim custody arrangement", summary: "The Court calls for a practical visitation schedule that protects the child’s routine and education.", act: "S. 26 · Hindu Marriage Act", outcome: "Petition Allowed", image: "family", topic: "Family" },
  { court: "Consumer Commission", title: "Unexplained delay in handing over a home amounts to deficiency in service", summary: "A buyer’s contractual remedies do not displace the protections available under consumer law.", act: "Consumer Protection Act", outcome: "Complaint Allowed", image: "consumer", topic: "Consumer" },
];
const photo = (name: string) => `/__mockup/images/news/${name}.jpg`;
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");

function Mark() {
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"><svg width="29" height="29" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M6 8h17M6 14h12M6 20h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="22" cy="21" r="5" stroke="currentColor" strokeWidth="2"/><path d="m26 25 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>;
}

function StoryMeta({ story }: { story: Story }) {
  return <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>12 December 2026</span><span aria-hidden="true">·</span><span className="font-mono text-xs">{story.act}</span></div>;
}

function SectionHeading({ title, subtitle, target }: { title: string; subtitle?: string; target?: string }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-t-2 border-primary pt-5"><div><h2 id={slug(title)} className="scroll-mt-6 font-serif text-3xl font-medium tracking-tight">{title}</h2>{subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}</div>{target && <Button variant="link" size="sm" asChild><a href={target}>Explore coverage <ArrowRight /></a></Button>}</div>;
}

export function DarkMastheadPremium() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const lead = stories[0];
  const stateStories = [stories[1], stories[6], stories[7]].filter(s => state === "All states" || s.court.toLowerCase().includes(state.toLowerCase()));
  const openStory = (story: Story) => (event: React.MouseEvent<HTMLAnchorElement>) => { event.preventDefault(); setSelected(story); };
  const titleLink = (story: Story, className = "") => <a href="#judgment" onClick={openStory(story)} className={`hover:underline underline-offset-4 ${className}`}>{story.title}</a>;

  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;0,600;1,400&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
    <header className="bg-sidebar text-sidebar-foreground">
      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex items-center justify-between gap-4 border-b border-sidebar-border py-3 text-xs">
          <span>Saturday, 12 December 2026</span><span className="hidden sm:block">Independent reporting. Informed perspectives.</span><a href="https://JanataKanoon.ai" className="flex items-center gap-1">From JanataKanoon.ai <ArrowUpRight className="h-3 w-3" /></a>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-5 py-7">
          <a href="#top" className="flex items-center gap-3" aria-label="Janata Kanoon News home"><Mark /><span className="text-3xl font-semibold tracking-tight text-primary-foreground">Janata Kanoon<span className="ml-2 font-serif font-normal italic">News</span></span></a>
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search /></Button><span className="h-5 border-l border-sidebar-border" /><Button variant="ghost" asChild><a href="https://JanataKanoon.ai/login">Sign in</a></Button><Button variant="secondary" asChild><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowUpRight /></a></Button></div>
        </div>
        <nav aria-label="News sections" className="flex items-center justify-between gap-6 overflow-x-auto border-t border-sidebar-border py-4 text-xs font-medium">{nav.map(item => <a key={item} href={`#${slug(item)}`} className="shrink-0 hover:underline underline-offset-8">{item}</a>)}</nav>
      </div>
    </header>

    <main id="top">
      <section className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto max-w-7xl px-6 pb-9 pt-7 md:px-12">
          <div className="mb-5 flex items-center gap-3 text-xs uppercase tracking-widest"><span className="h-1 w-6 bg-sidebar-foreground" />The Big Story<span className="text-sidebar-foreground/60">/</span><span className="text-sidebar-foreground/80">{lead.topic}</span></div>
          <div className="grid items-center gap-8 md:grid-cols-2 md:gap-12">
            <div className="py-2">
              <div className="mb-4 text-xs font-semibold uppercase tracking-widest text-sidebar-foreground">Supreme Court</div>
              <h1 className="font-serif text-4xl font-medium leading-tight tracking-tight text-primary-foreground md:text-5xl">{titleLink(lead)}</h1>
              <p className="mt-5 max-w-xl font-serif text-lg leading-relaxed text-sidebar-foreground">{lead.summary}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs"><Badge variant="secondary">{lead.outcome}</Badge><span className="font-mono">{lead.act}</span></div>
              <div className="mt-6 flex items-center gap-4 text-xs"><span>12 December 2026</span><span>6 min read</span><a href="#judgment" onClick={openStory(lead)} className="ml-auto flex items-center gap-2 font-medium text-primary-foreground">Read the report <ArrowRight className="h-4 w-4" /></a></div>
            </div>
            <figure className="self-stretch"><img src={photo("supreme-court")} alt="The Supreme Court of India building in New Delhi" className="h-72 w-full object-cover md:h-96" /><figcaption className="mt-3 text-right text-xs text-sidebar-foreground/70">The Supreme Court of India, New Delhi</figcaption></figure>
          </div>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-sidebar-border pt-4 text-xs"><span className="flex items-center gap-2"><BookOpen className="h-4 w-4" />Read the news. Understand the law.</span><a className="flex items-center gap-2" href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowUpRight className="h-4 w-4" /></a></div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-10 md:px-12">
        <SectionHeading title="Top Stories" subtitle="The developments that matter, in perspective." />
        <div className="grid gap-7 md:grid-cols-3">
          {stories.slice(1, 4).map(story => <article key={story.title} className="flex flex-col">
            <a href="#judgment" onClick={openStory(story)} tabIndex={-1} aria-hidden="true"><img src={photo(story.image)} alt="" className="mb-5 h-44 w-full object-cover" /></a>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-primary">{story.court}</span><Badge variant="secondary">{story.outcome}</Badge></div>
            <h3 className="font-serif text-2xl font-medium leading-tight">{titleLink(story)}</h3>
            <p className="mt-3 font-serif text-base leading-relaxed text-muted-foreground">{story.summary}</p><div className="mt-auto"><StoryMeta story={story} /></div>
          </article>)}
        </div>
        <div className="my-10 grid gap-6 border-y py-6 md:grid-cols-2">
          {stories.slice(4, 6).map((story, index) => <article key={story.title} id={story.topic === "Service" ? "service" : undefined} className="flex gap-4"><span className="pt-1 font-serif text-3xl text-muted-foreground/50">0{index + 4}</span><div><span className="text-xs font-semibold uppercase tracking-wide text-primary">{story.court} / {story.topic}</span><h3 className="mt-2 font-serif text-xl font-medium leading-snug">{titleLink(story)}</h3><p className="mt-2 text-sm text-muted-foreground">{story.summary}</p><div className="mt-3 flex flex-wrap items-center gap-2"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{story.act}</span><span className="text-xs text-muted-foreground">12 Dec 2026</span></div></div></article>)}
        </div>

        <div className="grid gap-10 md:grid-cols-3">
          <section className="md:col-span-2">
            <SectionHeading title="Supreme Court" subtitle="From the nation's highest court." target="#top" />
            <div className="grid gap-7 md:grid-cols-2">{[stories[4], stories[2]].map(story => <article key={story.title}><div className="mb-3 text-xs font-semibold uppercase tracking-wide text-primary">{story.topic}</div><h3 className="font-serif text-2xl font-medium leading-tight">{titleLink(story)}</h3><p className="mt-3 font-serif text-base text-muted-foreground">{story.summary}</p><StoryMeta story={story} /><div className="mt-3"><Badge variant="secondary">{story.outcome}</Badge></div></article>)}</div>
          </section>
          <aside className="flex flex-col justify-between gap-6 bg-accent p-6 text-accent-foreground">
            <div><Sparkles className="mb-4 h-6 w-6" /><p className="text-xs font-semibold uppercase tracking-widest">Beyond the headline</p><h2 className="mt-3 font-serif text-3xl leading-tight">From a judgment<br />to your next argument.</h2><p className="mt-3 text-sm leading-relaxed">Research the law, understand the precedent and draft with confidence. All in one workspace.</p></div>
            <div><Button asChild className="w-full"><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowUpRight /></a></Button><p className="mt-3 text-center text-xs">Legal research. Thoughtfully assisted.</p></div>
          </aside>
        </div>

        <section className="mt-12">
          <div className="flex flex-wrap items-start justify-between gap-4 border-t-2 border-primary pt-5"><div><h2 id="high-courts" className="font-serif text-3xl font-medium tracking-tight">High Courts</h2><p className="mt-1 text-xs text-muted-foreground">Decisions from across the country.</p></div><Select value={state} onValueChange={setState}><SelectTrigger className="w-44" aria-label="Filter High Court by state"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Bombay", "Madras"].map(value => <SelectItem key={value} value={value}>{value === "Bombay" ? "Maharashtra" : value === "Madras" ? "Tamil Nadu" : value}</SelectItem>)}</SelectContent></Select></div>
          <div className="mt-6 grid gap-7 md:grid-cols-3">{stateStories.map(story => <article key={story.title}><span className="text-xs font-semibold uppercase tracking-wide text-primary">{story.court}</span><h3 className="mt-3 font-serif text-2xl font-medium leading-tight">{titleLink(story)}</h3><p className="mt-3 font-serif text-base text-muted-foreground">{story.summary}</p><StoryMeta story={story} /><div className="mt-3"><Badge variant="secondary">{story.outcome}</Badge></div></article>)}</div>
        </section>

        <div className="mt-12 grid gap-10 md:grid-cols-2">
          {[{ name: "Criminal", story: stories[1], image: "criminal" }, { name: "Tax", story: stories[3], image: "tax" }].map(({ name, story, image }) => <section key={name}><SectionHeading title={name} /><article className="flex gap-5"><div className="flex-1"><p className="text-xs font-semibold text-primary">{story.court}</p><h3 className="mt-2 font-serif text-2xl font-medium leading-tight">{titleLink(story)}</h3><p className="mt-2 text-sm text-muted-foreground">{story.summary}</p><StoryMeta story={story} /></div><img src={photo(image)} alt={`${name} law coverage`} className="h-32 w-28 object-cover" /></article></section>)}
        </div>
        <div className="mt-12 grid gap-7 md:grid-cols-3">
          {[stories[6], stories[7], stories[8]].map(story => <section key={story.topic}><SectionHeading title={story.topic} /><img src={photo(story.image)} alt={`${story.topic} law coverage`} className="mb-4 h-36 w-full object-cover" /><article><span className="text-xs font-semibold text-primary">{story.court}</span><h3 className="mt-2 font-serif text-2xl font-medium leading-tight">{titleLink(story)}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{story.summary}</p><StoryMeta story={story} /><div className="mt-3"><Badge variant="secondary">{story.outcome}</Badge></div></article></section>)}
        </div>

        <section id="podcasts" className="mt-12 flex flex-wrap items-center justify-between gap-6 border-y py-7">
          <div className="flex items-center gap-5"><span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-primary"><Headphones className="h-6 w-6" /></span><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">The Janata Kanoon Brief · Podcasts</p><h2 className="mt-2 font-serif text-2xl">The week in law. A clearer perspective.</h2><p className="mt-1 text-sm text-muted-foreground">Conversations on the judgments shaping India. New episodes coming soon.</p></div></div><Badge variant="secondary">Launching soon</Badge>
        </section>
        <div className="mt-8 flex items-start gap-3 text-xs leading-relaxed text-muted-foreground"><Scale className="h-4 w-4 shrink-0" /><p>Reports are written from official judgments; for information only, not legal advice. Always refer to the full judgment before relying on a legal proposition.</p></div>
      </div>
    </main>

    <footer className="border-t bg-muted">
      <div className="mx-auto max-w-7xl px-6 py-9 md:px-12"><div className="flex flex-wrap items-start justify-between gap-6"><div><a href="#top" className="font-semibold tracking-tight text-primary">Janata Kanoon <span className="font-serif font-normal italic">News</span></a><p className="mt-2 text-xs text-muted-foreground">The law, made more accessible.</p></div><div className="flex flex-wrap gap-6 text-xs text-muted-foreground"><a href="#top-stories">Latest news</a><a href="#supreme-court">Supreme Court</a><a href="#high-courts">High Courts</a><a href="https://JanataKanoon.ai">About Janata Kanoon <ArrowUpRight className="inline h-3 w-3" /></a></div></div><Separator className="my-6" /><div className="flex flex-wrap justify-between gap-3 text-xs text-muted-foreground"><span>© 2026 Janata Kanoon. All rights reserved.</span><span>Built for the Indian legal community.</span></div></div>
    </footer>

    <Dialog open={selected !== null} onOpenChange={open => { if (!open) setSelected(null); }}>
      <DialogContent className="max-h-dvh max-w-2xl overflow-y-auto">
        {selected && <><DialogHeader><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">{selected.court} / {selected.topic}</p><DialogTitle className="font-serif text-3xl leading-tight">{selected.title}</DialogTitle><DialogDescription>12 December 2026 · Legal developments</DialogDescription></DialogHeader><img src={photo(selected.image)} alt={selected.court} className="h-52 w-full object-cover" /><div className="flex flex-wrap items-center gap-3"><Badge variant="secondary">{selected.outcome}</Badge><span className="font-mono text-xs">{selected.act}</span></div><p className="font-serif text-xl leading-relaxed">{selected.summary}</p><p className="text-sm leading-relaxed text-muted-foreground">The legal principle must be read in the context of the facts and the applicable statutory framework. This editorial overview is for information only and is not legal advice.</p><Separator /><Button asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button><Button variant="outline" asChild><a href="https://JanataKanoon.ai">Draft a related petition <ArrowRight /></a></Button></>}
      </DialogContent>
    </Dialog>
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogContent className="max-h-dvh max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Search legal news</DialogTitle><DialogDescription>Find a court, legal topic or statutory provision.</DialogDescription></DialogHeader><Input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search bail, Article 21, Karnataka…" aria-label="Search legal news" /><div className="divide-y">{stories.filter(s => `${s.title} ${s.court} ${s.topic} ${s.act}`.toLowerCase().includes(query.toLowerCase())).map(story => <a key={story.title} href="#judgment" onClick={event => { openStory(story)(event); setSearchOpen(false); }} className="block py-4"><span className="text-xs text-primary">{story.court}</span><p className="mt-1 font-serif text-xl">{story.title}</p></a>)}{!stories.some(s => `${s.title} ${s.court} ${s.topic} ${s.act}`.toLowerCase().includes(query.toLowerCase())) && <div className="py-8 text-center"><Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><p className="font-serif text-xl">No matching reports</p><p className="mt-2 text-sm text-muted-foreground">Try a court name, a broader topic or another provision.</p><Button variant="link" onClick={() => setQuery("")}>Clear search</Button></div>}</div></DialogContent>
    </Dialog>
  </div>;
}

import { useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, Search, Sparkles, Headphones, Scale } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@workspace/vakilgenius-news/components/ui/tabs";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";

type Story = { court: string; title: string; summary: string; image: string; section: string; outcome: string; topic: string };
const stories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for trial: prolonged custody is a ground for bail", summary: "The Court reiterates that an accused cannot remain behind bars indefinitely when a trial is unlikely to conclude soon.", image: "supreme-court", section: "Art. 21 · Constitution", outcome: "Bail Granted", topic: "Criminal" },
  { court: "Karnataka High Court", title: "A civil dispute cannot be given the colour of a criminal offence", summary: "Allegations must disclose the ingredients of an offence, not merely a breach of contract.", image: "high-court", section: "S. 482 CrPC", outcome: "FIR Quashed", topic: "Criminal" },
  { court: "Supreme Court", title: "Tax notices must give a meaningful opportunity to respond", summary: "A reasoned hearing is essential before an adverse assessment, the Bench observes.", image: "tax", section: "S. 148A · Income-tax Act", outcome: "Petition Allowed", topic: "Tax" },
  { court: "Delhi High Court", title: "Homebuyers entitled to reasons for delayed possession", summary: "The developer must account for delays beyond the agreed timeline.", image: "property", section: "S. 18 · RERA", outcome: "Appeal Dismissed", topic: "Property" },
  { court: "Bombay High Court", title: "Child’s welfare remains central to every custody decision", summary: "Parental rights cannot override a child's stability and well-being.", image: "family", section: "S. 17 · Guardians Act", outcome: "Petition Allowed", topic: "Family" },
  { court: "Supreme Court", title: "Cheque dishonour: statutory notice must meet the legal requirements", summary: "The Bench clarifies the scope of the mandatory demand notice.", image: "gavel-files", section: "S. 138 · NI Act", outcome: "Appeal Dismissed", topic: "Criminal" },
  { court: "Madras High Court", title: "Public appointments must follow the published selection criteria", summary: "Changing the rules after selection begins undermines equal opportunity.", image: "advocates", section: "Art. 16 · Constitution", outcome: "Petition Allowed", topic: "Service" },
  { court: "Consumer Commission", title: "Unexplained rejection of an insurance claim is a deficiency in service", summary: "The insurer must communicate specific grounds supported by the policy terms.", image: "consumer", section: "S. 35 · Consumer Act", outcome: "Complaint Allowed", topic: "Consumer" },
  { court: "Kerala High Court", title: "Land records alone do not establish ownership of a property", summary: "Revenue entries serve a fiscal purpose and cannot replace proof of title.", image: "law-books", section: "Art. 226", outcome: "Petition Dismissed", topic: "Property" },
];
const photo = (name: string) => `/__mockup/images/news/${name}.jpg`;
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];

function Mark() {
  return <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><path d="M5 7h15M5 12h9M5 17h7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/><circle cx="18" cy="17" r="4" stroke="currentColor" strokeWidth="1.7"/><path d="m21 20 3 3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg></span>;
}

function Metadata({ story }: { story: Story }) {
  return <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground"><span>12 December 2026</span><span className="font-mono">{story.section}</span></div>;
}

function StoryRow({ title, eyebrow, items, onRead, children }: { title: string; eyebrow: string; items: Story[]; onRead: (s: Story) => void; children?: React.ReactNode }) {
  const rail = useRef<HTMLDivElement>(null);
  return <section id={title.replaceAll(" ", "-")} className="scroll-mt-6 border-t py-8">
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div><p className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{eyebrow}</p><h2 className="font-serif text-3xl font-medium">{title}</h2></div>
      <div className="flex flex-wrap items-center gap-3">{children}<Button variant="outline" size="icon" aria-label={`Previous ${title} stories`} onClick={() => rail.current?.scrollBy({ left: -360, behavior: "smooth" })}><ArrowLeft/></Button><Button variant="outline" size="icon" aria-label={`Next ${title} stories`} onClick={() => rail.current?.scrollBy({ left: 360, behavior: "smooth" })}><ArrowRight/></Button></div>
    </div>
    <div ref={rail} className="flex snap-x gap-5 overflow-x-auto pb-3">
      {items.map((s, i) => <article key={`${s.title}-${i}`} className="w-80 shrink-0 snap-start md:w-96">
        <a href="#read-story" onClick={e => { e.preventDefault(); onRead(s); }} className="group block">
          <div className="mb-4 overflow-hidden rounded-lg"><img loading="lazy" src={photo(s.image)} alt={s.court === "Supreme Court" ? "Supreme Court of India" : `${s.topic} legal reporting`} className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-105"/></div>
          <p className="mb-2 text-xs font-semibold text-primary">{s.court}</p><h3 className="font-serif text-2xl font-medium leading-tight group-hover:text-primary">{s.title}</h3>
        </a><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.summary}</p><Metadata story={s}/><div className="mt-3"><Badge variant="secondary">{s.outcome}</Badge></div>
      </article>)}
    </div>
  </section>;
}

export function VisualMosaic() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const [topic, setTopic] = useState("Criminal");
  const go = (label: string) => {
    if (["Property", "Family", "Service", "Consumer", "Criminal", "Tax"].includes(label)) { setTopic(label); setTimeout(() => document.getElementById("Around-the-law")?.scrollIntoView({ behavior: "smooth" }), 30); }
    else document.getElementById(label.replaceAll(" ", "-"))?.scrollIntoView({ behavior: "smooth" });
  };
  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap"/>
    <div className="bg-sidebar text-sidebar-foreground"><div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 text-xs"><span>Independent reporting. Informed perspectives.</span><span className="hidden sm:block">From the courts. For everyone.</span></div></div>
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6">
        <a href="#Top-Stories" className="flex items-center gap-3" aria-label="Janata Kanoon News home"><Mark/><span className="text-2xl font-semibold tracking-tight text-primary">Janata Kanoon<span className="ml-2 border-l pl-2 font-serif text-3xl font-medium text-foreground">News</span></span></a>
        <div className="flex items-center gap-2"><Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(!searchOpen)}><Search/></Button><Button asChild variant="ghost"><a href="https://JanataKanoon.ai">Sign in</a></Button><Button asChild><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowRight/></a></Button></div>
      </div>
      <nav aria-label="News sections" className="mx-auto flex max-w-6xl items-center justify-between gap-1 overflow-x-auto px-3 pb-2">{nav.map(n => <Button key={n} variant={n === "Top Stories" ? "secondary" : "ghost"} size="sm" onClick={() => go(n)}>{n}</Button>)}</nav>
      {searchOpen && <div className="mx-auto max-w-6xl px-5 pb-4"><Input autoFocus type="search" aria-label="Search headlines and courts" placeholder="Search headlines, courts or Acts…" value={query} onChange={e => setQuery(e.target.value)}/>{query && <div className="mt-3 grid gap-2">{stories.filter(s => `${s.title} ${s.court} ${s.section}`.toLowerCase().includes(query.toLowerCase())).map(s => <Button key={s.title} variant="outline" className="justify-start" onClick={() => setSelected(s)}>{s.title}</Button>)}{!stories.some(s => `${s.title} ${s.court} ${s.section}`.toLowerCase().includes(query.toLowerCase())) && <p className="py-4 text-sm text-muted-foreground">No reports found. Try a court name or an Act.</p>}</div>}</div>}
    </header>
    <main className="mx-auto max-w-6xl px-5">
      <section id="Top-Stories" className="pb-8 pt-7">
        <div className="mb-5 flex items-center justify-between gap-4"><div className="flex items-baseline gap-4"><h1 className="font-serif text-3xl font-medium">The legal picture</h1><span className="hidden text-sm text-muted-foreground sm:inline">What matters in law, today.</span></div><span className="text-xs text-muted-foreground">WEDNESDAY, 18 JUNE 2025</span></div>
        <div className="grid gap-5 md:grid-cols-12">
          <article className="overflow-hidden rounded-lg bg-sidebar text-sidebar-foreground md:col-span-6">
            <a href="#read-story" onClick={e => { e.preventDefault(); setSelected(stories[0]); }} className="group block"><div className="relative overflow-hidden"><img src={photo("supreme-court")} alt="The Supreme Court of India in New Delhi" className="h-64 w-full object-cover transition-transform duration-300 group-hover:scale-105"/><div className="absolute left-5 top-5"><Badge>THE BIG STORY</Badge></div></div><div className="p-6"><p className="mb-3 text-xs font-semibold uppercase tracking-widest">Supreme Court · Criminal law</p><h2 className="font-serif text-3xl font-medium leading-tight text-primary-foreground">{stories[0].title}</h2><p className="mt-3 text-sm leading-relaxed">{stories[0].summary}</p><div className="mt-5 flex flex-wrap items-center gap-3 text-xs"><Badge variant="secondary">Bail Granted</Badge><span>12 December 2026</span><span className="font-mono">Art. 21</span><ArrowRight className="ml-auto h-5 w-5"/></div></div></a>
          </article>
          {stories.slice(1, 3).map(s => <article key={s.title} className="overflow-hidden rounded-lg border md:col-span-3"><a href="#read-story" onClick={e => { e.preventDefault(); setSelected(s); }} className="group block"><div className="overflow-hidden"><img src={photo(s.image)} alt={s.topic === "Tax" ? "Tax documents and legal files" : "High Court architecture"} className="h-48 w-full object-cover transition-transform duration-300 group-hover:scale-105"/></div><div className="p-4"><p className="mb-2 text-xs font-semibold text-primary">{s.court}</p><h2 className="font-serif text-2xl font-medium leading-tight group-hover:text-primary">{s.title}</h2><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.summary}</p><Metadata story={s}/><div className="mt-4"><Badge variant="secondary">{s.outcome}</Badge></div></div></a></article>)}
          {stories.slice(3, 6).map(s => <article key={s.title} className="border-t pt-5 md:col-span-4"><a href="#read-story" onClick={e => { e.preventDefault(); setSelected(s); }} className="group flex items-start gap-4"><div className="flex-1"><p className="mb-2 text-xs font-semibold text-primary">{s.court}</p><h2 className="font-serif text-xl font-medium leading-tight group-hover:text-primary">{s.title}</h2></div><img src={photo(s.image)} alt={`${s.topic} news`} className="h-24 w-24 rounded-md object-cover"/></a><p className="mt-3 text-sm text-muted-foreground">{s.summary}</p><Metadata story={s}/><div className="mt-3"><Badge variant="secondary">{s.outcome}</Badge></div></article>)}
        </div>
      </section>
      <div className="mb-9 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-accent px-6 py-5"><div className="flex items-center gap-4"><Sparkles className="h-6 w-6 shrink-0 text-primary"/><div><p className="font-serif text-xl font-medium text-primary">From the headline to your next argument.</p><p className="mt-1 text-xs text-muted-foreground">Understand the judgment. Explore the law. Start your draft.</p></div></div><Button asChild variant="outline"><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowRight/></a></Button></div>
      <StoryRow title="Supreme Court" eyebrow="From the apex court" items={[stories[0], stories[2], stories[5], stories[6]]} onRead={setSelected}/>
      <StoryRow title="High Courts" eyebrow="Across the benches" items={state === "All states" ? [stories[1], stories[3], stories[4], stories[8]] : stories.filter(s => s.court.includes(state))} onRead={setSelected}>
        <Tabs value={state} onValueChange={setState}><TabsList>{["All states", "Karnataka", "Delhi", "Bombay"].map(s => <TabsTrigger key={s} value={s}>{s === "Bombay" ? "Maharashtra" : s}</TabsTrigger>)}</TabsList></Tabs>
      </StoryRow>
      <StoryRow title="Around the law" eyebrow="Follow what matters to you" items={[...stories.filter(s => s.topic === topic), ...stories.filter(s => s.topic !== topic)]} onRead={setSelected}>
        <Tabs value={topic} onValueChange={setTopic}><TabsList>{["Criminal", "Tax", "Property", "Family"].map(t => <TabsTrigger key={t} value={t}>{t}</TabsTrigger>)}</TabsList></Tabs>
      </StoryRow>
      <StoryRow title="Tax & business" eyebrow="The fine print" items={[stories[2], stories[7], stories[5]]} onRead={setSelected}/>
      <section id="Podcasts" className="mb-10 grid overflow-hidden rounded-lg bg-muted md:grid-cols-2"><img loading="lazy" src={photo("constitution")} alt="The Constitution and legal texts" className="h-64 w-full object-cover"/><div className="flex flex-col justify-center p-8"><div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary"><Headphones className="h-4 w-4"/>The legal briefing</div><h2 className="font-serif text-3xl font-medium">A little more context.<br/>A clearer perspective.</h2><p className="mb-4 mt-3 text-sm text-muted-foreground">Explainers on constitutional rights, criminal procedure and the decisions shaping everyday life.</p><Button variant="link" className="self-start" onClick={() => setSelected({ ...stories[0], title: "The legal briefing: why personal liberty matters", summary: "An editorial explainer on Article 21, the presumption of innocence and the role of constitutional courts in protecting personal liberty.", section: "Audio briefing · Coming soon" })}>Explore the briefing <ArrowRight/></Button></div></section>
      <div className="flex items-start gap-3 border-t py-5 text-xs leading-relaxed text-muted-foreground"><Scale className="h-4 w-4 shrink-0"/><p>Reports are written from official judgments; for information only, not legal advice. Always refer to the full text of the judgment before relying on a report.</p></div>
    </main>
    <footer className="bg-sidebar text-sidebar-foreground"><div className="mx-auto max-w-6xl px-5 py-9"><div className="flex flex-wrap items-center justify-between gap-6"><div><p className="font-serif text-2xl text-primary-foreground">Janata Kanoon News</p><p className="mt-2 text-xs">Clarity on the law. Open to everyone.</p></div><Button asChild variant="secondary"><a href="https://JanataKanoon.ai">Explore Janata Kanoon <ArrowRight/></a></Button></div><Separator className="my-6"/><div className="flex flex-wrap justify-between gap-4 text-xs"><span>© 2025 Janata Kanoon. All rights reserved.</span><div className="flex gap-5"><a href="mailto:news@JanataKanoon.ai">Contact the newsroom</a><a href="https://JanataKanoon.ai">Research & drafting</a><a href="#Top-Stories" className="flex gap-2">Back to top <ArrowDown className="h-3 w-3 rotate-180"/></a></div></div></div></footer>
    <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-dvh overflow-y-auto">{selected && <><p className="text-xs font-semibold uppercase tracking-widest text-primary">{selected.court}</p><DialogTitle>{selected.title}</DialogTitle><DialogDescription>{selected.summary}</DialogDescription><img src={photo(selected.image)} alt="Legal report illustration" className="h-48 w-full rounded-md object-cover"/><Metadata story={selected}/><p className="font-serif text-lg leading-relaxed">The Court emphasised that statutory safeguards must be applied in both letter and spirit. Each matter must be decided on its own facts, with due regard to procedural fairness and the rights of the parties.</p><Badge variant="secondary" className="justify-self-start">{selected.outcome}</Badge><Button asChild><a href="https://JanataKanoon.ai">Draft a related petition <ArrowRight/></a></Button><p className="text-xs text-muted-foreground">For information only, not legal advice.</p></>}</DialogContent></Dialog>
  </div>;
}

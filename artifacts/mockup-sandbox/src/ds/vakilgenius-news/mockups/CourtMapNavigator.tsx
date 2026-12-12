import { useState } from "react";
import { ArrowRight, ArrowUpRight, Search, MapPin, Scale, ChevronRight, Headphones, BookOpen, X } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";

type Story = { court: string; title: string; summary: string; act: string; outcome: string; image: string; topic: string };
const courts = ["Karnataka", "Delhi", "Bombay", "Madras", "Allahabad", "Kerala"];
const stories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for trial: prolonged custody weighs in favour of bail", summary: "The Court reiterates that an undertrial’s right to a speedy trial must guide bail decisions when proceedings show little progress.", act: "Art. 21 · Constitution", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal" },
  { court: "Karnataka High Court", title: "Civil dispute alone cannot sustain cheating proceedings against the accused", summary: "A dishonest intention at the inception of the transaction must be shown, the Court observes.", act: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal" },
  { court: "Delhi High Court", title: "Tax notice must explain the basis for reopening an assessment", summary: "A meaningful opportunity to respond requires disclosure of the material relied upon by the department.", act: "S. 148A · Income-tax Act", outcome: "Petition Allowed", image: "tax", topic: "Tax" },
  { court: "Bombay High Court", title: "Housing society cannot deny membership on an unsupported objection", summary: "The authority is directed to reconsider the application through a reasoned order.", act: "Art. 226", outcome: "Petition Allowed", image: "property", topic: "Property" },
  { court: "Supreme Court", title: "Cheque dishonour: statutory presumption must be tested against the entire record", summary: "A mere denial of liability is not enough; the defence must raise a probable case.", act: "S. 138 · NI Act", outcome: "Appeal Dismissed", image: "gavel-files", topic: "Consumer" },
  { court: "Madras High Court", title: "Child’s welfare, not parental preference, must guide interim custody", summary: "The Court calls for a practical visitation arrangement that protects the child’s schooling.", act: "S. 26 · Hindu Marriage Act", outcome: "Directions Issued", image: "family", topic: "Family" },
  { court: "Allahabad High Court", title: "Disciplinary finding cannot rest on material never supplied to the employee", summary: "The employer must give an effective opportunity to contest the documents relied upon.", act: "Art. 311 · Constitution", outcome: "Order Set Aside", image: "advocates", topic: "Service" },
  { court: "Kerala High Court", title: "Consumer forum must consider evidence of delay before rejecting a homebuyer’s claim", summary: "The complaint is restored for fresh consideration on the merits.", act: "Consumer Protection Act", outcome: "Appeal Allowed", image: "consumer", topic: "Consumer" },
];
const img = (name: string) => `/__mockup/images/news/${name}.jpg`;

function Mark() {
  return <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><svg viewBox="0 0 32 32" className="size-8" fill="none" aria-hidden="true"><path d="M7 9h16M7 14h11M7 19h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/><circle cx="22" cy="21" r="5" stroke="currentColor" strokeWidth="2"/><path d="m26 25 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>;
}

export function CourtMapNavigator() {
  const [court, setCourt] = useState("Karnataka");
  const [article, setArticle] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [podcastOpen, setPodcastOpen] = useState(false);
  const selected = stories.find(s => s.court === `${court} High Court`) || stories[1];
  const results = stories.filter(s => `${s.title} ${s.court} ${s.topic} ${s.act}`.toLowerCase().includes(query.toLowerCase()));
  const chooseCourt = (name: string) => { setCourt(name); };
  const navigate = (label: string) => {
    if (label === "Podcasts") { setPodcastOpen(true); return; }
    document.getElementById(label === "Top Stories" ? "top-stories" : label === "High Courts" ? "high-courts" : label === "Supreme Court" ? "supreme-court" : label.toLowerCase())?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const storyTitle = (s: Story, size = "text-2xl") => <h3 className={`font-serif font-medium leading-tight ${size}`}><a href="#read-judgment" onClick={e => { e.preventDefault(); setArticle(s); }} className="hover:text-primary">{s.title}</a></h3>;
  const metadata = (s: Story) => <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>12 December 2026</span><span>·</span><span className="font-mono">{s.act}</span></div>;
  const compact = (s: Story) => <article key={s.title} className="space-y-3"><p className="text-xs font-semibold text-primary">{s.court}</p>{storyTitle(s, "text-xl")}<p className="text-sm leading-relaxed text-muted-foreground">{s.summary}</p><Badge variant="secondary">{s.outcome}</Badge>{metadata(s)}</article>;

  return (
    <div className="min-h-screen bg-background font-sans text-foreground">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
      <div className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-2 text-xs md:px-10"><span>Independent reporting. Grounded in judgments.</span><span className="hidden md:inline">Saturday, 12 December 2026 <span className="mx-3">|</span> A JanataKanoon.ai publication</span></div>
      </div>
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6 md:px-10">
          <a href="#" className="flex items-center gap-3" aria-label="Janata Kanoon News home"><Mark/><span className="text-2xl font-semibold tracking-tight">Janata Kanoon<span className="ml-2 font-serif text-3xl font-normal text-primary">News</span></span></a>
          <p className="hidden border-l pl-5 font-serif text-base text-muted-foreground lg:block">The law, in context.<br/>Your court, in focus.</p>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search/></Button>
            <Button variant="ghost" asChild><a href="https://JanataKanoon.ai">Sign in</a></Button>
            <Button asChild><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowUpRight/></a></Button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-6 pb-2 md:px-10" aria-label="News categories">
          {["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"].map(item => <Button key={item} size="sm" variant={item === "High Courts" ? "secondary" : "ghost"} onClick={() => navigate(item)}>{item}</Button>)}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-6 md:px-10">
        <section className="mt-7 border-y bg-muted px-5 py-4" aria-label="Choose your High Court">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-3"><MapPin className="size-5 text-primary"/><div><h2 className="text-sm font-semibold">Choose your High Court</h2><p className="mt-1 text-xs text-muted-foreground">Local developments. National perspective.</p></div></div>
            <div className="flex flex-wrap gap-2">{courts.map(c => <Button key={c} size="sm" variant={c === court ? "default" : "outline"} onClick={() => chooseCourt(c)}>{c}</Button>)}</div>
          </div>
        </section>

        <section id="top-stories" className="scroll-mt-6 py-8">
          <div className="mb-5 flex items-center justify-between"><h1 className="font-serif text-3xl">The legal briefing</h1><span className="text-xs text-muted-foreground">Wednesday edition <span className="mx-2">/</span> 18.06.2025</span></div>
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
            <aside className="lg:col-span-3">
              <div className="border bg-accent p-5">
                <div className="mb-5 flex items-center gap-2 text-primary"><Scale className="size-4"/><span className="text-xs font-semibold uppercase tracking-widest">The court desk</span></div>
                <h2 className="font-serif text-2xl">Justice, closer<br/>to home.</h2>
                <p className="mb-5 mt-2 text-sm leading-relaxed text-muted-foreground">Follow the decisions shaping your practice, one court at a time.</p>
                <Separator/>
                <div className="mt-3">{courts.map((c, i) => <div key={c} className="border-b last:border-b-0"><Button variant={court === c ? "secondary" : "ghost"} className="my-1 w-full justify-between" onClick={() => chooseCourt(c)}><span>{c}</span><span className="flex items-center gap-2 font-mono text-xs">{[12, 8, 10, 6, 9, 7][i]}<ChevronRight className="size-3"/></span></Button></div>)}</div>
                <div className="mt-5 flex items-center gap-2 text-xs text-primary"><span className="size-1.5 rounded-full bg-primary"/>Updates from 6 High Courts</div>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Open to everyone.<br/>No subscription required to read.</p>
            </aside>

            <article className="lg:col-span-6">
              <div className="relative"><img src={img("supreme-court")} alt="The Supreme Court of India in New Delhi" className="aspect-video w-full object-cover"/><div className="absolute bottom-0 left-0 bg-primary px-3 py-2 text-xs font-semibold uppercase tracking-wider text-primary-foreground">Top story · Supreme Court</div></div>
              <div className="mt-5">{storyTitle(stories[0], "text-3xl md:text-4xl")}<p className="mt-3 font-serif text-lg leading-relaxed text-muted-foreground">{stories[0].summary}</p></div>
              <div className="mt-4 flex flex-wrap items-center gap-3"><Badge variant="secondary">{stories[0].outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{stories[0].act}</span></div>
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground"><span>By the News Desk · 12 December 2026</span><span>4 min read</span></div>
              <Button variant="link" className="mt-3 px-0" asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowUpRight/></a></Button>
            </article>

            <aside className="lg:col-span-3">
              <div className="mb-5 flex items-center justify-between border-b pb-3"><h2 className="text-xs font-semibold uppercase tracking-widest">Across the courts</h2><span className="size-1.5 rounded-full bg-primary"/></div>
              <div className="space-y-5">{[stories[2], stories[4], stories[5]].map((s, i) => <article className="border-b pb-5 last:border-0" key={s.title}><div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold text-primary">{s.court}</span><span className="font-mono text-xs text-muted-foreground">0{i + 1}</span></div>{storyTitle(s, "text-xl")}<p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{s.summary}</p><div className="mt-3"><Badge variant="outline">{s.outcome}</Badge></div>{metadata(s)}</article>)}</div>
            </aside>
          </div>
        </section>

        <section id="high-courts" className="scroll-mt-6 border-y py-7">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Your jurisdiction</p><h2 className="font-serif text-3xl">{court} High Court</h2></div><div className="flex items-center gap-2 text-xs text-muted-foreground"><MapPin className="size-3"/> Selected court <Button variant="link" size="sm" onClick={() => { setQuery(court); setSearchOpen(true); }}>All reports <ArrowRight/></Button></div></div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <img src={img("high-court")} alt="Indian High Court building with landscaped grounds" className="aspect-video h-full max-h-60 w-full object-cover"/>
            <div>{compact(selected)}</div>
            <div className="border-l pl-6"><p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">From the {court} desk</p><h3 className="font-serif text-2xl">Why a reasoned order matters in judicial review</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">A closer look at the duty of public authorities to explain their decisions and the remedies available under Article 226.</p><div className="mt-3 font-mono text-xs text-muted-foreground">Art. 226 · Constitution</div><Button variant="link" className="mt-3 px-0" onClick={() => setArticle({ ...selected, title: "Why a reasoned order matters in judicial review", act: "Art. 226 · Constitution" })}>Read the explainer <ArrowRight/></Button></div>
          </div>
        </section>

        <section id="supreme-court" className="scroll-mt-6 py-8">
          <div className="mb-6 flex items-center justify-between"><h2 className="font-serif text-3xl">Supreme Court</h2><Button variant="link" onClick={() => { setQuery("Supreme Court"); setSearchOpen(true); }}>All Supreme Court reports <ArrowRight/></Button></div>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-3"><div>{compact(stories[4])}</div><div>{compact({ ...stories[0], title: "Speedy trial is a constitutional promise, not an administrative aspiration", image: "constitution" })}</div><div className="bg-muted p-5"><BookOpen className="mb-4 size-5 text-primary"/><p className="text-xs font-semibold uppercase tracking-widest text-primary">The judgment, explained</p><h3 className="mt-3 font-serif text-2xl">Read beyond the headline.</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">Understand the reasoning. Find the provision. Start your next draft with Janata Kanoon.</p><Button className="mt-5" asChild><a href="https://JanataKanoon.ai">Draft a related petition <ArrowUpRight/></a></Button></div></div>
        </section>

        <section className="border-t py-8">
          <div className="mb-6 flex items-end justify-between"><div><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Beyond your jurisdiction</p><h2 className="font-serif text-3xl">From the High Courts</h2></div><span className="hidden text-sm text-muted-foreground md:block">Local decisions. Wider implications.</span></div>
          <div className="grid grid-cols-1 gap-x-7 gap-y-8 md:grid-cols-3">{courts.map(c => { const s = stories.find(v => v.court === `${c} High Court`)!; return <section key={c} className="border-t pt-4"><div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-semibold text-primary">{c}</h3><Button variant="ghost" size="icon" aria-label={`Read ${c} report`} onClick={() => setArticle(s)}><ArrowUpRight/></Button></div>{storyTitle(s, "text-2xl")}<p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.summary}</p><div className="mt-3"><Badge variant="secondary">{s.outcome}</Badge></div>{metadata(s)}</section>; })}</div>
        </section>

        <section className="border-t py-8">
          <div className="mb-6 flex items-center justify-between"><h2 className="font-serif text-3xl">Follow your field</h2><span className="text-xs text-muted-foreground">The law in practice</span></div>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-3">{["Criminal", "Tax", "Property", "Family", "Service", "Consumer"].map(topic => { const s = stories.find(v => v.topic === topic)!; return <section id={topic.toLowerCase()} key={topic} className="scroll-mt-6"><div className="mb-3 flex items-center justify-between border-t pt-3"><h3 className="text-sm font-semibold text-primary">{topic} law</h3><ArrowUpRight className="size-4 text-primary"/></div><img src={img(s.image)} alt={`${topic} law reporting`} className="mb-4 aspect-video w-full object-cover"/>{compact(s)}</section>; })}</div>
        </section>

        <section className="mb-8 flex flex-col items-start justify-between gap-5 border-y bg-accent px-6 py-6 md:flex-row md:items-center"><div className="flex items-center gap-4"><Headphones className="size-8 text-primary"/><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">The weekly brief · Podcasts</p><h2 className="mt-2 font-serif text-2xl">This week in court. In twenty minutes.</h2></div></div><Button variant="outline" onClick={() => setPodcastOpen(true)}>Explore the weekly brief <ArrowRight/></Button></section>
      </main>
      <footer className="bg-sidebar text-sidebar-foreground">
        <div className="mx-auto max-w-7xl px-6 py-9 md:px-10"><div className="flex flex-col justify-between gap-5 md:flex-row"><div><div className="font-semibold">Janata Kanoon <span className="font-serif text-xl font-normal">News</span></div><p className="mt-2 text-sm">Clear reporting. Better-informed practice.</p></div><div className="flex flex-wrap gap-4 text-xs"><a href="#top-stories">Top Stories</a><a href="#high-courts">High Courts</a><a href="https://JanataKanoon.ai">JanataKanoon.ai ↗</a><a href="mailto:news@JanataKanoon.ai">Contact the newsroom</a></div></div><p className="mt-7 border-t border-sidebar-border pt-5 text-xs leading-relaxed">Reports are written from official judgments; for information only, not legal advice.</p><p className="mt-3 text-xs">© 2025 Janata Kanoon News. All rights reserved.</p></div>
      </footer>

      <Dialog open={!!article} onOpenChange={open => { if (!open) setArticle(null); }}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>From the judgment desk</DialogTitle><DialogDescription>{article?.court} · 12 December 2026</DialogDescription></DialogHeader>{article && <><h2 className="font-serif text-3xl">{article.title}</h2><div className="flex flex-wrap items-center gap-3"><Badge variant="secondary">{article.outcome}</Badge><span className="font-mono text-xs">{article.act}</span></div><p className="font-serif text-lg leading-relaxed">{article.summary}</p><p className="text-sm leading-relaxed text-muted-foreground">The Court emphasised that each matter must be assessed on its own facts, with reasons recorded for the conclusion reached. The direction is confined to the issues considered in the proceedings.</p><p className="text-xs text-muted-foreground">For information only, not legal advice. Check the official judgment before relying on a legal proposition.</p><Button asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowUpRight/></a></Button></>}</DialogContent></Dialog>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Search the news desk</DialogTitle><DialogDescription>Find reports by court, topic or legal provision.</DialogDescription></DialogHeader><div className="flex items-center gap-2"><Search className="size-4 text-muted-foreground"/><Input aria-label="Search reports" placeholder="Try Karnataka, bail or Article 21" value={query} onChange={e => setQuery(e.target.value)}/>{query && <Button variant="ghost" size="icon" onClick={() => setQuery("")} aria-label="Clear search"><X/></Button>}</div><div className="max-h-96 space-y-4 overflow-y-auto">{results.length ? results.map(s => <div key={s.title} className="border-b pb-4"><p className="mb-2 text-xs text-primary">{s.court}</p><Button variant="link" className="h-auto whitespace-normal px-0 text-left" onClick={() => { setSearchOpen(false); setArticle(s); }}>{s.title}<ArrowRight/></Button></div>) : <div className="py-8 text-center"><Search className="mx-auto mb-3 size-6 text-muted-foreground"/><p className="font-serif text-xl">No reports found</p><p className="mt-2 text-sm text-muted-foreground">Try a court name or a broader legal topic.</p><Button variant="outline" className="mt-4" onClick={() => setQuery("")}>View all reports</Button></div>}</div></DialogContent></Dialog>
      <Dialog open={podcastOpen} onOpenChange={setPodcastOpen}><DialogContent><DialogHeader><DialogTitle>The weekly brief</DialogTitle><DialogDescription>Audio perspectives from the Janata Kanoon newsroom.</DialogDescription></DialogHeader><Headphones className="size-8 text-primary"/><h2 className="font-serif text-2xl">A new way to follow the courts.</h2><p className="text-sm leading-relaxed text-muted-foreground">Our first weekly audio briefing is in preparation. In the meantime, read the latest reports and explainers from our court desks.</p><Button onClick={() => { setPodcastOpen(false); navigate("Top Stories"); }}>Read the latest briefing <ArrowRight/></Button></DialogContent></Dialog>
    </div>
  );
}

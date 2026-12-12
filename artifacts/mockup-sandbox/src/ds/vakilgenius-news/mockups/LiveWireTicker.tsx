import { useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, AudioLines, Clock3, Search, Sparkles } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@workspace/vakilgenius-news/components/ui/select";

type Story = { court: string; title: string; summary: string; act: string; outcome: string; image: string; topic: string };

const stories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for a trial that has no end in sight: Supreme Court grants bail", summary: "Prolonged incarceration and a slow-moving trial weigh in favour of the accused, even where the allegations are serious, the Court observes.", act: "Art. 21 · S. 439 CrPC", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal" },
  { court: "Karnataka High Court", title: "Civil dispute cannot be given a criminal colour to recover a debt", summary: "Court quashes proceedings where the complaint discloses a contractual disagreement, not dishonest intent at inception.", act: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal" },
  { court: "Supreme Court", title: "Cheque dishonour: a bare denial is not enough to rebut the statutory presumption", summary: "An accused must place a probable defence on record; proof beyond reasonable doubt is not required.", act: "S. 138 NI Act", outcome: "Appeal Dismissed", image: "gavel-files", topic: "Consumer" },
  { court: "Delhi High Court", title: "GST demand cannot rest on a notice without reasons or supporting material", summary: "Tax department directed to offer a fresh hearing and disclose the basis of the proposed demand.", act: "S. 73 CGST Act", outcome: "Petition Allowed", image: "tax", topic: "Tax" },
  { court: "Bombay High Court", title: "Homebuyers cannot be left waiting indefinitely for possession", summary: "A revised completion date does not extinguish the buyer’s entitlement to seek statutory relief.", act: "S. 18 RERA", outcome: "Petition Allowed", image: "property", topic: "Property" },
  { court: "Supreme Court", title: "A reasoned order is the foundation of a fair disciplinary process", summary: "Public authorities must address the employee’s defence before imposing a major penalty.", act: "Art. 311", outcome: "Appeal Allowed", image: "advocates", topic: "Service" },
  { court: "Madras High Court", title: "Child’s welfare, not the parents’ competing claims, must guide custody", summary: "Court calls for a practical visitation arrangement that preserves the child’s relationship with both parents.", act: "S. 17 GWA", outcome: "Directions Issued", image: "family", topic: "Family" },
  { court: "Supreme Court", title: "Arrest is not a routine step merely because an offence is alleged", summary: "Investigating officers must record why arrest is necessary and consider the statutory safeguards.", act: "S. 35 BNSS", outcome: "Directions Issued", image: "criminal", topic: "Criminal" },
  { court: "Kerala High Court", title: "Input tax credit cannot be denied without considering the taxpayer’s records", summary: "The assessing authority must examine invoices and the explanation offered before passing its order.", act: "S. 16 CGST Act", outcome: "Order Set Aside", image: "tax", topic: "Tax" },
  { court: "National Consumer Commission", title: "Insurer must explain the policy exclusion relied on to reject a claim", summary: "An exclusion not clearly communicated to the policyholder cannot be invoked mechanically.", act: "Consumer Protection Act", outcome: "Complaint Allowed", image: "consumer", topic: "Consumer" },
];
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
const photo = (name: string) => `/__mockup/images/news/${name}.jpg`;

function Mark() {
  return <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"><svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><path d="M5 7h15M5 12h10M5 17h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><circle cx="17.5" cy="17" r="4" stroke="currentColor" strokeWidth="1.8" /><path d="m20.5 20 3 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></span>;
}

export function LiveWireTicker() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const [moreUpdates, setMoreUpdates] = useState(false);
  const results = stories.filter(s => `${s.title} ${s.court} ${s.topic}`.toLowerCase().includes(query.toLowerCase()));
  const openStory = (story: Story) => { setSearchOpen(false); setSelected(story); };
  const headline = (story: Story, large = false) => <h3 className={`font-serif font-medium tracking-tight ${large ? "text-4xl leading-tight" : "text-2xl leading-tight"}`}><a href="#read-report" className="hover:text-primary" onClick={e => { e.preventDefault(); openStory(story); }}>{story.title}</a></h3>;
  const meta = (s: Story) => <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><time dateTime="2025-02-21">12 Dec 2026</time><span>·</span><span className="font-mono">{s.act}</span></div>;
  const storyCard = (s: Story, image = true) => <article key={s.title} className="min-w-0">
    {image && <img src={photo(s.image)} alt={`${s.topic} legal reporting`} className="mb-4 aspect-video w-full object-cover" loading="lazy" />}
    <p className="mb-2 text-xs font-semibold text-primary">{s.court}</p>
    {headline(s)}
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.summary}</p>
    {meta(s)}
    <div className="mt-3"><Badge variant="secondary">{s.outcome}</Badge></div>
  </article>;
  const sectionTitle = (title: string, subtitle?: string) => <div className="mb-6 flex items-end justify-between gap-4 border-t-2 border-primary pt-4"><div><h2 className="font-serif text-3xl font-medium tracking-tight">{title}</h2>{subtitle && <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>}</div><a href="#top-stories" className="flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-primary">Back to top <ArrowUpRight className="h-3 w-3" /></a></div>;

  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
    <header className="border-b">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-6 md:px-10">
        <a href="#top-stories" aria-label="Janata Kanoon News home" className="flex items-center gap-3"><Mark /><span className="text-2xl font-semibold tracking-tight">Janata Kanoon<span className="ml-2 font-serif text-3xl font-normal text-primary">News</span></span></a>
        <span className="hidden border-l pl-5 text-xs leading-relaxed text-muted-foreground lg:block">Indian law.<br />Clearly reported.</span>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search /></Button>
          <div className="hidden md:block"><Button variant="ghost" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Sign in</a></Button></div>
          <Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Try Janata Kanoon free <ArrowUpRight /></a></Button>
        </div>
      </div>
      <nav aria-label="News sections" className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-6 md:px-10">
        {nav.map((item, i) => <a key={item} href={`#${slug(item)}`} className={`whitespace-nowrap border-b-2 py-3 text-xs font-semibold ${i === 0 ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-primary"}`}>{item}</a>)}
      </nav>
    </header>

    <div className="border-b bg-accent">
      <div className="mx-auto flex max-w-7xl items-center gap-5 overflow-hidden px-6 py-3 md:px-10">
        <span className="flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" /> Just in</span>
        <a href="#read-report" onClick={e => { e.preventDefault(); openStory(stories[0]); }} className="truncate text-xs text-accent-foreground">Supreme Court: prolonged pre-trial detention cannot become punishment</a>
        <span className="hidden shrink-0 border-l border-primary/20 pl-5 font-mono text-xs text-muted-foreground md:block">10:42 AM IST</span>
        <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-primary" />
      </div>
    </div>

    <main id="top-stories" className="mx-auto max-w-7xl px-6 pb-12 pt-7 md:px-10">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3 border-b pb-5">
        <div className="flex items-center gap-3"><span className="text-xs font-semibold uppercase tracking-widest">The daily legal wire</span><span className="text-xs text-muted-foreground">Saturday, 12 December 2026</span></div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="h-3 w-3" /> Last updated 10:45 AM IST</p>
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
        <aside className="order-2 md:order-1 md:border-r md:pr-7">
          <div className="mb-6 flex items-center justify-between"><h2 className="text-sm font-semibold">Latest updates</h2><Badge variant="outline">Live wire</Badge></div>
          <div className="ml-1 border-l">
            {["10:42", "10:28", "10:15", "09:56", "09:41", "09:20", ...(moreUpdates ? ["09:05", "08:50"] : [])].map((time, i) => <article key={time} className="relative pb-6 pl-5">
              <span className={`absolute -left-1 top-1 h-2 w-2 rounded-full ${i === 0 ? "bg-primary" : "bg-border"}`} />
              <time className="font-mono text-xs text-muted-foreground">{time} AM</time>
              <p className="mb-1 mt-2 text-xs font-medium text-primary">{stories[i].court}</p>
              <h3 className="font-serif text-lg font-medium leading-snug"><a href="#read-report" onClick={e => { e.preventDefault(); openStory(stories[i]); }} className="hover:text-primary">{stories[i].title}</a></h3>
            </article>)}
          </div>
          <Button variant="outline" size="sm" className="w-full" onClick={() => setMoreUpdates(!moreUpdates)}>{moreUpdates ? "Show fewer updates" : "Earlier updates"} <ArrowDown /></Button>
          <div className="mt-8 border-t pt-5"><p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">On the docket</p><h3 className="font-serif text-xl">What we’re following</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Constitution Bench hearings, bail jurisprudence and the transition to the new criminal laws.</p><p className="mt-4 font-mono text-xs text-primary">COURTS · LEGISLATION · POLICY</p></div>
        </aside>

        <div className="order-1 min-w-0 md:order-2 md:col-span-3">
          <div className="mb-5 flex items-center gap-3"><h1 className="text-sm font-semibold uppercase tracking-widest">Top stories</h1><Separator className="flex-1" /><span className="text-xs text-muted-foreground">The decisions that matter</span></div>
          <article>
            <img src={photo("supreme-court")} alt="The Supreme Court of India in New Delhi" className="h-64 w-full object-cover lg:h-72" />
            <div className="mt-5 flex flex-wrap items-center gap-3"><span className="text-xs font-semibold uppercase tracking-wider text-primary">Supreme Court</span><Badge variant="secondary">Bail Granted</Badge><span className="text-xs text-muted-foreground">LEAD REPORT</span></div>
            <div className="mt-3">{headline(stories[0], true)}</div>
            <p className="mt-3 max-w-3xl font-serif text-xl leading-relaxed text-muted-foreground">{stories[0].summary}</p>
            {meta(stories[0])}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b pb-6"><span className="text-xs text-muted-foreground">By the Janata Kanoon News Desk · 4 min read</span><Button variant="link" size="sm" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer"><Sparkles /> Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button></div>
          </article>
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {stories.slice(1, 4).map(s => storyCard(s))}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 border-t pt-6 md:grid-cols-2">{stories.slice(4, 6).map(s => storyCard(s, false))}</div>
        </div>
      </div>

      <div className="my-10 flex flex-col items-start justify-between gap-5 bg-accent p-6 md:flex-row md:items-center">
        <div className="flex items-start gap-4"><Sparkles className="mt-1 h-5 w-5 shrink-0 text-primary" /><div><p className="font-serif text-2xl font-medium">From reading a judgment to building your argument.</p><p className="mt-1 text-sm text-muted-foreground">Research the law. Find connected cases. Draft with Janata Kanoon.</p></div></div>
        <Button variant="outline" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Draft a related petition <ArrowUpRight /></a></Button>
      </div>

      <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
        <section id="supreme-court" className="scroll-mt-6">
          {sectionTitle("Supreme Court", "From the highest court")}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">{[stories[7], stories[5]].map(s => storyCard(s))}</div>
        </section>
        <section id="high-courts" className="scroll-mt-6">
          {sectionTitle("High Courts", "Across the benches")}
          <div className="mb-5 flex items-center justify-between gap-4"><span className="text-xs text-muted-foreground">Reports by jurisdiction</span><Select value={state} onValueChange={setState}><SelectTrigger className="w-44" aria-label="Filter by state"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Maharashtra", "Tamil Nadu", "Kerala"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-5">{stories.filter(s => s.court.includes("High Court") && (state === "All states" || s.court.includes(({ Maharashtra: "Bombay", "Tamil Nadu": "Madras" } as Record<string, string>)[state] || state))).slice(0, 3).map(s => <article key={s.title} className="border-b pb-5"><p className="mb-2 text-xs font-semibold text-primary">{s.court}</p>{headline(s)}<p className="mt-2 text-sm text-muted-foreground">{s.summary}</p>{meta(s)}<div className="mt-2"><Badge variant="secondary">{s.outcome}</Badge></div></article>)}</div>
        </section>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 md:grid-cols-2">
        {["Criminal", "Tax"].map(topic => <section key={topic} id={slug(topic)} className="scroll-mt-6">{sectionTitle(topic === "Criminal" ? "Criminal law" : "Tax & business")}<div className="grid grid-cols-1 gap-6 md:grid-cols-2">{stories.filter(s => s.topic === topic).slice(topic === "Criminal" ? 1 : 0, topic === "Criminal" ? 3 : 2).map(s => storyCard(s))}</div></section>)}
      </div>
      <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-4">{["Property", "Family", "Service", "Consumer"].map(topic => <section key={topic} id={slug(topic)} className="scroll-mt-6"><div className="mb-5 border-t-2 border-primary pt-4"><h2 className="font-serif text-2xl font-medium">{topic}</h2></div>{storyCard(stories.find(s => s.topic === topic && (topic !== "Consumer" || s.court.includes("Commission")))!)}</section>)}</div>

      <section id="podcasts" className="mt-10 flex flex-col items-start justify-between gap-6 border-y py-7 md:flex-row md:items-center">
        <div className="flex items-center gap-5"><div className="flex h-16 w-16 shrink-0 items-center justify-center bg-sidebar text-sidebar-foreground"><AudioLines className="h-8 w-8" /></div><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">The legal brief · Podcasts</p><h2 className="mt-1 font-serif text-2xl">The week in court, beyond the headlines.</h2><p className="mt-1 text-sm text-muted-foreground">Conversations on the decisions shaping Indian law.</p></div></div>
        <Badge variant="outline">New episodes coming soon</Badge>
      </section>
      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p>
    </main>

    <footer className="border-t bg-muted">
      <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-6 py-8 md:flex-row md:items-center md:px-10"><div><a href="#top-stories" className="text-xl font-semibold tracking-tight">Janata Kanoon <span className="font-serif font-normal text-primary">News</span></a><p className="mt-2 text-xs text-muted-foreground">Independent reporting. Informed perspectives. Open to everyone.</p></div><div className="flex flex-wrap items-center gap-5 text-xs text-muted-foreground"><a href="mailto:news@JanataKanoon.ai">Contact the newsroom</a><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">About Janata Kanoon <ArrowUpRight className="inline h-3 w-3" /></a><span>© 2025 Janata Kanoon</span></div></div>
    </footer>

    <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent><DialogHeader><DialogTitle>Search the legal wire</DialogTitle><DialogDescription>Find reports by court, topic or keyword.</DialogDescription></DialogHeader><Input placeholder="Search judgments, courts, topics…" aria-label="Search judgments" value={query} onChange={e => setQuery(e.target.value)} /><div className="max-h-96 space-y-4 overflow-y-auto">{results.length ? results.map(s => <div key={s.title} className="border-b pb-3"><p className="mb-1 text-xs text-primary">{s.court}</p><a href="#read-report" onClick={e => { e.preventDefault(); openStory(s); }} className="font-serif text-lg hover:text-primary">{s.title}</a></div>) : <div className="py-8 text-center"><Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><p className="font-serif text-xl">No matching reports</p><p className="mt-2 text-sm text-muted-foreground">Try a court name or a broader legal topic.</p><Button variant="link" onClick={() => setQuery("")}>Clear search</Button></div>}</div></DialogContent></Dialog>
    <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent>{selected && <><DialogHeader><DialogTitle>{selected.title}</DialogTitle><DialogDescription>{selected.court} · 12 December 2026 · News Desk</DialogDescription></DialogHeader><img src={photo(selected.image)} alt={selected.court} className="h-44 w-full object-cover" /><p className="font-serif text-xl">{selected.summary}</p><div className="flex flex-wrap items-center gap-3"><Badge variant="secondary">{selected.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{selected.act}</span></div><p className="text-sm leading-relaxed text-muted-foreground">The Court emphasised that the applicable statutory safeguards must be assessed against the facts of each case. The decision turns on the material placed before the bench and should be read in that context.</p><Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer"><Sparkles /> Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button><p className="text-xs text-muted-foreground">For information only. This report is not legal advice.</p></>}</DialogContent></Dialog>
  </div>;
}

import { useState } from "react";
import { ArrowDown, ArrowRight, BookOpen, ChevronRight, Headphones, Scale, Search, Sparkles } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Card, CardContent } from "@workspace/vakilgenius-news/components/ui/card";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@workspace/vakilgenius-news/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@workspace/vakilgenius-news/components/ui/select";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";

type Story = { court: string; bench: string; title: string; intro: string; act: string; outcome: string; image: string; topic: string };
const stories: Story[] = [
  { court: "Supreme Court", bench: "Two-judge bench", title: "Liberty cannot wait for trial: prolonged custody weighs in favour of bail", intro: "The Court reiterates that the gravity of an allegation alone cannot justify indefinite pre-trial detention.", act: "Art. 21 · Constitution", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal" },
  { court: "Supreme Court", bench: "Two-judge bench", title: "Cheque dishonour: a demand notice must identify the legally enforceable debt", intro: "Courts must examine the foundational requirements before drawing a statutory presumption against the accused.", act: "S. 138 · NI Act", outcome: "Appeal Allowed", image: "gavel-files", topic: "Commercial" },
  { court: "Supreme Court", bench: "Three-judge bench", title: "Public recruitment rules cannot change after the selection process begins", intro: "Equal opportunity requires recruiting authorities to adhere to the criteria notified to candidates.", act: "Art. 16 · Constitution", outcome: "Appeal Dismissed", image: "constitution", topic: "Service" },
  { court: "Supreme Court", bench: "Two-judge bench", title: "Consumer fora can examine a homebuyer's claim despite an arbitration clause", intro: "An agreement to arbitrate does not, by itself, exclude the statutory remedy available to a consumer.", act: "S. 100 · CP Act", outcome: "Petition Allowed", image: "consumer", topic: "Consumer" },
  { court: "Karnataka High Court", bench: "Single-judge bench · Bengaluru", title: "A civil dispute cannot be given a criminal colour without ingredients of an offence", intro: "The Court quashes proceedings where the complaint disclosed a contractual dispute rather than dishonest intent.", act: "S. 482 · CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal" },
  { court: "Delhi High Court", bench: "Division bench · New Delhi", title: "Tax notices must give the assessee a meaningful opportunity to respond", intro: "An assessment order passed without considering the reply is remitted for fresh consideration.", act: "S. 148A · IT Act", outcome: "Order Set Aside", image: "tax", topic: "Tax" },
  { court: "Bombay High Court", bench: "Single-judge bench · Mumbai", title: "Mutation entries alone do not confer ownership over immovable property", intro: "Revenue records serve a fiscal purpose; title must be established through legally admissible evidence.", act: "S. 34 · Specific Relief Act", outcome: "Appeal Dismissed", image: "property", topic: "Property" },
  { court: "Income Tax Appellate Tribunal", bench: "Division bench · Mumbai", title: "Disallowance cannot rest solely on a mismatch in third-party information", intro: "The assessing officer must examine supporting records and afford an opportunity to reconcile the difference.", act: "S. 37 · IT Act", outcome: "Appeal Allowed", image: "tax", topic: "Tax" },
  { court: "Delhi High Court", bench: "Division bench · New Delhi", title: "Child's welfare must guide interim custody, not competing parental claims", intro: "A structured visitation arrangement must preserve the child's routine and emotional well-being.", act: "S. 26 · Hindu Marriage Act", outcome: "Petition Disposed", image: "family", topic: "Family" },
];
const photo = (name: string) => `/__mockup/images/news/${name}.jpg`;

export function CourtDeskGrid() {
  const [query, setQuery] = useState("");
  const [courtTab, setCourtTab] = useState("Supreme Court");
  const [state, setState] = useState("All states");
  const [selected, setSelected] = useState<Story | null>(null);
  const [podcast, setPodcast] = useState(false);
  const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
  const lead = stories[0];
  const openTopic = (name: string) => {
    if (name === "Podcasts") { setPodcast(true); return; }
    if (name === "Top Stories") { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (["Supreme Court", "High Courts"].includes(name)) {
      setCourtTab(name); setQuery("");
    } else { setCourtTab("Topics"); setQuery(name); }
    document.getElementById("court-desk")?.scrollIntoView({ behavior: "smooth" });
  };
  function StoryCard({ story, compact = false }: { story: Story; compact?: boolean }) {
    return <Card className="h-full overflow-hidden">
      {!compact && <a href="#judgment" className="block w-full" onClick={e => { e.preventDefault(); setSelected(story); }} aria-label={`Read: ${story.title}`} tabIndex={-1}>
        <img src={photo(story.image)} alt={`${story.court} report`} className="h-36 w-full object-cover" />
      </a>}
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2"><Badge variant="outline">{story.court === "Income Tax Appellate Tribunal" ? "ITAT" : story.court}</Badge><span className="text-xs text-muted-foreground">12 Dec 2026</span></div>
        <p className="text-xs text-muted-foreground">{story.bench}</p>
        <h3 className="font-serif text-2xl font-medium leading-tight"><a href="#judgment" onClick={e => { e.preventDefault(); setSelected(story); }} className="hover:text-primary">{story.title}</a></h3>
        <p className="text-sm leading-relaxed text-muted-foreground">{story.intro}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{story.act}</span></div>
      </CardContent>
    </Card>;
  }
  const filtered = stories.filter(s => query ? `${s.title} ${s.court} ${s.topic}`.toLowerCase().includes(query.toLowerCase()) : courtTab === "Supreme Court" ? s.court === "Supreme Court" && s !== lead : courtTab === "High Courts" ? s.court.includes("High Court") : courtTab === "Tribunals" ? s.court.includes("Tribunal") : true);
  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
    <div className="bg-sidebar text-sidebar-foreground">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-2 text-xs md:px-10">
        <span>Independent reporting. Informed legal minds.</span><span className="hidden sm:block">From the makers of JanataKanoon.ai <span className="mx-2 opacity-50">/</span> Saturday, 12 December 2026</span>
      </div>
    </div>
    <header className="border-b">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-6 md:px-10">
        <a href="#" className="flex items-center gap-3" aria-label="Janata Kanoon News home">
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary text-primary-foreground"><svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M6 8h18M6 14h12M6 20h9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/><circle cx="23" cy="21" r="4.5" stroke="currentColor" strokeWidth="2"/><path d="m26.5 24.5 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></span>
          <div><span className="text-2xl font-semibold tracking-tight text-primary">Janata Kanoon <span className="font-serif text-3xl font-medium">News</span></span><p className="mt-1 text-xs text-muted-foreground">THE LAW. CLEARLY REPORTED.</p></div>
        </a>
        <div className="flex items-center gap-2"><Button variant="ghost" asChild><a href="https://JanataKanoon.ai">Sign in</a></Button><Button asChild><a href="https://JanataKanoon.ai">Try Janata Kanoon free <ArrowRight /></a></Button></div>
      </div>
      <nav className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-6 pb-3 md:px-10" aria-label="News sections">
        {nav.map(n => <Button key={n} size="sm" variant="ghost" onClick={() => openTopic(n)}>{n}</Button>)}
        <Button variant="ghost" size="icon" className="ml-auto shrink-0" aria-label="Search news" onClick={() => { document.getElementById("news-search")?.focus(); document.getElementById("court-desk")?.scrollIntoView({ behavior: "smooth" }); }}><Search /></Button>
      </nav>
    </header>
    <main className="mx-auto max-w-7xl px-6 py-7 md:px-10">
      <div className="mb-5 flex items-center justify-between"><div className="flex items-center gap-3"><span className="h-2 w-2 rounded-full bg-primary" /><span className="text-xs font-semibold uppercase tracking-widest text-primary">The daily court briefing</span></div><span className="text-xs text-muted-foreground">Judgments. Context. What matters.</span></div>
      <section className="grid overflow-hidden rounded-xl border md:grid-cols-5">
        <div className="flex flex-col justify-center gap-4 p-6 md:col-span-3 md:p-7">
          <div className="flex items-center gap-3"><Badge>Lead story</Badge><span className="text-xs text-muted-foreground">SUPREME COURT · CRIMINAL LAW</span></div>
          <h1 className="max-w-2xl font-serif text-3xl font-medium leading-tight md:text-4xl"><a href="#judgment" onClick={e => { e.preventDefault(); setSelected(lead); }}>{lead.title}</a></h1>
          <p className="max-w-xl font-serif text-lg leading-relaxed text-muted-foreground">{lead.intro}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs"><span>{lead.bench}</span><span className="text-muted-foreground">12 Dec 2026</span><Badge variant="secondary">{lead.outcome}</Badge><span className="font-mono text-muted-foreground">{lead.act}</span></div>
          <div className="flex items-center gap-5"><Button variant="link" className="px-0" onClick={() => setSelected(lead)}>Read the report <ArrowRight /></Button><span className="text-xs text-muted-foreground">4 min read</span></div>
        </div>
        <div className="relative min-h-64 md:col-span-2 md:min-h-0"><img src={photo("supreme-court")} alt="The dome and facade of the Supreme Court of India" className="absolute inset-0 h-full w-full object-cover" /><span className="absolute bottom-3 left-3 rounded-md bg-background px-3 py-1 text-xs text-muted-foreground">Supreme Court of India · New Delhi</span></div>
      </section>
      <div className="my-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent px-5 py-3 text-accent-foreground"><div className="flex items-center gap-3"><Sparkles className="h-4 w-4" /><p className="text-sm"><span className="font-semibold">From a judgment to your next step.</span> Research the law behind the news.</p></div><Button variant="link" size="sm" asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ArrowRight /></a></Button></div>
      <section id="court-desk" className="scroll-mt-5 pt-5">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Follow the courts</p><h2 className="font-serif text-3xl font-medium">The court desk</h2></div><div className="relative w-full md:w-72"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="news-search" className="pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search judgments, courts, topics…" /></div></div>
        <Tabs value={courtTab} onValueChange={v => { setCourtTab(v); setQuery(""); }}>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4"><TabsList>{["Supreme Court", "High Courts", "Tribunals", "Topics"].map(t => <TabsTrigger key={t} value={t}>{t}</TabsTrigger>)}</TabsList><span className="flex items-center gap-2 text-xs text-muted-foreground">Latest first <ArrowDown className="h-3 w-3" /></span></div>
          {["Supreme Court", "High Courts", "Tribunals", "Topics"].map(t => <TabsContent key={t} value={t}><div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-semibold">{query ? `Results for “${query}”` : `Latest from ${t === "Topics" ? "every practice area" : t === "Supreme Court" ? "the Supreme Court" : t}`}</h3><span className="text-xs text-muted-foreground">{filtered.length} reports</span></div><div className="grid gap-5 md:grid-cols-3">{filtered.map(s => <StoryCard key={s.title} story={s} />)}</div>{filtered.length === 0 && <div className="rounded-lg border p-10 text-center"><Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" /><h3 className="font-serif text-2xl">No matching reports</h3><p className="my-3 text-sm text-muted-foreground">Try a court name or a broader legal topic.</p><Button variant="outline" onClick={() => setQuery("")}>Clear search</Button></div>}</TabsContent>)}
        </Tabs>
      </section>
      <section id="high-courts" className="mt-10 border-t pt-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><div className="flex items-baseline gap-4"><h2 className="font-serif text-3xl font-medium">High Courts</h2><span className="hidden text-xs text-muted-foreground sm:block">From benches across India</span></div><Select value={state} onValueChange={setState}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Maharashtra"].map(s => <SelectItem value={s} key={s}>{s}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid gap-5 md:grid-cols-3">{stories.slice(4, 7).filter(s => state === "All states" || s.court.includes(state === "Maharashtra" ? "Bombay" : state)).map(s => <StoryCard key={s.title} story={s} compact />)}</div>
      </section>
      <section className="mt-10 grid gap-8 border-t pt-7 md:grid-cols-2">
        {[{ title: "Tax & commercial", desc: "Assessments, compliance and business disputes", image: "tax", items: [stories[5], stories[7]] }, { title: "Property & family", desc: "Rights at home, in court and beyond", image: "property", items: [stories[6], stories[8]] }].map(topic => <div key={topic.title}><div className="mb-4 flex items-center justify-between"><h2 className="font-serif text-3xl font-medium">{topic.title}</h2><BookOpen className="h-5 w-5 text-muted-foreground" /></div><div className="mb-5 flex items-center gap-4"><img src={photo(topic.image)} alt={topic.title} className="h-20 w-28 rounded-md object-cover" /><p className="font-serif text-lg text-muted-foreground">{topic.desc}</p></div><div className="space-y-4">{topic.items.map(s => <div key={s.title} className="border-t pt-4"><div className="mb-2 flex flex-wrap items-center gap-2"><Badge variant="outline">{s.court.includes("Tribunal") ? "ITAT · Mumbai" : s.court}</Badge><span className="text-xs text-muted-foreground">12 Dec · {s.bench.split(" · ")[0]}</span></div><h3 className="mb-2 font-serif text-xl font-medium leading-tight"><a href="#judgment" onClick={e => { e.preventDefault(); setSelected(s); }}>{s.title}</a></h3><p className="mb-3 text-sm text-muted-foreground">{s.intro}</p><div className="flex flex-wrap items-center gap-3"><Badge variant="secondary">{s.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{s.act}</span></div></div>)}</div></div>)}
      </section>
      <section className="my-9 flex flex-wrap items-center justify-between gap-5 rounded-xl bg-sidebar p-6 text-sidebar-foreground"><div className="flex items-center gap-4"><Scale className="h-8 w-8" /><div><h2 className="font-serif text-2xl">Read the news. Research the law.</h2><p className="mt-1 text-sm opacity-80">Find connected judgments and build your next argument with Janata Kanoon.</p></div></div><Button variant="secondary" asChild><a href="https://JanataKanoon.ai">Draft a related petition <ArrowRight /></a></Button></section>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p>
    </main>
    <footer className="mt-5 border-t bg-muted"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-6 py-7 md:px-10"><div><p className="font-semibold text-primary">Janata Kanoon <span className="font-serif text-xl">News</span></p><p className="mt-1 text-xs text-muted-foreground">A clearer view of Indian law. Open to everyone.</p></div><div className="text-right text-xs text-muted-foreground"><p>Supreme Court · High Courts · Tribunals · Legal affairs</p><p className="mt-2">© 2025 Janata Kanoon. All rights reserved.</p></div></div></footer>
    <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-dvh overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogDescription>{selected?.court} · {selected?.bench} · 12 December 2026</DialogDescription><DialogTitle><span className="font-serif text-3xl font-medium">{selected?.title}</span></DialogTitle></DialogHeader><img src={photo(selected?.image || "courtroom")} alt="Court report" className="h-48 w-full rounded-lg object-cover" /><div className="flex gap-3"><Badge variant="secondary">{selected?.outcome}</Badge><span className="font-mono text-xs">{selected?.act}</span></div><p className="font-serif text-xl">{selected?.intro}</p><Separator /><h3 className="font-semibold">The legal position</h3><p className="text-sm leading-relaxed text-muted-foreground">The decision turns on the statutory safeguards applicable to the proceedings. The Court emphasised that judicial discretion must be exercised on the record, with reasons addressing the material placed before it. The ruling must be read in the context of its facts; it is not a substitute for advice on a particular case.</p><Button asChild><a href="https://JanataKanoon.ai">Ask Janata Kanoon about this judgment <ChevronRight /></a></Button><p className="text-xs text-muted-foreground">For information only, not legal advice.</p></DialogContent></Dialog>
    <Dialog open={podcast} onOpenChange={setPodcast}><DialogContent><DialogHeader><DialogTitle>The Court Desk, in brief</DialogTitle><DialogDescription>Audio briefings on the legal questions that matter.</DialogDescription></DialogHeader><Headphones className="my-3 h-8 w-8 text-primary" /><h3 className="font-serif text-2xl">Why personal liberty remains at the heart of bail law</h3><p className="text-sm text-muted-foreground">Our audio desk is preparing this briefing. Read the latest Supreme Court report in the meantime.</p><Button onClick={() => { setPodcast(false); setSelected(lead); }}>Read the report <ArrowRight /></Button></DialogContent></Dialog>
  </div>;
}

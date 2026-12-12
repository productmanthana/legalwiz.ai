import { useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, Check, Clock3, Mail, Search, ShieldCheck } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@workspace/vakilgenius-news/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/vakilgenius-news/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";

type Story = { court: string; title: string; summary: string; law: string; outcome: string; image: string; topic: string };
const stories: Story[] = [
  { court: "Supreme Court", title: "Bail cannot become a punishment before trial, Supreme Court reiterates", summary: "Prolonged custody and a trial unlikely to conclude soon weigh in favour of liberty, the Court observes.", law: "Art. 21 · S. 439 CrPC", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal" },
  { court: "Karnataka High Court", title: "Civil disputes cannot be given a criminal colour to recover money", summary: "A breach of contract, without dishonest intention at inception, does not establish cheating.", law: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal" },
  { court: "Supreme Court", title: "Cheque dishonour: a legally enforceable debt must be established", summary: "The statutory presumption remains rebuttable on a preponderance of probabilities.", law: "S. 138 NI Act", outcome: "Appeal Dismissed", image: "gavel-files", topic: "Consumer" },
  { court: "Delhi High Court", title: "Tax notices must give the assessee a meaningful opportunity to respond", summary: "An order passed without considering a timely reply is set aside for fresh adjudication.", law: "S. 148A IT Act", outcome: "Petition Allowed", image: "tax", topic: "Tax" },
  { court: "Bombay High Court", title: "Mutation entries alone do not confer title to immovable property", summary: "Revenue records serve fiscal purposes and cannot substitute a valid conveyance.", law: "S. 54 TP Act", outcome: "Appeal Dismissed", image: "property", topic: "Property" },
  { court: "Supreme Court", title: "Maintenance must reflect the needs of the child and the means of both parents", summary: "Courts should consider education, healthcare and reasonable living expenses when fixing support.", law: "S. 125 CrPC", outcome: "Petition Allowed", image: "family", topic: "Family" },
  { court: "Madras High Court", title: "A disciplinary order must explain why the employee’s defence was rejected", summary: "A reasoned decision is essential to a fair departmental inquiry.", law: "Art. 226", outcome: "Order Set Aside", image: "advocates", topic: "Service" },
  { court: "Consumer Commission", title: "Homebuyer entitled to refund when possession is delayed beyond the agreed date", summary: "A buyer cannot be compelled to wait indefinitely for completion of a housing project.", law: "S. 35 CP Act", outcome: "Complaint Allowed", image: "consumer", topic: "Consumer" },
];
const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
const image = (name: string) => `/__mockup/images/news/${name}.jpg`;

function Wordmark() {
  return <span className="flex items-center gap-2 text-primary">
    <svg viewBox="0 0 36 36" className="h-9 w-9" aria-hidden="true"><rect width="36" height="36" rx="8" fill="currentColor" /><g className="text-primary-foreground" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"><path d="M9 11h17M9 17h10M9 23h7" /><circle cx="24" cy="23" r="4" /><path d="m27 26 3 3" /></g></svg>
    <span className="text-2xl font-semibold tracking-tight">Janata Kanoon<span className="ml-2 font-serif text-2xl font-normal">News</span></span>
  </span>;
}
function Meta({ story }: { story: Story }) {
  return <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><time dateTime="2026-12-12">12 Dec 2026</time><span>·</span><span className="font-mono">{story.law}</span><Badge variant="secondary">{story.outcome}</Badge></div>;
}

export function DailyBriefingDigest() {
  const [selected, setSelected] = useState<Story | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const [channel, setChannel] = useState("email");
  const [contact, setContact] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const jump = (name: string) => document.getElementById(name)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const compact = (story: Story) => <article key={story.title} className="border-b border-border py-5">
    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{story.court}</p>
    <a href="#read-story" onClick={e => { e.preventDefault(); setSelected(story); }} className="font-serif text-2xl font-medium leading-tight hover:text-primary">{story.title}</a>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{story.summary}</p><Meta story={story} />
  </article>;

  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
    <div className="bg-sidebar text-sidebar-foreground"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-2 text-xs md:px-0"><span>Clarity on the law. Every day.</span><span className="flex items-center gap-2"><BookOpen className="h-3 w-3" /> Independent reporting. Open to everyone.</span></div></div>
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 md:px-0">
        <a href="#" aria-label="Janata Kanoon News home"><Wordmark /></a>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search /></Button>
          <span className="mx-2 hidden h-5 border-l border-border md:block" />
          <Button variant="ghost" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Sign in</a></Button>
          <Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Try Janata Kanoon free <ArrowUpRight /></a></Button>
        </div>
      </div>
      <nav aria-label="News categories" className="mx-auto flex max-w-6xl gap-6 overflow-x-auto px-5 pb-4 md:px-0">{nav.map(n => <a className={`shrink-0 text-xs ${n === "Top Stories" ? "font-semibold text-primary" : "text-muted-foreground"} hover:text-primary`} href={`#${n.replaceAll(" ", "-")}`} onClick={e => { e.preventDefault(); jump(n); }} key={n}>{n}</a>)}</nav>
    </header>
    <main className="mx-auto max-w-6xl px-5 md:px-0">
      <section className="flex flex-col justify-between gap-6 border-b border-border py-10 md:flex-row md:items-end" id="Top Stories">
        <div><p className="mb-4 text-xs font-semibold uppercase tracking-widest text-primary">The daily briefing · Edition 286</p><h1 className="font-serif text-5xl font-medium tracking-tight md:text-6xl">Today’s legal briefing.</h1><p className="mt-4 text-base text-muted-foreground">The judgments that matter. The context you need. All in one place.</p></div>
        <div className="shrink-0 md:pb-1 md:text-right"><p className="text-sm font-medium">Saturday, 12 December 2026</p><p className="mt-2 text-xs text-muted-foreground"><span className="text-primary">24 judgments today</span> <span className="mx-2">—</span> Updated at 9:00 AM IST</p></div>
      </section>
      <section className="py-7">
        <div className="mb-6 flex items-center justify-between"><h2 className="font-serif text-2xl font-medium">Top 5 judgments you should know</h2><span className="hidden items-center gap-2 text-xs text-muted-foreground md:flex"><Clock3 className="h-3.5 w-3.5" /> Your morning, made simpler</span></div>
        <div className="grid gap-8 md:grid-cols-2">
          <article className="md:border-r md:border-border md:pr-8">
            <div className="relative"><img src={image("supreme-court")} alt="The Supreme Court of India in New Delhi" className="h-60 w-full object-cover" /><span className="absolute bottom-0 left-0 bg-primary px-4 py-2 font-serif text-3xl text-primary-foreground">01</span></div>
            <p className="mb-3 mt-5 text-xs font-semibold uppercase tracking-wider text-primary">Supreme Court <span className="mx-2 text-muted-foreground">/</span> Liberty & bail</p>
            <a href="#read-story" onClick={e => { e.preventDefault(); setSelected(stories[0]); }} className="font-serif text-4xl font-medium leading-tight tracking-tight hover:text-primary">{stories[0].title}</a>
            <p className="mt-3 font-serif text-lg leading-relaxed text-muted-foreground">{stories[0].summary}</p><Meta story={stories[0]} />
            <div className="mt-5 flex items-start gap-3 border-t border-border pt-4"><span className="mt-1 text-primary"><BookOpen className="h-4 w-4" /></span><p className="text-sm leading-relaxed"><span className="font-semibold">The takeaway:</span> Personal liberty cannot be made to wait indefinitely for the trial to begin.</p></div>
            <Button variant="link" className="mt-3 px-0" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button>
          </article>
          <div>{stories.slice(1, 5).map((s, i) => <article key={s.title} className={`flex gap-5 ${i ? "border-t border-border pt-5" : ""} pb-5`}>
            <span className="pt-1 font-serif text-3xl text-muted-foreground">0{i + 2}</span>
            <div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">{s.court}</p><a href="#read-story" onClick={e => { e.preventDefault(); setSelected(s); }} className="font-serif text-2xl font-medium leading-tight hover:text-primary">{s.title}</a><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.summary}</p><Meta story={s} /></div>
          </article>)}</div>
        </div>
      </section>
      <section className="my-5 grid gap-8 border-y border-border bg-accent px-6 py-7 md:grid-cols-2 md:px-8">
        <div className="flex gap-4"><Mail className="mt-1 h-6 w-6 shrink-0 text-primary" /><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">A little more informed. Every morning.</p><h2 className="mt-2 font-serif text-3xl font-medium">Your daily legal reading, sorted.</h2><p className="mt-2 text-sm text-muted-foreground">The day’s essential judgments. In your inbox or on WhatsApp.</p></div></div>
        {subscribed ? <div className="flex items-center gap-3" role="status"><Check className="text-primary" /><div><p className="font-semibold">Your preference has been saved.</p><p className="mt-1 text-sm text-muted-foreground">Briefing delivery is not yet available. No messages will be sent.</p><Button variant="link" className="px-0" onClick={() => setSubscribed(false)}>Change preference</Button></div></div> : <form onSubmit={e => { e.preventDefault(); setSubscribed(true); }} className="space-y-3">
          <Tabs value={channel} onValueChange={v => { setChannel(v); setContact(""); }}><TabsList><TabsTrigger value="email">Email briefing</TabsTrigger><TabsTrigger value="whatsapp">WhatsApp briefing</TabsTrigger></TabsList></Tabs>
          <div className="flex gap-2"><Input required aria-label={channel === "email" ? "Email address" : "WhatsApp number"} type={channel === "email" ? "email" : "tel"} pattern={channel === "email" ? undefined : "\\+?[0-9\\s]{10,15}"} value={contact} onChange={e => setContact(e.target.value)} placeholder={channel === "email" ? "Your email address" : "+91 Your WhatsApp number"} /><Button type="submit">Keep me informed <ArrowRight /></Button></div>
          <p className="text-xs text-muted-foreground">Free to read. No noise. Unsubscribe whenever you like.</p>
        </form>}
      </section>
      <section className="py-8"><div className="mb-6 flex items-end justify-between"><div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">Less time. More perspective.</p><h2 className="font-serif text-3xl font-medium">Read in 2 minutes</h2></div><span className="text-xs text-muted-foreground">Short reads, clear takeaways</span></div>
        <div className="grid gap-7 md:grid-cols-3">{[stories[5], stories[6], stories[7]].map(s => <article key={s.title}><a href="#read-story" onClick={e => { e.preventDefault(); setSelected(s); }}><div className="relative"><img loading="lazy" src={image(s.image)} alt={`${s.topic} law reporting`} className="h-44 w-full object-cover" /><span className="absolute bottom-3 left-3 flex items-center gap-1 bg-background px-2 py-1 text-xs"><Clock3 className="h-3 w-3" /> 2 min read</span></div><p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-primary">{s.court}</p><h3 className="font-serif text-2xl font-medium leading-tight">{s.title}</h3></a><p className="mt-2 text-sm text-muted-foreground">{s.summary}</p><Meta story={s} /></article>)}</div>
      </section>
      <div className="grid gap-12 border-t border-border py-8 md:grid-cols-2">
        <section id="Supreme Court"><div className="flex items-center justify-between border-b-2 border-primary pb-3"><h2 className="font-serif text-3xl font-medium">Supreme Court</h2><span className="text-xs text-muted-foreground">From the apex court</span></div>{[stories[2], stories[5]].map(compact)}</section>
        <section id="High Courts"><div className="flex items-center justify-between gap-3 border-b-2 border-primary pb-3"><h2 className="font-serif text-3xl font-medium">High Courts</h2><Select value={state} onValueChange={setState}><SelectTrigger className="w-40" aria-label="Filter High Courts by state"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Maharashtra", "Tamil Nadu"].map(v => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div>{(state === "All states" ? [stories[1], stories[3]] : stories.filter(s => s.court.includes(({ Karnataka: "Karnataka", Delhi: "Delhi", Maharashtra: "Bombay", "Tamil Nadu": "Madras" } as Record<string, string>)[state]))).map(compact)}</section>
      </div>
      <section className="border-t border-border py-8"><div className="mb-6 flex items-center justify-between"><h2 className="font-serif text-3xl font-medium">Follow your area of practice</h2><span className="text-xs text-muted-foreground">The law, by subject</span></div><div className="grid gap-x-8 gap-y-8 md:grid-cols-3">{["Criminal", "Tax", "Property", "Family", "Service", "Consumer"].map(topic => { const s = stories.find(s => s.topic === topic)!; return <section key={topic} id={topic}><div className="mb-4 flex items-center justify-between border-b-2 border-primary pb-2"><h3 className="text-sm font-semibold text-primary">{topic}</h3><ArrowUpRight className="h-4 w-4 text-primary" /></div><a href="#read-story" onClick={e => { e.preventDefault(); setSelected(s); }}><h4 className="font-serif text-2xl font-medium leading-tight">{s.title}</h4></a><p className="mt-2 text-sm text-muted-foreground">{s.summary}</p><p className="mt-3 text-xs text-primary">{s.court}</p><Meta story={s} /></section>; })}</div></section>
      <section id="Podcasts" className="my-6 flex flex-col items-start justify-between gap-5 border-y border-border bg-muted p-6 md:flex-row md:items-center"><div><p className="text-xs font-semibold uppercase tracking-wider text-primary">The briefing, in conversation</p><h2 className="mt-2 font-serif text-2xl">A closer look at the right to personal liberty</h2><p className="mt-2 text-sm text-muted-foreground">The legal principles behind today’s headlines · Audio briefing</p></div><Button variant="outline" onClick={() => setInfo("Our audio briefing is being prepared. Read today’s lead report on personal liberty while you wait.")}>Explore the briefing <ArrowRight /></Button></section>
      <div className="flex items-start gap-3 py-6 text-xs leading-relaxed text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" /><p>Reports are written from official judgments; for information only, not legal advice. Always refer to the full judgment before relying on a report.</p></div>
    </main>
    <footer className="border-t border-border bg-muted"><div className="mx-auto max-w-6xl px-5 py-8 md:px-0"><div className="flex flex-wrap items-center justify-between gap-5"><div><Wordmark /><p className="mt-3 text-xs text-muted-foreground">Part of JanataKanoon.ai · Legal intelligence for everyone.</p></div><div className="flex gap-5 text-xs text-muted-foreground">{["About us", "Editorial policy", "Contact", "Privacy"].map(n => <a href="#information" key={n} onClick={e => { e.preventDefault(); setInfo(n === "Editorial policy" ? "Our editorial approach prioritises accuracy, accessible language and clear separation of reporting from legal advice. Corrections may be requested at editorial@JanataKanoon.ai." : n === "Privacy" ? "This page does not send your briefing preferences to a server. Your email address or number remains in this page’s temporary state." : n === "Contact" ? "For editorial queries and corrections, write to editorial@JanataKanoon.ai." : "Janata Kanoon News makes Indian legal developments accessible to advocates, students and the public."); }}>{n}</a>)}</div></div><Separator className="my-6" /><div className="flex justify-between text-xs text-muted-foreground"><p>© 2026 Janata Kanoon. All rights reserved.</p><p>Read the law. Understand what matters.</p></div></div></footer>
    <Dialog open={!!selected} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="max-h-dvh overflow-y-auto"><DialogHeader><p className="mb-2 text-xs uppercase tracking-wider text-primary">{selected?.court}</p><DialogTitle>{selected?.title}</DialogTitle><DialogDescription>Judgment briefing · 12 December 2026</DialogDescription></DialogHeader>{selected && <><img src={image(selected.image)} alt="" className="h-44 w-full object-cover" /><p className="font-serif text-xl leading-relaxed">{selected.summary}</p><Meta story={selected} /><p className="text-sm leading-relaxed text-muted-foreground">This briefing explains the legal principle in accessible terms. Its application depends on the facts of each case. Consult the official judgment and seek appropriate legal advice before taking action.</p><Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Draft a related petition <ArrowUpRight /></a></Button></>}</DialogContent></Dialog>
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent><DialogHeader><DialogTitle>Search legal news</DialogTitle><DialogDescription>Find a court, subject or legal provision.</DialogDescription></DialogHeader><Input aria-label="Search stories" placeholder="Try bail, tax or Art. 226" value={query} onChange={e => setQuery(e.target.value)} /><div className="max-h-80 overflow-y-auto">{stories.filter(s => `${s.title} ${s.court} ${s.law} ${s.topic}`.toLowerCase().includes(query.toLowerCase())).map(s => <Button key={s.title} variant="ghost" className="mb-2 h-auto w-full justify-start whitespace-normal text-left" onClick={() => { setSearchOpen(false); setSelected(s); }}>{s.title}</Button>)}{!stories.some(s => `${s.title} ${s.court} ${s.law} ${s.topic}`.toLowerCase().includes(query.toLowerCase())) && <div className="py-8 text-center"><Search className="mx-auto mb-3 text-muted-foreground" /><p>No judgments found.</p><Button variant="link" onClick={() => setQuery("")}>Clear your search</Button></div>}</div></DialogContent></Dialog>
    <Dialog open={!!info} onOpenChange={open => { if (!open) setInfo(null); }}><DialogContent><DialogHeader><DialogTitle>Janata Kanoon News</DialogTitle><DialogDescription>{info}</DialogDescription></DialogHeader></DialogContent></Dialog>
  </div>;
}

import { useState } from "react";
import { ArrowRight, Bookmark, Check, ChevronRight, Headphones, Home, Landmark, Layers, Search, Share2, Sparkles } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Card } from "@workspace/vakilgenius-news/components/ui/card";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@workspace/vakilgenius-news/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@workspace/vakilgenius-news/components/ui/select";

const stories = [
  { id: 1, court: "Supreme Court", title: "Liberty cannot wait for a trial that has no end in sight", summary: "Prolonged custody and a slow-moving trial must weigh in favour of bail, the Court reiterates.", section: "Art. 21 · Constitution", outcome: "Bail Granted", image: "supreme-court", topic: "Criminal", read: "4 min" },
  { id: 2, court: "Karnataka High Court", title: "A civil dispute cannot be given the colour of a criminal offence", summary: "The Court quashes proceedings where the complaint discloses a contractual dispute, not dishonest intent.", section: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court", topic: "Criminal", read: "3 min" },
  { id: 3, court: "Supreme Court", title: "Cheque dishonour: proof of a legally enforceable debt remains essential", summary: "A statutory presumption does not prevent the accused from raising a probable defence.", section: "S. 138 NI Act", outcome: "Appeal Dismissed", image: "gavel-files", topic: "Criminal", read: "5 min" },
  { id: 4, court: "Delhi High Court", title: "Tax reassessment must explain the link between material and alleged income", summary: "A fresh notice is directed after the assessee was denied a meaningful opportunity to respond.", section: "S. 148A · Income-tax Act", outcome: "Petition Allowed", image: "tax", topic: "Tax", read: "4 min" },
  { id: 5, court: "Bombay High Court", title: "Mutation entries alone do not establish ownership of property", summary: "Revenue records serve a fiscal purpose; a disputed title must be established before a civil court.", section: "Art. 226", outcome: "Petition Dismissed", image: "property", topic: "Property", read: "3 min" },
  { id: 6, court: "Supreme Court", title: "Maintenance orders must account for actual income and reasonable needs", summary: "Courts should record reasons and consider financial disclosures from both spouses.", section: "S. 125 CrPC", outcome: "Matter Remanded", image: "family", topic: "Family", read: "4 min" },
  { id: 7, court: "Madras High Court", title: "Disciplinary findings must rest on evidence, not mere suspicion", summary: "A public employer is directed to reconsider its order after a fair hearing.", section: "Art. 311 · Constitution", outcome: "Petition Allowed", image: "advocates", topic: "Service", read: "3 min" },
  { id: 8, court: "National Consumer Commission", title: "Homebuyers cannot be made to wait indefinitely for possession", summary: "Unreasonable delay entitles a consumer to seek a refund with appropriate interest.", section: "Consumer Protection Act", outcome: "Refund Directed", image: "consumer", topic: "Consumer", read: "3 min" },
];
const categories = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
type Story = typeof stories[number];

export function MobileFirstCards() {
  const [category, setCategory] = useState("Top Stories");
  const [saved, setSaved] = useState<number[]>([]);
  const [view, setView] = useState("Home");
  const [query, setQuery] = useState("");
  const [state, setState] = useState("All states");
  const [article, setArticle] = useState<Story | null>(null);
  const [notice, setNotice] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const toggleSave = (id: number) => setSaved(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  const go = (value: string) => { setView("Home"); setCategory(value); document.getElementById(value === "Top Stories" ? "feed" : value)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const share = async (story: Story) => {
    try { await navigator.clipboard.writeText(`${story.title} — Janata Kanoon News`); setNotice("Headline copied. Ready to share."); }
    catch { setNotice(story.title); }
  };
  const storyCard = (story: Story, lead = false) => (
    <Card key={story.id} className="overflow-hidden">
      <div className="relative">
        <img src={`/__mockup/images/news/${story.image}.jpg`} alt={story.court === "Supreme Court" ? "Supreme Court of India" : `${story.topic} legal news`} className={`w-full object-cover ${lead ? "h-56" : "h-44"}`} loading={lead ? "eager" : "lazy"} />
        <div className="absolute left-4 top-4"><Badge>{lead ? "THE BIG STORY" : story.topic}</Badge></div>
        <div className="absolute bottom-3 right-3"><Button variant="secondary" size="icon" aria-label={saved.includes(story.id) ? "Remove saved story" : "Save story"} onClick={() => toggleSave(story.id)}>{saved.includes(story.id) ? <Check /> : <Bookmark />}</Button></div>
      </div>
      <article className="p-5">
        <div className="flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-primary">{story.court}</span><span className="text-muted-foreground">{story.read} read</span></div>
        <h2 className={`mt-3 font-serif font-medium tracking-tight ${lead ? "text-3xl leading-tight" : "text-2xl leading-tight"}`}><a href={`#story-${story.id}`} onClick={event => { event.preventDefault(); setArticle(story); }}>{story.title}</a></h2>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{story.summary}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2"><Badge variant="secondary">{story.outcome}</Badge><span className="font-mono text-xs text-muted-foreground">{story.section}</span></div>
        <div className="mt-4 flex items-center justify-between border-t pt-3"><span className="text-xs text-muted-foreground">12 December 2026 · News Desk</span><Button size="icon" variant="ghost" aria-label="Share story" onClick={() => share(story)}><Share2 /></Button></div>
        {lead && <Button variant="link" size="sm" className="mt-1 w-full justify-between" onClick={() => setNotice("Ask Janata Kanoon about this judgment. Continue to JanataKanoon.ai to research the law and draft with source-backed AI.")}><span className="flex items-center gap-2"><Sparkles />Ask Janata Kanoon about this judgment</span><ArrowRight /></Button>}
      </article>
    </Card>
  );
  const section = (name: string, subtitle: string, list: Story[]) => (
    <section id={name} className="scroll-mt-24 space-y-4 pt-5">
      <div className="flex items-center justify-between"><div><h2 className="font-serif text-2xl font-medium">{name}</h2><p className="mt-1 text-xs text-muted-foreground">{subtitle}</p></div><Landmark className="size-5 text-primary" /></div>
      {name === "High Courts" && <Select value={state} onValueChange={setState}><SelectTrigger><SelectValue placeholder="Choose a state" /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Bombay", "Madras"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>}
      {list.filter(s => name !== "High Courts" || state === "All states" || s.court.includes(state)).map(s => storyCard(s))}
      {name === "High Courts" && state !== "All states" && !list.some(s => s.court.includes(state)) && <Card className="p-5"><p>No reports for this state today. Choose another state.</p></Card>}
    </section>
  );
  const filtered = stories.filter(s => (view !== "Saved" || saved.includes(s.id)) && `${s.title} ${s.court} ${s.topic}`.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="min-h-dvh bg-muted font-sans text-foreground">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
      <div className="mx-auto min-h-dvh w-full max-w-md bg-background pb-24 shadow-sm">
        <header className="px-5 pt-6">
          <div className="flex items-center justify-between gap-2">
            <a href="#feed" onClick={() => { setView("Home"); setCategory("Top Stories"); }} aria-label="Janata Kanoon News home" className="flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><svg viewBox="0 0 32 32" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 9h17M7 15h11M7 21h8" /><circle cx="22" cy="21" r="4" /><path d="m25 24 3 3" /></svg></span>
              <span className="text-xl font-bold tracking-tight text-primary">Janata Kanoon<span className="ml-1 font-serif font-normal">News</span></span>
            </a>
            <Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)}><Search /></Button>
          </div>
          <div className="mt-4 flex items-center justify-between border-t py-3"><span className="text-xs text-muted-foreground">Independent. Informed. Open to all.</span><Button variant="link" size="sm" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Sign in</a></Button></div>
          <Button variant="outline" size="sm" className="mb-4 w-full justify-between" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer"><span className="flex items-center gap-2"><Sparkles />Your next argument starts here.</span><span className="flex items-center gap-1">Try Janata Kanoon free<ChevronRight /></span></a></Button>
        </header>
        <nav aria-label="News categories" className="sticky top-0 z-20 flex gap-2 overflow-x-auto border-y bg-background px-5 py-3">{categories.map(item => <Button key={item} variant={category === item && view === "Home" ? "default" : "ghost"} size="sm" className="shrink-0" onClick={() => go(item)}>{item}</Button>)}</nav>
        <main id="feed" className="scroll-mt-20 space-y-5 px-4 pt-6">
          {view === "Saved" || query ? <><div className="flex items-end justify-between"><h1 className="font-serif text-3xl">{view === "Saved" ? "Your reading list" : "Search results"}</h1><span className="text-xs text-muted-foreground">{filtered.length} stories</span></div>{filtered.length ? filtered.map(s => storyCard(s)) : <Card className="space-y-4 p-6 text-center"><Bookmark className="mx-auto text-primary" /><h2 className="font-serif text-2xl">Good stories are worth keeping</h2><p className="text-sm text-muted-foreground">Tap the bookmark on a story to read it later. No sign-in needed.</p><Button onClick={() => { setView("Home"); setQuery(""); }}>Explore top stories</Button></Card>}</> : <>
            <div className="flex items-end justify-between px-1"><div><p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">Saturday, 12 December 2026</p><h1 className="mt-2 font-serif text-3xl font-medium tracking-tight">The law. In focus.</h1></div><span className="mb-1 text-xs text-primary">India edition</span></div>
            {storyCard(stories[0], true)}
            <div className="flex items-center justify-between px-1"><h2 className="font-serif text-2xl">On the docket</h2><span className="text-xs text-muted-foreground">01 / 06</span></div>
            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-3">{stories.slice(1, 6).map(s => <div key={s.id} className="w-80 shrink-0 snap-start">{storyCard(s)}</div>)}</div>
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">Swipe for more stories <ArrowRight className="size-3" /></p>
            <div className="rounded-lg bg-accent p-5"><p className="text-xs font-semibold uppercase tracking-widest text-primary">From reading to researching</p><h2 className="mt-2 font-serif text-2xl">Understand the judgment.<br />Build your next argument.</h2><p className="mt-2 text-sm text-muted-foreground">Research connected cases and draft with Janata Kanoon.</p><Button size="sm" className="mt-4" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Draft a related petition<ArrowRight /></a></Button></div>
            {section("Supreme Court", "From the nation’s highest court", [stories[2], stories[5]])}
            {section("High Courts", "Decisions from across the states", [stories[1], stories[3], stories[4], stories[6]])}
            {section("Criminal", "Liberty, procedure and the rule of law", [stories[0]])}
            {section("Tax", "The latest on taxation and compliance", [stories[3]])}
            {section("Property", "Land, ownership and housing", [stories[4]])}
            {section("Family", "Rights within the family", [stories[5]])}
            {section("Service", "Public employment and service law", [stories[6]])}
            {section("Consumer", "Decisions that affect everyday rights", [stories[7]])}
            <section id="Podcasts" className="scroll-mt-24 py-4"><div className="flex items-center gap-2 text-primary"><Headphones className="size-5" /><h2 className="font-serif text-2xl">The Legal Brief</h2></div><p className="mt-2 text-sm text-muted-foreground">A weekly conversation on the judgments that matter.</p><Button className="mt-3" variant="outline" onClick={() => setNotice("The Legal Brief: our weekly audio edition is coming soon. Read our latest court reports while we prepare the first episode.")}>Explore the podcast<ArrowRight /></Button></section>
          </>}
        </main>
        <footer className="space-y-4 px-5 pb-6 pt-10"><Separator /><p className="font-serif text-xl text-primary">Clarity in law. For everyone.</p><p className="text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p><div className="flex flex-wrap gap-4">{["About us", "Editorial policy", "Contact"].map(label => <Button key={label} variant="link" size="sm" onClick={() => setNotice(label === "Editorial policy" ? "Our reports distinguish court findings from submissions. References are checked against official judgments. Corrections can be requested at news@JanataKanoon.ai." : label === "Contact" ? "For editorial queries and corrections, write to news@JanataKanoon.ai." : "Janata Kanoon News makes Indian legal developments accessible to advocates, students and the public.")}>{label}</Button>)}</div><p className="text-xs text-muted-foreground">© 2025 Janata Kanoon News · A part of JanataKanoon.ai</p></footer>
        <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-md items-center justify-around border-t bg-background px-2 py-2">{[{ label: "Home", icon: Home }, { label: "Courts", icon: Landmark }, { label: "Topics", icon: Layers }, { label: "Search", icon: Search }, { label: "Saved", icon: Bookmark }].map(({ label, icon: Icon }) => <Button key={label} variant={view === label ? "secondary" : "ghost"} className="flex-col gap-1" onClick={() => { if (label === "Search") { setSearchOpen(true); return; } if (label === "Courts") { go("Supreme Court"); return; } if (label === "Topics") { go("Criminal"); return; } setView(label); setQuery(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Icon /><span className="text-xs">{label}{label === "Saved" && saved.length > 0 ? ` (${saved.length})` : ""}</span></Button>)}</nav>
      </div>
      <Dialog open={!!article} onOpenChange={open => !open && setArticle(null)}><DialogContent>{article && <><Badge className="w-fit" variant="secondary">{article.court}</Badge><DialogTitle className="font-serif text-2xl leading-tight">{article.title}</DialogTitle><DialogDescription>{article.summary}</DialogDescription><p className="font-mono text-xs">{article.section} · 12 December 2026</p><p className="font-serif text-lg">The Court emphasised that each case must be considered on its own facts and the applicable statutory safeguards. The decision underlines the need for reasoned orders and a fair opportunity of hearing.</p><div className="flex flex-wrap gap-2"><Button onClick={() => toggleSave(article.id)}>{saved.includes(article.id) ? <Check /> : <Bookmark />}Save judgment</Button><Button variant="outline" onClick={() => share(article)}><Share2 />Share</Button><Button variant="link" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Ask Janata Kanoon<ArrowRight /></a></Button></div></>}</DialogContent></Dialog>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}><DialogContent><DialogTitle>Search legal news</DialogTitle><DialogDescription>Find a court, topic or judgment.</DialogDescription><form className="space-y-3" onSubmit={e => { e.preventDefault(); setSearchOpen(false); setView("Home"); window.scrollTo({ top: 0 }); }}><Input autoFocus placeholder="Try bail, property or Karnataka…" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search news" /><Button type="submit" className="w-full"><Search />Search stories</Button></form></DialogContent></Dialog>
      <Dialog open={!!notice} onOpenChange={open => !open && setNotice("")}><DialogContent><DialogTitle>Janata Kanoon News</DialogTitle><DialogDescription>{notice}</DialogDescription><Button onClick={() => setNotice("")}>Got it</Button></DialogContent></Dialog>
    </div>
  );
}

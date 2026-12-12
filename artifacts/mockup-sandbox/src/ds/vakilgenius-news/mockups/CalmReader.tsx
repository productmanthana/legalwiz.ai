import { useState } from "react";
import { ArrowRight, ArrowUpRight, Search, BookOpen, Headphones, X } from "lucide-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Badge } from "@workspace/vakilgenius-news/components/ui/badge";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/vakilgenius-news/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@workspace/vakilgenius-news/components/ui/dialog";

type Story = { court: string; title: string; summary: string; section: string; outcome?: string; image: string; read?: string };

const topStories: Story[] = [
  { court: "Supreme Court", title: "Liberty cannot wait for trial: prolonged custody weighs in favour of bail", summary: "The Court reiterates that the seriousness of an allegation alone cannot justify indefinite incarceration when a trial is unlikely to conclude soon.", section: "Art. 21 · Constitution", outcome: "Bail Granted", image: "supreme-court", read: "5 min read" },
  { court: "Karnataka High Court", title: "A civil dispute cannot become a criminal case merely by alleging cheating", summary: "A dishonest intention at the outset must be shown, the Court observes while quashing proceedings arising from a contract.", section: "S. 482 CrPC", outcome: "FIR Quashed", image: "high-court" },
  { court: "Supreme Court", title: "Cheque dishonour: a demand notice must clearly identify the amount due", summary: "The statutory notice must give the drawer a fair opportunity to meet the demand within the prescribed period.", section: "S. 138 NI Act", outcome: "Appeal Dismissed", image: "gavel-files" },
  { court: "Delhi High Court", title: "GST registration cannot be cancelled through an unreasoned order", summary: "An effective opportunity to respond is an essential safeguard, even where the department alleges non-compliance.", section: "S. 29 CGST Act", outcome: "Petition Allowed", image: "tax" },
  { court: "Bombay High Court", title: "Housing society must hear a member before imposing a penalty", summary: "The Court stresses that fairness and the society’s registered bye-laws must guide disciplinary decisions.", section: "Art. 226", image: "property" },
  { court: "Supreme Court", title: "A child’s welfare remains the starting point in every custody decision", summary: "Parental rights cannot displace a careful assessment of the child’s stability, education and emotional needs.", section: "S. 13 · HMGA", image: "family" },
];

const courtStories: Story[] = [
  { court: "Supreme Court", title: "Public recruitment: the rules cannot change after the selection process begins", summary: "Eligibility conditions must be applied consistently to protect fairness and equal opportunity for every candidate.", section: "Arts. 14 & 16", outcome: "Appeal Allowed", image: "constitution" },
  { court: "Supreme Court", title: "An arbitral award is not open to a fresh assessment of the evidence", summary: "The Court explains the limited scope of interference with an award under the public policy exception.", section: "S. 34 · Arbitration Act", image: "law-books" },
];

const highCourtStories: Story[] = [
  { court: "Karnataka High Court", title: "Municipal authorities must give reasons before refusing a building licence", summary: "A bare reference to planning rules is not a substitute for considering the applicant’s documents.", section: "Art. 226", outcome: "Petition Allowed", image: "high-court" },
  { court: "Delhi High Court", title: "A disciplinary inquiry must give the employee access to relied-upon records", summary: "Withholding material documents can undermine the opportunity to present an effective defence.", section: "Art. 311", image: "advocates" },
  { court: "Bombay High Court", title: "Notice to a tenant must be read as a whole, not in isolated sentences", summary: "The Court calls for a practical reading of the landlord’s demand and the tenant’s response.", section: "Transfer of Property Act", image: "property" },
];

const topics: { name: string; story: Story }[] = [
  { name: "Criminal", story: { court: "Supreme Court", title: "Bail conditions must secure attendance, not make release impossible", summary: "Courts must account for the financial circumstances of an accused when fixing surety conditions.", section: "S. 437 CrPC", outcome: "Conditions Modified", image: "criminal" } },
  { name: "Tax", story: { court: "Delhi High Court", title: "A tax demand must address the taxpayer’s reply, not merely reproduce the notice", summary: "The duty to give reasons is central to a fair assessment, the Court observes.", section: "S. 73 CGST Act", outcome: "Order Set Aside", image: "tax" } },
  { name: "Property", story: topStories[4] },
  { name: "Family", story: topStories[5] },
  { name: "Service", story: highCourtStories[1] },
  { name: "Consumer", story: { court: "National Consumer Commission", title: "Homebuyers are entitled to a reasoned response to claims of delayed possession", summary: "Contractual terms cannot be used to avoid scrutiny of an unexplained delay in handing over a flat.", section: "Consumer Protection Act", image: "consumer" } },
];

function Wordmark() {
  return <span className="inline-flex items-center gap-3 text-primary">
    <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true"><path d="M6 7h14M6 12h8M6 17h6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/><circle cx="17" cy="16" r="3.4" stroke="currentColor" strokeWidth="1.6"/><path d="m19.5 18.5 2.5 2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
    </span>
    <span className="text-xl font-semibold tracking-tight">Janata Kanoon <span className="ml-1 font-serif text-2xl font-normal">News</span></span>
  </span>;
}

function StoryRow({ story, lead, onRead }: { story: Story; lead?: boolean; onRead: (story: Story) => void }) {
  return <article className={lead ? "py-8 md:py-10" : "border-t py-8"}>
    <div className="flex flex-col-reverse gap-5 md:flex-row md:items-start md:gap-8">
      <div className="min-w-0 flex-1">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">{story.court}{lead && <span className="ml-3 text-muted-foreground"> / Lead story</span>}</p>
        <h2 className={lead ? "font-serif text-3xl font-medium leading-tight tracking-tight md:text-4xl" : "font-serif text-2xl font-medium leading-tight md:text-3xl"}>
          <a href="#read-story" onClick={e => { e.preventDefault(); onRead(story); }} className="decoration-1 underline-offset-4 hover:underline">{story.title}</a>
        </h2>
        <p className="mt-3 font-serif text-lg leading-relaxed text-muted-foreground">{story.summary}</p>
      </div>
      <img src={`/__mockup/images/news/${story.image}.jpg`} alt={story.image === "supreme-court" ? "Supreme Court of India, New Delhi" : `Legal reporting: ${story.court}`} className={lead ? "h-36 w-full shrink-0 rounded-sm object-cover md:mt-8 md:w-44" : "h-28 w-full shrink-0 rounded-sm object-cover md:mt-7 md:w-32"} />
    </div>
    <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
      <span>12 December 2026</span><span aria-hidden="true">·</span><span>{story.read || "3 min read"}</span>
      {story.outcome && <Badge variant="secondary">{story.outcome}</Badge>}
      <span className="font-mono">{story.section}</span>
    </div>
  </article>;
}

export function CalmReader() {
  const [selectedStory, setSelectedStory] = useState<Story | null>(null);
  const [state, setState] = useState("All states");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const allStories = [...topStories, ...courtStories, ...highCourtStories, ...topics.map(t => t.story)];
  const results = allStories.filter((s, i, a) => a.findIndex(x => x.title === s.title) === i).filter(s => `${s.title} ${s.court} ${s.section}`.toLowerCase().includes(query.toLowerCase()));
  const nav = ["Top Stories", "Supreme Court", "High Courts", "Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Podcasts"];
  const anchor = (s: string) => `calm-${s.toLowerCase().replaceAll(" ", "-")}`;
  return <div className="min-h-dvh bg-background font-sans text-foreground">
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;500;600;700&family=Public+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" />
    <header className="border-b">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
        <a href="#calm-top-stories" aria-label="Janata Kanoon News home"><Wordmark /></a>
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" aria-label="Search legal news" onClick={() => setSearchOpen(!searchOpen)}>{searchOpen ? <X /> : <Search />}</Button>
          <span className="hidden h-5 border-l md:block" />
          <Button variant="ghost" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Sign in</a></Button>
          <Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Try Janata Kanoon free <ArrowUpRight /></a></Button>
        </div>
      </div>
      <nav aria-label="News sections" className="mx-auto flex max-w-6xl gap-6 overflow-x-auto px-6 pb-4 text-sm">
        {nav.map((item, i) => <a key={item} href={`#${anchor(item)}`} className={`shrink-0 pb-1 hover:text-primary ${i === 0 ? "font-semibold text-primary" : "text-muted-foreground"}`}>{item}</a>)}
      </nav>
    </header>

    <main className="mx-auto max-w-4xl px-6 md:px-12">
      {searchOpen && <section aria-label="Search news" className="border-b py-8">
        <label htmlFor="calm-search" className="mb-3 block text-sm font-semibold">Search judgments, courts and legal topics</label>
        <Input id="calm-search" placeholder="Try ‘bail’ or ‘Art. 226’" value={query} onChange={e => setQuery(e.target.value)} autoFocus />
        {query && <div className="mt-4 space-y-3">{results.length ? results.map(s => <Button key={s.title} variant="link" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => setSelectedStory(s)}>{s.title}<ArrowRight /></Button>) : <p className="py-5 text-muted-foreground">No reports found. Try a court name or a broader legal term.</p>}</div>}
      </section>}

      <section id="calm-top-stories" className="scroll-mt-8 pt-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <p className="font-semibold uppercase tracking-widest text-primary">The daily legal briefing</p>
          <p>Saturday, 12 December 2026</p>
        </div>
        <h1 className="font-serif text-4xl font-normal tracking-tight md:text-5xl">The law. A little clearer.</h1>
        <p className="mt-4 mb-8 text-base leading-relaxed text-muted-foreground">Important judgments. Thoughtful reporting. Open to everyone.</p>
        <Separator />
        <StoryRow story={topStories[0]} lead onRead={setSelectedStory} />
        <div className="mb-8 flex flex-col items-start justify-between gap-3 border-l-2 border-primary bg-accent px-5 py-4 md:flex-row md:items-center">
          <div className="flex items-center gap-3"><BookOpen className="h-4 w-4 shrink-0 text-primary" /><p className="text-sm text-primary">Go from reading to understanding.</p></div>
          <Button variant="link" size="sm" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button>
        </div>
        <div className="mb-1 flex items-center justify-between"><h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Also in the news</h2><span className="text-xs text-muted-foreground">Selected by our editors</span></div>
        {topStories.slice(1).map(s => <StoryRow key={s.title} story={s} onRead={setSelectedStory} />)}
      </section>

      <section id="calm-supreme-court" className="scroll-mt-8 pt-10">
        <div className="flex items-baseline justify-between border-t-2 border-primary pt-5"><h2 className="font-serif text-3xl">Supreme Court</h2><span className="text-xs text-muted-foreground">From the apex court</span></div>
        {courtStories.map(s => <StoryRow key={s.title} story={s} onRead={setSelectedStory} />)}
      </section>

      <section id="calm-high-courts" className="scroll-mt-8 pt-10">
        <div className="flex flex-col justify-between gap-4 border-t-2 border-primary pt-5 md:flex-row md:items-center">
          <div><h2 className="font-serif text-3xl">High Courts</h2><p className="mt-2 text-sm text-muted-foreground">The judgments shaping your jurisdiction.</p></div>
          <Select value={state} onValueChange={setState}><SelectTrigger className="w-44" aria-label="Filter High Courts by state"><SelectValue /></SelectTrigger><SelectContent>{["All states", "Karnataka", "Delhi", "Maharashtra"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
        </div>
        {highCourtStories.filter(s => state === "All states" || s.court.includes(state === "Maharashtra" ? "Bombay" : state)).map(s => <StoryRow key={s.title} story={s} onRead={setSelectedStory} />)}
      </section>

      <div className="my-8 flex flex-col items-start justify-between gap-4 rounded-md bg-accent p-6 md:flex-row md:items-center">
        <div><p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">Put the law to work</p><h2 className="font-serif text-2xl">Read the judgment. Take the next step.</h2><p className="mt-2 text-sm text-muted-foreground">Research authorities and start drafting with Janata Kanoon.</p></div>
        <Button variant="outline" asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Draft a related petition <ArrowUpRight /></a></Button>
      </div>

      {topics.map(({ name, story }) => <section key={name} id={anchor(name)} className="scroll-mt-8 pt-10">
        <div className="flex items-baseline justify-between border-t pt-5"><h2 className="font-serif text-3xl">{name}</h2><span className="text-xs text-muted-foreground">Law & everyday life</span></div>
        <StoryRow story={story} onRead={setSelectedStory} />
      </section>)}

      <section id="calm-podcasts" className="my-10 flex items-start gap-5 border-y py-8">
        <span className="rounded-full bg-accent p-4 text-primary"><Headphones className="h-6 w-6" /></span>
        <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Podcasts · The legal brief</p><h2 className="mt-3 font-serif text-2xl">A quieter way to keep up with the law.</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Conversations on the judgments that matter. Our first audio edition is on its way.</p><Badge variant="outline" className="mt-4">Launching soon</Badge></div>
      </section>
      <p className="mb-12 text-center text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments; for information only, not legal advice.</p>
    </main>

    <footer className="border-t bg-muted">
      <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-6 py-10 md:flex-row md:items-center">
        <div><Wordmark /><p className="mt-3 text-xs text-muted-foreground">Independent reading. Informed practice.</p></div>
        <div className="text-xs text-muted-foreground"><div className="mb-4 flex flex-wrap gap-5"><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">About Janata Kanoon</a><a href="mailto:news@JanataKanoon.ai">Contact the newsroom</a><a href="mailto:news@JanataKanoon.ai?subject=Correction%20request">Corrections</a></div><p>© 2025 Janata Kanoon. All rights reserved. Made for the Indian legal community.</p></div>
      </div>
    </footer>

    <Dialog open={!!selectedStory} onOpenChange={open => { if (!open) setSelectedStory(null); }}>
      <DialogContent className="max-h-dvh overflow-y-auto md:max-w-2xl">
        {selectedStory && <><DialogHeader><p className="mb-3 text-xs uppercase tracking-widest text-primary">{selectedStory.court}</p><DialogTitle>{selectedStory.title}</DialogTitle><DialogDescription>12 December 2026 · {selectedStory.section}</DialogDescription></DialogHeader>
          <img src={`/__mockup/images/news/${selectedStory.image}.jpg`} alt="Court reporting" className="h-48 w-full rounded-md object-cover" />
          <p className="font-serif text-xl leading-relaxed">{selectedStory.summary}</p>
          {selectedStory.outcome && <div><Badge variant="secondary">{selectedStory.outcome}</Badge></div>}
          <Separator /><h3 className="font-serif text-2xl">The principle</h3><p className="font-serif text-lg leading-relaxed">The decision underlines the importance of a reasoned judicial assessment of the facts and the applicable statutory safeguards. Relief in a particular matter depends on its own record; the ruling should not be read as dispensing with the requirements of the law.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">For information only, not legal advice. Consult the official judgment before relying on a legal proposition.</p>
          <Button asChild><a href="https://JanataKanoon.ai" target="_blank" rel="noreferrer">Ask Janata Kanoon about this judgment <ArrowUpRight /></a></Button></>}
      </DialogContent>
    </Dialog>
  </div>;
}

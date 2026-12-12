import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, MessageSquare, BookOpen, Quote, FileText, GitBranch, Search, Download } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tag } from "@/components/common";
import { JudgmentChat } from "@/components/judgment-chat";
import { errMsg } from "@/lib/format";
import { cn } from "@/lib/utils";

export type KanoonDocRef = { tid: string; title: string; court: string | null; date: string | null; url: string; query?: string | null };

type CiteRef = { tid: string; title: string; court: string | null; url: string };
type DocState = { loading: boolean; text?: string; title?: string; court?: string | null; date?: string | null; url?: string; cached?: boolean; error?: string };
type Tab = "text" | "fragments" | "original" | "citations";

const TABS: { key: Tab; label: string; icon: typeof BookOpen }[] = [
  { key: "text", label: "Judgment", icon: BookOpen },
  { key: "fragments", label: "Matching paragraphs", icon: Quote },
  { key: "original", label: "Court copy", icon: FileText },
  { key: "citations", label: "Citations", icon: GitBranch },
];

/**
 * Reads a judgment inside the app. The first open downloads and stores it,
 * with its citation map; every later open is served from the database free.
 */
export function KanoonDocDialog({ doc, onClose, onOpen, initialChat = false }: { doc: KanoonDocRef | null; onClose: () => void; onOpen?: (doc: KanoonDocRef) => void; initialChat?: boolean }) {
  const [state, setState] = useState<DocState>({ loading: false });
  const [citations, setCitations] = useState<{ citeList: CiteRef[]; citedbyList: CiteRef[] } | null>(null);
  const [tab, setTab] = useState<Tab>("text");
  const [chat, setChat] = useState(false);
  const [fragQuery, setFragQuery] = useState("");
  const [frag, setFrag] = useState<{ loading: boolean; items?: string[]; cached?: boolean; error?: string }>({ loading: false });
  const [orig, setOrig] = useState<{ loading: boolean; type?: string; cached?: boolean; error?: string }>({ loading: false });

  useEffect(() => {
    if (!doc) {
      setState({ loading: false });
      setChat(false);
      return;
    }
    let alive = true;
    setState({ loading: true });
    setCitations(null);
    setTab("text");
    setChat(initialChat);
    setFrag({ loading: false });
    setFragQuery(doc.query ?? "");
    setOrig({ loading: false });
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc.tid)}`, { credentials: "include" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "This judgment could not be opened");
        if (alive) {
          setState({ loading: false, text: body.doc.text, title: body.doc.title, court: body.doc.court, date: body.doc.date, url: body.doc.url, cached: body.cached });
          if (body.citations) setCitations(body.citations);
        }
      } catch (e) {
        if (alive) setState({ loading: false, error: errMsg(e) });
      }
    })();
    return () => { alive = false; };
  }, [doc?.tid]);

  const loadFragments = async () => {
    if (!doc || fragQuery.trim().length < 2) return;
    setFrag({ loading: true });
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc.tid)}/fragments?q=${encodeURIComponent(fragQuery.trim())}`, { credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The matching paragraphs could not be read");
      setFrag({ loading: false, items: body.fragments, cached: body.cached });
    } catch (e) {
      setFrag({ loading: false, error: errMsg(e) });
    }
  };

  const loadOriginal = async () => {
    if (!doc) return;
    setOrig({ loading: true });
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc.tid)}/original`, { credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The court copy could not be opened");
      setOrig({ loading: false, type: body.type, cached: body.cached });
    } catch (e) {
      setOrig({ loading: false, error: errMsg(e) });
    }
  };

  // Load the tab's data the first time it is opened.
  useEffect(() => {
    if (!doc) return;
    if (tab === "fragments" && !frag.items && !frag.loading && !frag.error && fragQuery.trim().length >= 2) void loadFragments();
    if (tab === "original" && !orig.type && !orig.loading && !orig.error) void loadOriginal();
  }, [tab, doc?.tid]);

  const meta = { title: state.title ?? doc?.title ?? "", court: state.court ?? doc?.court ?? null, date: state.date ?? doc?.date ?? null, url: state.url ?? doc?.url ?? null, summary: null };

  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl p-0 gap-0">
        <DialogHeader className="p-4 border-b">
          <DialogTitle className="font-display font-medium text-lg pr-6">{meta.title}</DialogTitle>
          <DialogDescription className="flex items-center gap-2 flex-wrap">
            {[meta.court, meta.date].filter(Boolean).join(" · ") || "Judgment"}
            {state.cached && <Tag tone="teal">Stored — no cost</Tag>}
          </DialogDescription>
        </DialogHeader>

        {chat && !state.title ? (
          // The chat needs the judgment's real name before it can be asked about it.
          <div className="h-[70vh] grid place-items-center px-6 text-center">
            {state.error
              ? <div className="space-y-2"><p className="text-sm text-destructive">{state.error}</p><Button size="sm" variant="ghost" onClick={() => setChat(false)}><ArrowLeft />Back to judgment</Button></div>
              : <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Opening the judgment…</p>}
          </div>
        ) : chat ? (
          <div className="h-[70vh] flex flex-col">
            <div className="px-4 py-2 border-b"><Button size="sm" variant="ghost" onClick={() => setChat(false)}><ArrowLeft />Back to judgment</Button></div>
            <JudgmentChat judgment={meta} className="flex-1" prompts={["Summarise this judgment", "What was the holding and reasoning?", "Is it still good law? Which later judgments cite it?", "How is it relevant to a DA case?"]} />
          </div>
        ) : (
          <>
            <div className="flex gap-1 border-b px-3 pt-2" role="tablist">
              {TABS.map((t) => {
                const Icon = t.icon;
                return (
                  <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} data-testid={`tab-${t.key}`}
                    className={cn("flex items-center gap-1.5 rounded-t-md px-3 py-2 text-sm -mb-px border-b-2", tab === t.key ? "border-primary text-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
                    <Icon className="h-3.5 w-3.5" />{t.label}
                    {t.key === "citations" && citations && <span className="text-[10px] text-muted-foreground">{citations.citeList.length + citations.citedbyList.length}</span>}
                  </button>
                );
              })}
            </div>

            <div className="h-[58vh] overflow-y-auto p-5">
              {tab === "text" && (
                state.loading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Opening the judgment…</p>
                  : state.error ? <p className="text-sm text-destructive">{state.error}</p>
                  : <div className="text-sm whitespace-pre-wrap leading-relaxed font-serif" data-testid="kanoon-doc-text">{state.text}</div>
              )}

              {tab === "fragments" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-8" placeholder="Words to find, e.g. known sources of income" value={fragQuery} onChange={(e) => setFragQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && loadFragments()} data-testid="input-fragment-query" /></div>
                    <Button size="sm" onClick={loadFragments} disabled={frag.loading || fragQuery.trim().length < 2} data-testid="button-find-paragraphs">{frag.loading ? <Loader2 className="animate-spin" /> : <Quote />}Find</Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Only the paragraphs that match are fetched — a fifth of the cost of the full judgment.</p>
                  {frag.loading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Finding the matching paragraphs…</p>
                    : frag.error ? <p className="text-sm text-destructive">{frag.error}</p>
                    : !frag.items ? <p className="text-sm text-muted-foreground">Enter words to see the paragraphs where they appear.</p>
                    : !frag.items.length ? <p className="text-sm text-muted-foreground">No paragraph matched those words. Try other spellings or a shorter phrase.</p>
                    : <div className="space-y-3" data-testid="fragment-list">{frag.items.map((f, i) => (
                        <blockquote key={i} className="rounded border-l-2 border-primary/60 bg-muted/30 px-3 py-2 text-sm whitespace-pre-wrap font-serif">{f}</blockquote>
                      ))}{frag.cached && <Tag tone="teal">Stored — no cost</Tag>}</div>}
                </div>
              )}

              {tab === "original" && (
                orig.loading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Opening the original court copy…</p>
                  : orig.error ? <p className="text-sm text-destructive">{orig.error}</p>
                  : <div className="space-y-2">
                      <div className="flex items-center gap-2">{orig.cached && <Tag tone="teal">Stored — no cost</Tag>}
                        <a href={`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc?.tid ?? "")}/original.pdf`} target="_blank" rel="noreferrer" className="text-xs underline">Open in a new tab</a></div>
                      <iframe title="Original court copy" data-testid="kanoon-original-frame" src={`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc?.tid ?? "")}/original.pdf`} className="w-full h-[50vh] rounded border bg-muted/20" />
                    </div>
              )}

              {tab === "citations" && (
                <div className="space-y-6">
                  <p className="text-[11px] text-muted-foreground">The top judgments this one cites, and the top later judgments that cite it. A later judgment that distinguishes or overrules it is how you tell whether it is still good law.</p>
                  <CitationList title="This judgment cites" items={citations?.citeList ?? []} onOpen={onOpen} />
                  <CitationList title="Cited by later judgments" items={citations?.citedbyList ?? []} onOpen={onOpen} />
                </div>
              )}
            </div>

            <div className="border-t p-3 flex flex-wrap gap-2 items-center justify-end">
              <Button variant="outline" size="sm" asChild><a href={`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc?.tid ?? "")}/pdf`} data-testid="button-doc-pdf"><Download />Download PDF (A4)</a></Button>
              {meta.url && <Button variant="outline" size="sm" asChild><a href={meta.url} target="_blank" rel="noreferrer"><ExternalLink />Open source</a></Button>}
              <Button size="sm" onClick={() => setChat(true)} disabled={!state.text} data-testid="button-doc-ask-ai"><MessageSquare />Ask AI about this judgment</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CitationList({ title, items, onOpen }: { title: string; items: CiteRef[]; onOpen?: (doc: KanoonDocRef) => void }) {
  return (
    <div>
      <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">{title} ({items.length})</h3>
      {!items.length ? <p className="text-sm text-muted-foreground">None listed for this judgment.</p> : (
        <ul className="divide-y rounded border">
          {items.map((c) => (
            <li key={c.tid} className="flex items-start gap-2 px-3 py-2">
              <div className="flex-1 min-w-0">
                <a href={c.url} target="_blank" rel="noreferrer" className="text-sm font-medium hover:underline">{c.title}</a>
                {c.court && <div className="text-[11px] text-muted-foreground">{c.court}</div>}
              </div>
              {onOpen && <Button size="sm" variant="ghost" onClick={() => onOpen({ tid: c.tid, title: c.title, court: c.court, date: null, url: c.url })}>Read</Button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

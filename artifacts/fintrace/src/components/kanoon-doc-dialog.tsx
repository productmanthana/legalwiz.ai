import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, Loader2, MessageSquare } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/common";
import { JudgmentChat } from "@/components/judgment-chat";
import { errMsg } from "@/lib/format";

export type KanoonDocRef = { tid: string; title: string; court: string | null; date: string | null; url: string };

type DocState = { loading: boolean; text?: string; title?: string; court?: string | null; date?: string | null; url?: string; cached?: boolean; error?: string };

/**
 * Reads a judgment inside the app. The first open downloads and stores it;
 * every later open is served from the database at no cost.
 */
export function KanoonDocDialog({ doc, onClose }: { doc: KanoonDocRef | null; onClose: () => void }) {
  const [state, setState] = useState<DocState>({ loading: false });
  const [chat, setChat] = useState(false);

  useEffect(() => {
    if (!doc) { setState({ loading: false }); setChat(false); return; }
    let alive = true;
    setState({ loading: true });
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/doc/${encodeURIComponent(doc.tid)}`, { credentials: "include" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "This judgment could not be opened");
        if (alive) setState({ loading: false, text: body.doc.text, title: body.doc.title, court: body.doc.court, date: body.doc.date, url: body.doc.url, cached: body.cached });
      } catch (e) {
        if (alive) setState({ loading: false, error: errMsg(e) });
      }
    })();
    return () => { alive = false; };
  }, [doc?.tid]);

  const meta = { title: state.title ?? doc?.title ?? "", court: state.court ?? doc?.court ?? null, date: state.date ?? doc?.date ?? null, url: state.url ?? doc?.url ?? null, summary: null };

  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl p-0 gap-0">
        <DialogHeader className="p-4 border-b">
          <DialogTitle className="font-display font-medium text-lg pr-6">{meta.title}</DialogTitle>
          <DialogDescription className="flex items-center gap-2 flex-wrap">
            {[meta.court, meta.date].filter(Boolean).join(" · ") || "Judgment"}
            {state.cached && <Tag tone="teal">Stored — no cost</Tag>}
          </DialogDescription>
        </DialogHeader>

        {chat ? (
          <div className="h-[70vh] flex flex-col">
            <div className="px-4 py-2 border-b"><Button size="sm" variant="ghost" onClick={() => setChat(false)}><ArrowLeft />Back to judgment</Button></div>
            <JudgmentChat judgment={meta} className="flex-1" prompts={["Summarise this judgment", "What was the holding and reasoning?", "How is it relevant to a DA case?"]} />
          </div>
        ) : (
          <>
            <div className="h-[62vh] overflow-y-auto p-5" data-testid="kanoon-doc-text">
              {state.loading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Opening the judgment…</p>
                : state.error ? <p className="text-sm text-destructive">{state.error}</p>
                : <div className="text-sm whitespace-pre-wrap leading-relaxed font-serif">{state.text}</div>}
            </div>
            <div className="border-t p-3 flex flex-wrap gap-2 justify-end">
              {meta.url && <Button variant="outline" size="sm" asChild><a href={meta.url} target="_blank" rel="noreferrer"><ExternalLink />Open on Indian Kanoon</a></Button>}
              <Button size="sm" onClick={() => setChat(true)} disabled={!state.text} data-testid="button-doc-ask-ai"><MessageSquare />Ask AI about this judgment</Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

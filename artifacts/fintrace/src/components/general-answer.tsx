import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Download, ExternalLink, FileText, Loader2, MessageSquare, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ListenButton } from "@/components/voice";
import { Markdown } from "@/components/markdown";
import { DraftFillTable } from "@/components/draft-fill-table";
import { LegalDocView, type LegalDocument } from "@/components/legal-doc-view";
import { fdatetime, errMsg } from "@/lib/format";
import { downloadFile } from "@/lib/download";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL;
const EXPORTS = [{ f: "docx", label: "Word" }, { f: "pdf", label: "PDF" }, { f: "xlsx", label: "Excel" }];

/**
 * A general-mode (no case) answer: same document view, editing and Word/PDF/Excel downloads as a
 * case answer. The answer lives only in this chat, so edits are kept here and sent with each export.
 */
export function GeneralAnswer({ question, content, createdAt, sources, onEdit }: {
  question: string;
  content: string;
  createdAt: string;
  sources?: { title: string; url: string }[];
  onEdit: (content: string) => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(content);
  const [busy, setBusy] = useState<string | null>(null);
  const docQ = useQuery({
    queryKey: ["general-document", question, content, createdAt],
    queryFn: async () => {
      const res = await fetch(`${base}api/legal-chat/document`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, answer: content, createdAt }),
      });
      if (!res.ok) throw new Error("Could not load the document view");
      return (await res.json()) as { document: LegalDocument; drafting: boolean };
    },
    staleTime: Infinity,
  });
  const [view, setView] = useState<"doc" | "chat" | null>(null);
  const showDoc = !editing && !!docQ.data && (view ?? (docQ.data.drafting ? "doc" : "chat")) === "doc";

  const download = async (format: string) => {
    setBusy(format);
    try { await downloadFile(`${base}api/legal-chat/export`, { question, answer: content, createdAt, format }); }
    catch (e) { toast({ title: "Download failed", description: errMsg(e), variant: "destructive" }); }
    finally { setBusy(null); }
  };

  const tab = (active: boolean) => cn("inline-flex items-center gap-1 rounded px-2 py-0.5", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground");
  const chip = "inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary disabled:opacity-60";

  return (
    <div className={cn("min-w-0 rounded-lg px-4 py-3 bg-muted/50 border", editing || showDoc ? "w-full" : "max-w-[92%]")}>
      {editing ? (
        <div className="space-y-2">
          <Textarea rows={16} className="resize-y min-h-40 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} data-testid="textarea-edit-general-answer" />
          <div className="flex items-center gap-2">
            <Button size="sm" disabled={!draft.trim()} onClick={() => { onEdit(draft); setEditing(false); toast({ title: "Answer saved" }); }} data-testid="button-save-general-answer">
              <Check className="h-3.5 w-3.5" />Save
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setDraft(content); setEditing(false); }} data-testid="button-cancel-general-answer">
              <X className="h-3.5 w-3.5" />Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          {docQ.data && (
            <div className="mb-2 inline-flex rounded-md border bg-card p-0.5 text-[11px] font-medium" role="tablist">
              <button type="button" role="tab" aria-selected={showDoc} onClick={() => setView("doc")} className={tab(showDoc)} data-testid="button-general-view-document">
                <FileText className="h-3 w-3" />Document (as exported)
              </button>
              <button type="button" role="tab" aria-selected={!showDoc} onClick={() => setView("chat")} className={tab(!showDoc)} data-testid="button-general-view-chat">
                <MessageSquare className="h-3 w-3" />Chat view
              </button>
            </div>
          )}
          {showDoc ? <LegalDocView doc={docQ.data!.document} /> : <Markdown content={content} />}
          <DraftFillTable content={content} onApply={(filled) => { onEdit(filled); toast({ title: "Details put into the document" }); }} />
          {!!sources?.length && (
            <div className="flex flex-col gap-0.5 pt-2 mt-2 border-t">
              <span className="text-[11px] text-muted-foreground">Sources</span>
              {sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 truncate">
                  <ExternalLink className="h-3 w-3 shrink-0" />{s.title}
                </a>
              ))}
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <span className="text-[10px] text-muted-foreground">{fdatetime(createdAt)}</span>
        {!editing && (
          <>
            <ListenButton text={content} lang={localStorage.getItem("assistant-lang") || "en"} />
            <button type="button" onClick={() => { setDraft(content); setEditing(true); }} className={chip} data-testid="button-edit-general-answer">
              <Pencil className="h-3 w-3" />Edit
            </button>
          </>
        )}
      </div>
      {!editing && (
        <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t">
          <span className="text-[11px] text-muted-foreground mr-1 inline-flex items-center gap-1"><Download className="h-3 w-3" />Download</span>
          {EXPORTS.map(({ f, label }) => (
            <button key={f} type="button" onClick={() => download(f)} disabled={busy !== null} className={chip} data-testid={`link-export-general-${f}`}>
              {busy === f && <Loader2 className="h-3 w-3 animate-spin" />}{label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

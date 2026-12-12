import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, CloudOff, Download, FileText, Languages, Loader2, MessageSquare, Pencil, X } from "lucide-react";
import type { AssistantMessage } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tag } from "@/components/common";
import { ListenButton } from "@/components/voice";
import { Markdown } from "@/components/markdown";
import { DraftFillTable } from "@/components/draft-fill-table";
import { LegalDocView, type LegalDocument } from "@/components/legal-doc-view";
import { KanoonAttribution } from "@/components/kanoon-attribution";
import { SourcePages } from "@/components/source-pages";
import { fdatetime, errMsg } from "@/lib/format";
import { downloadFile } from "@/lib/download";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL;

const EXPORTS = [{ f: "xlsx", label: "Excel" }, { f: "docx", label: "Word" }, { f: "pdf", label: "PDF" }];

function ExportLinks({ caseId, messageId }: { caseId: number; messageId: number }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const get = async (f: string) => {
    setBusy(f);
    try { await downloadFile(`${base}api/cases/${caseId}/assistant/messages/${messageId}/export?format=${f}`); }
    catch (e) { toast({ title: "Download failed", description: errMsg(e), variant: "destructive" }); }
    finally { setBusy(null); }
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-2 pt-2 border-t">
      <span className="text-[11px] text-muted-foreground mr-1 inline-flex items-center gap-1"><Download className="h-3 w-3" />Download</span>
      {EXPORTS.map(({ f, label }) => (
        <button key={f} type="button" onClick={() => get(f)} disabled={busy !== null}
          className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary disabled:opacity-60" data-testid={`link-export-answer-${f}`}>{busy === f && <Loader2 className="h-3 w-3 animate-spin" />}{label}</button>
      ))}
    </div>
  );
}

/**
 * One AI answer. It can be corrected in place (Save keeps the edit as the answer)
 * and rewritten in another language without losing its structure or links.
 */
export function AssistantAnswer({ caseId, m, lang, langLabel, onChanged }: {
  caseId: number;
  m: AssistantMessage;
  lang: string;
  langLabel: string;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.content);
  const [busy, setBusy] = useState<"save" | "convert" | null>(null);
  // The same document the PDF/Word export lays out; drafts open in this view by default.
  const docQ = useQuery({
    queryKey: ["assistant-document", caseId, m.id, m.content],
    queryFn: async () => {
      const res = await fetch(`${base}api/cases/${caseId}/assistant/messages/${m.id}/document`, { credentials: "include" });
      if (!res.ok) throw new Error("Could not load the document view");
      return (await res.json()) as { document: LegalDocument; drafting: boolean };
    },
    enabled: m.available !== false,
    staleTime: Infinity,
  });
  const [view, setView] = useState<"doc" | "chat" | null>(null);
  const showDoc = !editing && !!docQ.data && (view ?? (docQ.data.drafting ? "doc" : "chat")) === "doc";

  const save = async (content = draft, done = "Answer saved") => {
    if (!content.trim()) return;
    setBusy("save");
    try {
      const res = await fetch(`${base}api/cases/${caseId}/assistant/messages/${m.id}`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Save failed");
      setEditing(false);
      onChanged();
      toast({ title: done });
    } catch (e) {
      toast({ title: "Could not save the answer", description: errMsg(e), variant: "destructive" });
    } finally { setBusy(null); }
  };

  const convert = async () => {
    setBusy("convert");
    try {
      const res = await fetch(`${base}api/cases/${caseId}/assistant/messages/${m.id}/convert`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language: lang }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Conversion failed");
      setEditing(false);
      onChanged();
      toast({ title: `Answer converted to ${langLabel}` });
    } catch (e) {
      toast({ title: "Could not convert the answer", description: errMsg(e), variant: "destructive" });
    } finally { setBusy(null); }
  };

  return (
    <div className={cn("min-w-0 rounded-lg px-3.5 py-2.5 bg-muted/60 border", editing || showDoc ? "w-full" : "max-w-[85%]")}>
      {m.available === false && <div className="flex items-center gap-2 mb-1.5"><Tag><CloudOff className="h-3 w-3" />AI unavailable</Tag></div>}
      {editing ? (
        <div className="space-y-2">
          <Textarea rows={16} className="resize-y min-h-40 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} data-testid="textarea-edit-answer" />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => save()} disabled={busy !== null || !draft.trim()} data-testid="button-save-answer">
              {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setDraft(m.content); setEditing(false); }} disabled={busy !== null} data-testid="button-cancel-edit-answer">
              <X className="h-3.5 w-3.5" />Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          {docQ.data && (
            <div className="mb-2 inline-flex rounded-md border bg-card p-0.5 text-[11px] font-medium" role="tablist">
              <button type="button" role="tab" aria-selected={showDoc} onClick={() => setView("doc")} className={cn("inline-flex items-center gap-1 rounded px-2 py-0.5", showDoc ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")} data-testid="button-view-document">
                <FileText className="h-3 w-3" />Document (as exported)
              </button>
              <button type="button" role="tab" aria-selected={!showDoc} onClick={() => setView("chat")} className={cn("inline-flex items-center gap-1 rounded px-2 py-0.5", !showDoc ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")} data-testid="button-view-chat">
                <MessageSquare className="h-3 w-3" />Chat view
              </button>
            </div>
          )}
          {showDoc ? <LegalDocView doc={docQ.data!.document} /> : <Markdown content={m.content} />}
          {m.available !== false && <DraftFillTable content={m.content} onApply={(filled) => save(filled, "Details put into the document")} />}
          {/indiankanoon\.org|legal-kanoon\/doc/.test(m.content) && <KanoonAttribution className="mt-2" />}
          {!!m.citations?.length && <SourcePages citations={m.citations} />}
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <span className="text-[10px] text-muted-foreground">{fdatetime(m.createdAt)}</span>
        {!editing && (
          <>
            <button type="button" onClick={() => { setDraft(m.content); setEditing(true); }} disabled={busy !== null}
              className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary disabled:opacity-60" data-testid="button-edit-answer">
              <Pencil className="h-3 w-3" />Edit
            </button>
            <ListenButton text={m.content} lang={lang} />
            <button type="button" onClick={convert} disabled={busy !== null}
              className={cn("inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary disabled:opacity-60")} data-testid="button-convert-answer">
              {busy === "convert" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Languages className="h-3 w-3" />}Convert to {langLabel}
            </button>
          </>
        )}
      </div>
      {!editing && m.available !== false && <ExportLinks caseId={caseId} messageId={m.id} />}
    </div>
  );
}

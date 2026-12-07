import { useState } from "react";
import { Check, CloudOff, Download, Languages, Loader2, Pencil, X } from "lucide-react";
import type { AssistantMessage } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tag } from "@/components/common";
import { Markdown } from "@/components/markdown";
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

  const save = async () => {
    if (!draft.trim()) return;
    setBusy("save");
    try {
      const res = await fetch(`${base}api/cases/${caseId}/assistant/messages/${m.id}`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: draft }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Save failed");
      setEditing(false);
      onChanged();
      toast({ title: "Answer saved" });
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
    <div className={cn("min-w-0 rounded-lg px-3.5 py-2.5 bg-muted/60 border", editing ? "w-full" : "max-w-[85%]")}>
      {m.available === false && <div className="flex items-center gap-2 mb-1.5"><Tag><CloudOff className="h-3 w-3" />AI unavailable</Tag></div>}
      {editing ? (
        <div className="space-y-2">
          <Textarea rows={16} className="resize-y min-h-40 font-mono text-xs" value={draft} onChange={(e) => setDraft(e.target.value)} data-testid="textarea-edit-answer" />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={save} disabled={busy !== null || !draft.trim()} data-testid="button-save-answer">
              {busy === "save" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}Save
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setDraft(m.content); setEditing(false); }} disabled={busy !== null} data-testid="button-cancel-edit-answer">
              <X className="h-3.5 w-3.5" />Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Markdown content={m.content} />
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

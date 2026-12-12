import { useLayoutEffect, useRef, useState } from "react";
import { FileText, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DraftPicker, draftRequest, type DraftType } from "@/components/draft-picker";
import { MicButton } from "@/components/voice";

/**
 * Message box for the assistant. Picking a paper from the drafting library shows it as a chip above
 * the input, so the box stays free for the user's facts; the full drafting request is built on send.
 */
export function AssistantComposer({
  value,
  onChange,
  onSend,
  busy,
  general,
  placeholder,
  note,
  lang = "en",
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  general: boolean;
  placeholder: string;
  note: string;
  /** Language for speaking a question (app language code). */
  lang?: string;
}) {
  const [draft, setDraft] = useState<DraftType | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Grow with the text up to the max height, then scroll inside the box.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value, draft]);

  const canSend = !busy && (!!draft || !!value.trim());
  const submit = () => {
    if (!canSend) return;
    onSend(draft ? draftRequest(draft, value, general) : value);
    setDraft(null);
  };

  return (
    <div className="border-t px-4 py-3 space-y-1.5">
      <form
        className="rounded-xl border bg-background shadow-xs transition focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        {draft && (
          <div className="flex items-start gap-2 border-b bg-muted/40 px-3 py-2 rounded-t-xl" data-testid="chip-draft">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--teal))]" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{draft.name}</div>
              <div className="truncate text-[11px] text-muted-foreground">{draft.basis}</div>
            </div>
            <button type="button" onClick={() => setDraft(null)} className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Remove document type" data-testid="button-clear-draft">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder={draft ? "Add the parties, dates and facts (optional) — anything missing is left as [to be inserted]" : placeholder}
          className="thin-scroll block w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-sm leading-6 outline-none placeholder:text-muted-foreground min-h-[44px] overflow-y-auto"
          data-testid="input-assistant"
        />
        <div className="flex items-center justify-between gap-2 px-1.5 pb-1.5">
          <div className="flex items-center gap-1.5">
            <DraftPicker onPick={(t) => { setDraft(t); ref.current?.focus(); }} disabled={busy} />
            <MicButton lang={lang} disabled={busy} value={value} onChange={onChange} />
          </div>
          <Button type="submit" size="icon" disabled={!canSend} className="h-8 w-8 rounded-lg" aria-label={draft ? "Draft document" : "Send"} data-testid="button-send">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
      <p className="px-1 text-[11px] text-muted-foreground">{note}</p>
    </div>
  );
}

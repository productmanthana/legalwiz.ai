import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Gavel, Loader2, MessageCircle, Send, Sparkles, Trash2, UserRound } from "lucide-react";
import { type Case } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CaseLayout, access, useCaseId } from "@/components/case-layout";
import { AiBadge, ConfirmButton, EmptyState, Field, LoadingRows, Notice, Panel, nativeSelect } from "@/components/common";
import { Markdown } from "@/components/markdown";
import { ListenButton, MicButton } from "@/components/voice";
import { errMsg, fdatetime } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { CLIENT_LANGS, del, post, prepKey, usePrep, type Prep } from "@/lib/practice";

const chip = "inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary";

function SavedList({ items, current, onPick, onDelete, canEdit }: { items: Prep[]; current: number | null; onPick: (p: Prep) => void; onDelete: (p: Prep) => void; canEdit: boolean }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((p) => (
        <span key={p.id} className={cn("inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-0.5 text-xs", current === p.id ? "border-primary bg-primary/5 text-primary" : "bg-card")}>
          <button type="button" onClick={() => onPick(p)} className="max-w-[220px] truncate" title={fdatetime(p.createdAt)} data-testid={`button-prep-${p.id}`}>{p.title}</button>
          {canEdit && <ConfirmButton trigger={<button type="button" className="rounded-full p-0.5 text-muted-foreground hover:text-destructive" aria-label="Delete"><Trash2 className="h-3 w-3" /></button>} title="Delete this?" description="It is removed from this case." confirmLabel="Delete" onConfirm={() => onDelete(p)} />}
        </span>
      ))}
    </div>
  );
}

function useRemove(caseId: number, kind: Prep["kind"], after: (p: Prep) => void) {
  const qc = useQueryClient(); const { toast } = useToast();
  return async (p: Prep) => {
    try { await del(`prep/${p.id}`); await qc.invalidateQueries({ queryKey: prepKey(caseId, kind) }); after(p); }
    catch (e) { toast({ title: "Could not delete", description: errMsg(e), variant: "destructive" }); }
  };
}

function Brief({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const q = usePrep(caseId, "brief"); const qc = useQueryClient(); const { toast } = useToast();
  const [focus, setFocus] = useState(""); const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const shown = q.data?.find((p) => p.id === sel) ?? q.data?.[0];
  const remove = useRemove(caseId, "brief", (p) => { if (sel === p.id) setSel(null); });
  const make = async () => {
    setBusy(true);
    try { const p = await post<Prep>(`cases/${caseId}/prep/brief`, { focus: focus || undefined }); await qc.invalidateQueries({ queryKey: prepKey(caseId, "brief") }); setSel(p.id); }
    catch (e) { toast({ title: "Hearing brief failed", description: errMsg(e), variant: "destructive" }); }
    setBusy(false);
  };
  return (
    <Panel title="Hearing brief" description="Facts, issues, arguments, the other side's case, likely questions from the Bench and documents to carry — built from this case's documents and hearing diary.">
      {canEdit && (
        <div className="flex flex-wrap items-end gap-2 mb-3">
          <Field label="What is the next hearing for?" className="flex-1 min-w-[240px]"><Input value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. Arguments on regular bail; cross of PW-2" data-testid="input-brief-focus" /></Field>
          <Button onClick={make} disabled={busy} data-testid="button-make-brief">{busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{busy ? "Preparing… (about a minute)" : "Prepare brief"}</Button>
        </div>
      )}
      <SavedList items={q.data ?? []} current={shown?.id ?? null} onPick={(p) => setSel(p.id)} onDelete={remove} canEdit={canEdit} />
      {q.isLoading ? <LoadingRows rows={3} /> : !shown ? (
        <EmptyState icon={<Gavel className="h-6 w-6" />} title="No brief yet" body="Add the hearing diary and upload the case papers first for the best brief." />
      ) : (
        <div className="mt-3 rounded-lg border p-4" data-testid="text-brief">
          <div className="mb-2 flex flex-wrap items-center gap-2"><AiBadge label="AI draft — check against the record" /><span className="text-[11px] text-muted-foreground">{fdatetime(shown.createdAt)}</span>
            <button type="button" className={chip} onClick={() => { navigator.clipboard.writeText(shown.data.markdown ?? ""); toast({ title: "Copied" }); }}><Copy className="h-3 w-3" />Copy</button>
            <ListenButton text={shown.data.markdown ?? ""} lang="en" />
          </div>
          <div className="prose-sm text-sm"><Markdown content={shown.data.markdown ?? ""} /></div>
        </div>
      )}
    </Panel>
  );
}

function MockCourt({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const q = usePrep(caseId, "mock"); const qc = useQueryClient(); const { toast } = useToast();
  const [sel, setSel] = useState<number | null>(null);
  const [side, setSide] = useState("Petitioner / Applicant"); const [stage, setStage] = useState("");
  const [answer, setAnswer] = useState(""); const [busy, setBusy] = useState(false);
  const session = q.data?.find((p) => p.id === sel) ?? null;
  const remove = useRemove(caseId, "mock", (p) => { if (sel === p.id) setSel(null); });
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [session?.data.turns?.length, session?.data.feedback]);
  const call = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const p = await post<Prep>(`cases/${caseId}/prep/mock`, body);
      qc.setQueryData<Prep[]>(prepKey(caseId, "mock"), (old) => [p, ...(old ?? []).filter((x) => x.id !== p.id)]);
      setSel(p.id); setAnswer("");
    } catch (e) { toast({ title: "The Bench could not respond", description: errMsg(e), variant: "destructive" }); }
    setBusy(false);
  };
  return (
    <Panel title="Mock court" description="Practise before the hearing. The AI sits as the judge, asks one question at a time from your case papers, and gives feedback at the end.">
      <SavedList items={q.data ?? []} current={sel} onPick={(p) => setSel(p.id)} onDelete={remove} canEdit={canEdit} />
      {!session ? (
        canEdit ? (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[200px_1fr_auto] items-end">
            <Field label="You appear for">
              <select className={nativeSelect + " w-full"} value={side} onChange={(e) => setSide(e.target.value)} data-testid="select-mock-side">
                {["Petitioner / Applicant", "Respondent", "Accused", "Prosecution / State", "Plaintiff", "Defendant", "Appellant", "Complainant"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Stage of hearing"><Input value={stage} onChange={(e) => setStage(e.target.value)} placeholder="e.g. Arguments on anticipatory bail" data-testid="input-mock-stage" /></Field>
            <Button onClick={() => call({ side, stage: stage || undefined })} disabled={busy} data-testid="button-start-mock">{busy ? <Loader2 className="animate-spin" /> : <Gavel />}Start session</Button>
          </div>
        ) : <p className="mt-3 text-sm text-muted-foreground">Pick a saved session to read it.</p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="text-xs text-muted-foreground">Appearing for <b>{session.data.side}</b> · {session.data.stage} · <button type="button" className="underline" onClick={() => setSel(null)}>new session</button></div>
          <div className="max-h-[480px] overflow-y-auto thin-scroll space-y-2.5 rounded-lg border bg-muted/20 p-3" data-testid="list-mock-turns">
            {session.data.turns?.map((t, i) => (
              <div key={i} className={cn("flex gap-2", t.role === "advocate" && "flex-row-reverse")}>
                <div className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full", t.role === "judge" ? "bg-primary text-primary-foreground" : "bg-[hsl(var(--teal))]/15 text-[hsl(var(--teal))]")}>{t.role === "judge" ? <Gavel className="h-3.5 w-3.5" /> : <UserRound className="h-3.5 w-3.5" />}</div>
                <div className={cn("max-w-[80%] rounded-lg px-3 py-2 text-sm", t.role === "judge" ? "bg-card border" : "bg-primary/5")}>
                  <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t.role === "judge" ? "Bench" : "You"}</div>
                  {t.text}
                  {t.role === "judge" && <div className="mt-1"><ListenButton text={t.text} lang="en" /></div>}
                </div>
              </div>
            ))}
            {busy && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />The Bench is considering…</div>}
            {session.data.feedback && (
              <div className="rounded-lg border-2 border-[hsl(var(--teal))]/40 bg-card p-3" data-testid="text-mock-feedback">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-[hsl(var(--teal))]">Feedback from the Bench</div>
                <div className="text-sm"><Markdown content={session.data.feedback} /></div>
              </div>
            )}
            <div ref={end} />
          </div>
          {canEdit && !session.data.ended && (
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (answer.trim()) call({ prepId: session.id, answer }); }}>
              <Textarea rows={2} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Your answer to the Bench… (or tap the mic and speak)" className="flex-1" data-testid="input-mock-answer"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (answer.trim()) call({ prepId: session.id, answer }); } }} />
              <div className="flex flex-col gap-1.5">
                <MicButton lang="en" disabled={busy} value={answer} onChange={setAnswer} />
                <Button type="submit" size="icon" className="h-8 w-8" disabled={busy || !answer.trim()} aria-label="Answer" data-testid="button-mock-answer"><Send className="h-4 w-4" /></Button>
              </div>
              <Button type="button" variant="outline" disabled={busy} onClick={() => call({ prepId: session.id, end: true })} data-testid="button-end-mock">End & get feedback</Button>
            </form>
          )}
        </div>
      )}
    </Panel>
  );
}

function ClientUpdate({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const q = usePrep(caseId, "client_update"); const qc = useQueryClient(); const { toast } = useToast();
  const [lang, setLang] = useState("en"); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const shown = q.data?.find((p) => p.id === sel) ?? q.data?.[0];
  const remove = useRemove(caseId, "client_update", (p) => { if (sel === p.id) setSel(null); });
  const make = async () => {
    setBusy(true);
    try { const p = await post<Prep>(`cases/${caseId}/prep/client-update`, { language: lang, note: note || undefined }); await qc.invalidateQueries({ queryKey: prepKey(caseId, "client_update") }); setSel(p.id); }
    catch (e) { toast({ title: "Client update failed", description: errMsg(e), variant: "destructive" }); }
    setBusy(false);
  };
  const text = shown?.data.markdown ?? "";
  return (
    <Panel title="Client update" description="A short, simple message for your client about the last hearing and the next date — in their language, ready for WhatsApp.">
      {canEdit && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[180px_1fr_auto] items-end mb-3">
          <Field label="Client's language">
            <select className={nativeSelect + " w-full"} value={lang} onChange={(e) => setLang(e.target.value)} data-testid="select-client-language">
              {CLIENT_LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
            </select>
          </Field>
          <Field label="Anything to add (optional)"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Bring original sale deed on the next date" data-testid="input-client-note" /></Field>
          <Button onClick={make} disabled={busy} data-testid="button-make-client-update">{busy ? <Loader2 className="animate-spin" /> : <MessageCircle />}Write update</Button>
        </div>
      )}
      <SavedList items={q.data ?? []} current={shown?.id ?? null} onPick={(p) => setSel(p.id)} onDelete={remove} canEdit={canEdit} />
      {shown ? (
        <div className="mt-3 rounded-lg border p-4" data-testid="text-client-update">
          <div className="whitespace-pre-wrap text-sm leading-relaxed">{text}</div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={chip} onClick={() => { navigator.clipboard.writeText(text); toast({ title: "Copied" }); }} data-testid="button-copy-client-update"><Copy className="h-3 w-3" />Copy</button>
            <a className={chip} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" data-testid="link-whatsapp"><MessageCircle className="h-3 w-3" />Share on WhatsApp</a>
            <ListenButton text={text} lang={shown.data.language ?? "en"} />
          </div>
        </div>
      ) : !q.isLoading && <p className="text-sm text-muted-foreground mt-2">Record the latest hearing in the Hearings tab, then write the update.</p>}
    </Panel>
  );
}

function Body({ c }: { c: Case }) {
  const caseId = useCaseId();
  const a = access(c);
  const [tab, setTab] = useState<"brief" | "mock" | "client">("brief");
  const tabs = [{ k: "brief", label: "Hearing brief" }, { k: "mock", label: "Mock court" }, { k: "client", label: "Client update" }] as const;
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border bg-card p-0.5" role="tablist">
        {tabs.map((t) => (
          <button key={t.k} type="button" role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)}
            className={cn("rounded-md px-3 py-1.5 text-sm font-medium", tab === t.k ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")} data-testid={`tab-prep-${t.k}`}>{t.label}</button>
        ))}
      </div>
      {tab === "brief" && <Brief caseId={caseId} canEdit={a.canEdit} />}
      {tab === "mock" && <MockCourt caseId={caseId} canEdit={a.canEdit} />}
      {tab === "client" && <ClientUpdate caseId={caseId} canEdit={a.canEdit} />}
      <Notice tone="brass">AI preparation material for the advocate, drawn from this case's papers. Check every fact and authority against the record before relying on it in court.</Notice>
    </div>
  );
}

export default function CasePrep() {
  return <CaseLayout>{(c) => <Body c={c} />}</CaseLayout>;
}

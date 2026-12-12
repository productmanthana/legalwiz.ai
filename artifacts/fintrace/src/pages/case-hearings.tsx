import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Gavel, Pencil, Plus, Trash2 } from "lucide-react";
import { type Case } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { CaseLayout, access, useCaseId } from "@/components/case-layout";
import { ConfirmButton, EmptyState, ErrorState, Field, LoadingRows, Panel, Tag } from "@/components/common";
import { LimitationCalculator, type LimitationResult } from "@/components/limitation-calculator";
import { errMsg, fdate } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { daysUntil, del, hearingsKey, limitationsKey, patch, post, useHearings, useLimitations, type Hearing, type Limitation } from "@/lib/practice";

type Form = { hearingDate: string; court: string; bench: string; stage: string; outcome: string; nextDate: string; nextPurpose: string };
const blank: Form = { hearingDate: "", court: "", bench: "", stage: "", outcome: "", nextDate: "", nextPurpose: "" };

function HearingDialog({ caseId, editing, open, onClose, last }: { caseId: number; editing: Hearing | null; open: boolean; onClose: () => void; last?: Hearing }) {
  const qc = useQueryClient(); const { toast } = useToast();
  const [f, setF] = useState<Form>(blank);
  const [busy, setBusy] = useState(false);
  const [seeded, setSeeded] = useState<number | "new" | null>(null);
  const seedKey = editing ? editing.id : "new";
  if (open && seeded !== seedKey) {
    setSeeded(seedKey);
    setF(editing
      ? { hearingDate: editing.hearingDate, court: editing.court ?? "", bench: editing.bench ?? "", stage: editing.stage ?? "", outcome: editing.outcome ?? "", nextDate: editing.nextDate ?? "", nextPurpose: editing.nextPurpose ?? "" }
      : { ...blank, hearingDate: last?.nextDate ?? "", court: last?.court ?? "", bench: last?.bench ?? "", stage: last?.nextPurpose ?? "" });
  }
  if (!open && seeded !== null) setSeeded(null);
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      if (editing) await patch(`hearings/${editing.id}`, f); else await post(`cases/${caseId}/hearings`, f);
      await qc.invalidateQueries({ queryKey: hearingsKey(caseId) });
      onClose();
    } catch (e) { toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }); }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{editing ? "Edit hearing" : "Add hearing"}</DialogTitle><DialogDescription>Record what happened on a date and when the matter is listed next.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Hearing date"><Input type="date" value={f.hearingDate} onChange={set("hearingDate")} data-testid="input-hearing-date" /></Field>
          <Field label="Stage / purpose"><Input value={f.stage} onChange={set("stage")} placeholder="e.g. Arguments on bail" data-testid="input-hearing-stage" /></Field>
          <Field label="Court"><Input value={f.court} onChange={set("court")} placeholder="e.g. High Court of Karnataka" data-testid="input-hearing-court" /></Field>
          <Field label="Bench / judge"><Input value={f.bench} onChange={set("bench")} placeholder="e.g. Court Hall 12" data-testid="input-hearing-bench" /></Field>
          <Field label="What happened / order passed" className="sm:col-span-2"><Textarea rows={3} value={f.outcome} onChange={set("outcome")} data-testid="input-hearing-outcome" /></Field>
          <Field label="Next date"><Input type="date" value={f.nextDate} onChange={set("nextDate")} data-testid="input-hearing-next" /></Field>
          <Field label="Next date for"><Input value={f.nextPurpose} onChange={set("nextPurpose")} placeholder="e.g. Evidence of PW-3" data-testid="input-hearing-next-purpose" /></Field>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy || !f.hearingDate} data-testid="button-save-hearing">Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Diary({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const q = useHearings(caseId); const qc = useQueryClient(); const { toast } = useToast();
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<Hearing | null>(null);
  const rows = q.data ?? [];
  const next = rows[0]?.nextDate ?? null;
  const remove = async (h: Hearing) => {
    try { await del(`hearings/${h.id}`); await qc.invalidateQueries({ queryKey: hearingsKey(caseId) }); }
    catch (e) { toast({ title: "Could not delete", description: errMsg(e), variant: "destructive" }); }
  };
  return (
    <Panel title="Hearings & orders" description="Each date, what happened, and the next date. The next date shows on your dashboard."
      actions={canEdit && <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }} data-testid="button-add-hearing"><Plus />Add hearing</Button>}>
      {next && (
        <div className="mb-3 flex items-center gap-2 rounded-md bg-[hsl(var(--teal))]/10 px-3 py-2 text-sm" data-testid="text-next-hearing">
          <CalendarDays className="h-4 w-4 text-[hsl(var(--teal))]" />
          Next hearing: <span className="font-semibold">{fdate(next)}</span>{rows[0]?.nextPurpose && <span className="text-muted-foreground">— {rows[0].nextPurpose}</span>}
          <Tag tone={daysUntil(next) <= 3 ? "brass" : "teal"} className="ml-auto">{daysUntil(next) < 0 ? "date passed — add what happened" : daysUntil(next) === 0 ? "today" : `in ${daysUntil(next)} days`}</Tag>
        </div>
      )}
      {q.isLoading ? <LoadingRows rows={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !rows.length ? (
        <EmptyState icon={<Gavel className="h-6 w-6" />} title="No hearings recorded" body="Add each hearing date with the order passed. The AI uses this diary for hearing briefs and client updates." />
      ) : (
        <ol className="relative border-l pl-5 space-y-4" data-testid="list-hearings">
          {rows.map((h) => (
            <li key={h.id} className="relative" data-testid={`row-hearing-${h.id}`}>
              <span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full border-2 border-[hsl(var(--teal))] bg-background" />
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">{fdate(h.hearingDate)}</span>
                {h.stage && <Tag tone="navy">{h.stage}</Tag>}
                {(h.court || h.bench) && <span className="text-xs text-muted-foreground">{[h.court, h.bench].filter(Boolean).join(" · ")}</span>}
                {canEdit && (
                  <span className="ml-auto flex gap-1">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => { setEditing(h); setOpen(true); }} aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                    <ConfirmButton trigger={<Button size="icon" variant="ghost" className="h-7 w-7" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></Button>} title="Delete this hearing?" description="The entry is removed from the diary." confirmLabel="Delete" onConfirm={() => remove(h)} />
                  </span>
                )}
              </div>
              {h.outcome && <p className="mt-1 text-sm whitespace-pre-wrap">{h.outcome}</p>}
              {h.nextDate && <p className="mt-1 text-xs text-muted-foreground">Next: {fdate(h.nextDate)}{h.nextPurpose ? ` — ${h.nextPurpose}` : ""}</p>}
            </li>
          ))}
        </ol>
      )}
      <HearingDialog caseId={caseId} editing={editing} open={open} onClose={() => setOpen(false)} last={rows[0]} />
    </Panel>
  );
}

function Limitations({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const q = useLimitations(caseId); const qc = useQueryClient(); const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: limitationsKey(caseId) });
  const save = async (r: LimitationResult) => {
    setSaving(true);
    try { await post(`cases/${caseId}/limitations`, { ruleKey: r.rule?.key ?? "custom", label: r.label, provision: r.provision, startDate: r.startDate, excludedDays: r.excludedDays, deadline: r.deadline }); await refresh(); toast({ title: "Saved", description: `Last date ${fdate(r.deadline)} added to this case and your dashboard.` }); }
    catch (e) { toast({ title: "Could not save", description: errMsg(e), variant: "destructive" }); }
    setSaving(false);
  };
  const act = async (l: Limitation, status?: string) => {
    try { if (status) await patch(`limitations/${l.id}`, { status }); else await del(`limitations/${l.id}`); await refresh(); }
    catch (e) { toast({ title: "Could not update", description: errMsg(e), variant: "destructive" }); }
  };
  return (
    <Panel title="Limitation dates" description="Work out the last date to file and keep it on this case. Open dates show on the dashboard.">
      {q.data && q.data.length > 0 && (
        <div className="mb-4 divide-y rounded-md border" data-testid="list-limitations">
          {q.data.map((l) => {
            const left = daysUntil(l.deadline);
            return (
              <div key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm" data-testid={`row-limitation-${l.id}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{l.label}</div>
                  <div className="text-xs text-muted-foreground">{l.provision ?? "Custom period"} · from {fdate(l.startDate)}{l.excludedDays ? ` · ${l.excludedDays} days excluded` : ""}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">{fdate(l.deadline)}</div>
                  {l.status === "open"
                    ? <Tag tone={left < 0 ? "danger" : left <= 7 ? "brass" : "teal"}>{left < 0 ? `expired ${-left}d ago` : left === 0 ? "today" : `${left} days left`}</Tag>
                    : <Tag tone="muted">{l.status}</Tag>}
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    {l.status === "open" ? <Button size="sm" variant="outline" onClick={() => act(l, "filed")} data-testid={`button-filed-${l.id}`}>Mark filed</Button> : <Button size="sm" variant="ghost" onClick={() => act(l, "open")}>Reopen</Button>}
                    <ConfirmButton trigger={<Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Delete"><Trash2 className="h-3.5 w-3.5" /></Button>} title="Delete this date?" description="It will no longer show as an alert." confirmLabel="Delete" onConfirm={() => act(l)} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <LimitationCalculator onSave={canEdit ? save : undefined} saving={saving} />
    </Panel>
  );
}

function Body({ c }: { c: Case }) {
  const caseId = useCaseId();
  const a = access(c);
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Diary caseId={caseId} canEdit={a.canEdit} />
      <Limitations caseId={caseId} canEdit={a.canEdit} />
    </div>
  );
}

export default function CaseHearings() {
  return <CaseLayout>{(c) => <Body c={c} />}</CaseLayout>;
}

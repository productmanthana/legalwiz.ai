import { useEffect, useState } from "react";
import { Bell, BellOff, Plus, Loader2, BookOpen, RefreshCw, Trash2, Gavel, Check, ExternalLink } from "lucide-react";
import { useCreateLegalReference } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Panel, Tag, Notice, Field, nativeSelect, EmptyState, LoadingRows, ErrorState, ConfirmButton } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { errMsg, fdate, fdatetime } from "@/lib/format";
import { KANOON_COURT_GROUPS, courtLabel } from "@/lib/kanoon-filters";
import { KanoonDocDialog, type KanoonDocRef } from "@/components/kanoon-doc-dialog";

type Watch = { id: number; caseId: number; query: string; doctypes: string | null; lastHearingDate: string | null; lastCheckedAt: string | null; lastSeenDate: string | null; enabled: boolean };
type Alert = { id: number; watchId: number; tid: string; title: string; court: string | null; publishDate: string | null; url: string; summary: string | null };
type Data = { watches: Watch[]; alerts: Alert[]; configured: boolean };
type PackResult = { tid: string; title: string; court: string | null; date: string | null; url: string; summary: string | null };
type Pack = { loading: boolean; from?: string; to?: string; results?: PackResult[]; found?: number; error?: string; query?: string };

const base = import.meta.env.BASE_URL;

/**
 * Case watch: one automatic Indian Kanoon search a day per legal issue, limited
 * to judgments published since the last check, plus the night-before hearing pack.
 */
export function CaseWatchPanel({ caseId, canEdit }: { caseId: number; canEdit: boolean }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [pack, setPack] = useState<Pack | null>(null);
  const [openDoc, setOpenDoc] = useState<KanoonDocRef | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const { toast } = useToast();
  const cr = useCreateLegalReference();

  const [query, setQuery] = useState("");
  const [doctypes, setDoctypes] = useState("");
  const [hearing, setHearing] = useState("");
  const [creating, setCreating] = useState(false);

  const load = async () => {
    try {
      const res = await fetch(`${base}api/cases/${caseId}/legal-watch`, { credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not load the case watch");
      setData(body);
      setError(null);
    } catch (e) {
      setError(e);
    }
  };
  useEffect(() => { void load(); }, [caseId]);

  const fail = (e: unknown) => toast({ title: "Failed", description: errMsg(e), variant: "destructive" });

  const create = async () => {
    if (query.trim().length < 3) return;
    setCreating(true);
    try {
      const res = await fetch(`${base}api/cases/${caseId}/legal-watch`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: query.trim(), doctypes: doctypes || null, lastHearingDate: hearing || null }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not create the watch");
      setQuery(""); setDoctypes(""); setHearing("");
      await load();
    } catch (e) { fail(e); } finally { setCreating(false); }
  };

  const patch = async (w: Watch, body: Record<string, unknown>) => {
    setBusy(w.id);
    try {
      const res = await fetch(`${base}api/legal-watch/${w.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error ?? "Could not update the watch");
      await load();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const remove = async (w: Watch) => {
    setBusy(w.id);
    try {
      const res = await fetch(`${base}api/legal-watch/${w.id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok && res.status !== 204) {
        const out = await res.json();
        throw new Error(out.error ?? "Could not remove the watch");
      }
      await load();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const runNow = async (w: Watch) => {
    setBusy(w.id);
    try {
      const res = await fetch(`${base}api/legal-watch/${w.id}/run`, { method: "POST", credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The watch could not run");
      toast({ title: body.skipped ? "Already up to date" : `${body.added} new judgment(s)`, description: body.skipped ? "Nothing new since the last check." : `Searched judgments published ${fdate(body.from)} to ${fdate(body.to)}.` });
      await load();
    } catch (e) { fail(e); } finally { setBusy(null); }
  };

  const hearingPack = async (w: Watch) => {
    setPack({ loading: true, query: w.query });
    try {
      const res = await fetch(`${base}api/legal-watch/${w.id}/hearing-pack`, { method: "POST", credentials: "include" });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "The hearing pack could not be prepared");
      setPack({ loading: false, from: body.from, to: body.to, results: body.results, found: body.found, query: w.query });
    } catch (e) {
      setPack({ loading: false, error: errMsg(e), query: w.query });
    }
  };

  const add = (r: { title: string; court: string | null; publishDate: string | null; url: string; summary: string | null }) =>
    cr.mutate(
      { data: { sourceType: "judgment", title: r.title, court: r.court, decisionDate: r.publishDate, sourceUrl: r.url, summary: r.summary, categories: [], bindingStatus: "not_assessed" } },
      { onSuccess: () => { setAdded((s) => new Set(s).add(r.url)); toast({ title: "Added to the legal library" }); }, onError: fail },
    );

  if (error) return <ErrorState error={error} onRetry={load} />;
  if (!data) return <LoadingRows rows={3} />;

  return (
    <>
      <Panel title={<span className="flex items-center gap-1.5"><Bell className="h-4 w-4" />Case watch — daily legal alerts</span>}
        description="One automatic Indian Kanoon search a day on this case's legal issues, limited to judgments published since the last check. Paused watches cost nothing.">
        {!data.configured && <div className="mb-3"><Notice tone="brass">Indian Kanoon is not configured on this workspace, so watches cannot run.</Notice></div>}

        {canEdit && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto_auto] mb-4 items-end">
            <Field label="Legal issues to watch"><Input placeholder="e.g. disproportionate assets known sources of income pension" value={query} onChange={(e) => setQuery(e.target.value)} data-testid="input-watch-query" /></Field>
            <Field label="Court or tribunal">
              <select className={nativeSelect} value={doctypes} onChange={(e) => setDoctypes(e.target.value)} data-testid="select-watch-doctypes">
                {KANOON_COURT_GROUPS.map((g) => (
                  <optgroup key={g.label} label={g.label}>{g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</optgroup>
                ))}
              </select>
            </Field>
            <Field label="Last hearing date"><Input type="date" value={hearing} onChange={(e) => setHearing(e.target.value)} data-testid="input-hearing-date" /></Field>
            <Button onClick={create} disabled={creating || query.trim().length < 3} data-testid="button-create-watch">{creating ? <Loader2 className="animate-spin" /> : <Plus />}Add watch</Button>
          </div>
        )}

        {!data.watches.length ? <EmptyState icon={<Bell className="h-6 w-6" />} title="No watch on this case" body={canEdit ? "Add the legal issues the court will argue, and the platform checks for new judgments once a day." : "No legal issues are being watched on this case."} /> : (
          <div className="space-y-3" data-testid="watch-list">
            {data.watches.map((w) => (
              <div key={w.id} className="rounded border p-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="flex-1 min-w-[220px]">
                    <div className="text-sm font-medium">{w.query}</div>
                    <div className="text-[11px] text-muted-foreground">{courtLabel(w.doctypes)} · checked {w.lastCheckedAt ? fdatetime(w.lastCheckedAt) : "never"} · new since {fdate(w.lastSeenDate ?? w.lastHearingDate)}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {w.enabled ? <Tag tone="teal">Active</Tag> : <Tag tone="muted"><BellOff className="mr-1 inline h-3 w-3" />Paused</Tag>}
                    {canEdit && <>
                      <Button size="sm" variant="outline" onClick={() => runNow(w)} disabled={busy === w.id || !data.configured} data-testid={`button-run-watch-${w.id}`}>{busy === w.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}Check now</Button>
                      <Button size="sm" variant="outline" onClick={() => hearingPack(w)} disabled={!data.configured} data-testid={`button-hearing-pack-${w.id}`}><Gavel />Hearing pack</Button>
                      <Button size="sm" variant="ghost" onClick={() => patch(w, { enabled: !w.enabled })} disabled={busy === w.id} data-testid={`button-toggle-watch-${w.id}`}>{w.enabled ? <BellOff /> : <Bell />}{w.enabled ? "Pause" : "Resume"}</Button>
                      <ConfirmButton title="Remove this watch?" description="Its stored alerts are removed too." confirmLabel="Remove" onConfirm={() => remove(w)} trigger={<Button size="icon" variant="ghost" className="h-8 w-8" data-testid={`button-delete-watch-${w.id}`}><Trash2 /></Button>} />
                    </>}
                  </div>
                </div>
                {canEdit && (
                  <div className="mt-2 flex items-end gap-2">
                    <Field label="Last hearing date" className="max-w-[200px]"><Input type="date" value={w.lastHearingDate ?? ""} onChange={(e) => patch(w, { lastHearingDate: e.target.value })} data-testid={`input-watch-hearing-${w.id}`} /></Field>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mt-4" title="New judgments on this case's issues" description="Delivered by the daily check. Read one, or add it to the shared legal library.">
        {!data.alerts.length ? <EmptyState icon={<Gavel className="h-6 w-6" />} title="No alerts yet" body="New judgments appear here after a watch runs." /> : (
          <ul className="divide-y" data-testid="alert-list">
            {data.alerts.slice(0, 30).map((a) => (
              <li key={a.id} className="py-3 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="font-medium">{a.title}</div>
                  <div className="text-xs text-muted-foreground">{[a.court, fdate(a.publishDate)].filter(Boolean).join(" · ")}</div>
                  {a.summary && <p className="text-sm mt-1 line-clamp-2">{a.summary}</p>}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Button size="sm" variant="outline" onClick={() => setOpenDoc({ tid: a.tid, title: a.title, court: a.court, date: a.publishDate, url: a.url })} data-testid={`button-read-alert-${a.tid}`}><BookOpen />Read</Button>
                  <Button size="sm" variant="ghost" disabled={added.has(a.url) || cr.isPending} onClick={() => add(a)}>{added.has(a.url) ? <><Check />Added</> : <><Plus />Add to library</>}</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={!!pack} onOpenChange={(o) => !o && setPack(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display font-medium text-xl">Night-before hearing pack</DialogTitle>
            <DialogDescription>
              Research part: judgments on “{pack?.query}” published {fdate(pack?.from)} to {fdate(pack?.to)}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {pack?.loading ? <p className="text-sm text-muted-foreground flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Preparing the pack…</p>
              : pack?.error ? <p className="text-sm text-destructive">{pack.error}</p>
              : !pack?.results?.length ? <p className="text-sm text-muted-foreground">No judgments published since the last hearing date.</p>
              : <ul className="divide-y">{pack.results.map((r) => (
                  <li key={r.tid} className="py-3 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="font-medium">{r.title}</div>
                      <div className="text-xs text-muted-foreground">{[r.court, fdate(r.date)].filter(Boolean).join(" · ")}</div>
                      {r.summary && <p className="text-sm mt-1 line-clamp-2">{r.summary}</p>}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => setOpenDoc({ tid: r.tid, title: r.title, court: r.court, date: r.date, url: r.url, query: pack.query })}><BookOpen />Read</Button>
                      <Button size="sm" variant="ghost" asChild><a href={r.url} target="_blank" rel="noreferrer"><ExternalLink />Source</a></Button>
                    </div>
                  </li>
                ))}</ul>}
          </div>
        </DialogContent>
      </Dialog>

      <KanoonDocDialog doc={openDoc} onClose={() => setOpenDoc(null)} onOpen={setOpenDoc} />
    </>
  );
}

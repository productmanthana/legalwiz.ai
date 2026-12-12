import { useEffect, useState } from "react";
import { Redirect } from "wouter";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Panel, LoadingRows, Notice, Tag, nativeSelect } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type Brief = { id: number; title: string; summary: string | null; url: string | null; court: string | null; state: string | null; publishedOn: string | null; active: boolean };
type Draft = { title: string; summary: string; url: string; court: string; state: string; publishedOn: string; active: boolean };

const EMPTY: Draft = { title: "", summary: "", url: "", court: "", state: "", publishedOn: "", active: true };
const api = `${import.meta.env.BASE_URL}api`;

/** Super admin only: the news briefs shown on the public home page, per state. */
export default function Briefs() {
  const me = useGetMe();
  if (me.isLoading) return <LoadingRows rows={6} />;
  if (!me.data?.isSuperAdmin) return <Redirect to="/dashboard" />;
  return <BriefsPage />;
}

function BriefsPage() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Brief[] | null>(null);
  const [states, setStates] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [list, st] = await Promise.all([
        fetch(`${api}/briefs/admin`, { credentials: "include" }),
        fetch(`${api}/briefs/states`, { credentials: "include" }),
      ]);
      const body = await list.json().catch(() => ({}));
      if (!list.ok) throw new Error(body.error ?? "Could not load briefs");
      setRows(body as Brief[]);
      const s = await st.json().catch(() => ({ states: [] }));
      setStates((s as { states?: string[] }).states ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load briefs");
    }
  };

  useEffect(() => { void load(); }, []);

  const save = async () => {
    if (!draft || !draft.title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(editing ? `${api}/briefs/${editing}` : `${api}/briefs`, {
        method: editing ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, state: draft.state || null, publishedOn: draft.publishedOn || null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not save");
      toast({ title: editing ? "Brief updated" : "Brief added", description: "It is live on the home page for the chosen audience." });
      setDraft(null); setEditing(null);
      await load();
    } catch (e) {
      toast({ title: "Could not save", description: e instanceof Error ? e.message : "Try again", variant: "destructive" });
    } finally { setBusy(false); }
  };

  const remove = async (b: Brief) => {
    if (!window.confirm(`Remove "${b.title}" from the home page?`)) return;
    const res = await fetch(`${api}/briefs/${b.id}`, { method: "DELETE", credentials: "include" });
    if (!res.ok) {
      toast({ title: "Could not remove", description: "Try again", variant: "destructive" });
      return;
    }
    toast({ title: "Brief removed" });
    await load();
  };

  const edit = (b: Brief) => {
    setEditing(b.id);
    setDraft({ title: b.title, summary: b.summary ?? "", url: b.url ?? "", court: b.court ?? "", state: b.state ?? "", publishedOn: b.publishedOn ?? "", active: b.active });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Home page"
        title="Latest judgments & news"
        description="The live judgments come from Indian Kanoon automatically. Anything you add here appears on the public home page for the audience you choose."
        actions={<Button onClick={() => { setEditing(null); setDraft({ ...EMPTY }); }} data-testid="button-add-brief"><Plus /> Add brief</Button>}
      />

      {error && <ErrorLine message={error} />}

      {draft && (
        <Panel className="mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold">{editing ? "Edit brief" : "New brief"}</div>
            <button type="button" onClick={() => { setDraft(null); setEditing(null); }} aria-label="Close"><X className="h-4 w-4 text-muted-foreground" /></button>
          </div>
          <div className="grid grid-cols-1 gap-3">
            <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Headline
              <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Supreme Court settles the margin in DA cases" data-testid="input-brief-title" />
            </label>
            <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Summary (optional)
              <Textarea rows={2} value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} placeholder="One or two lines a reader can scan." data-testid="input-brief-summary" />
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Link (optional)
                <Input value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://" data-testid="input-brief-url" />
              </label>
              <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Court or source (optional)
                <Input value={draft.court} onChange={(e) => setDraft({ ...draft, court: e.target.value })} placeholder="Karnataka High Court" data-testid="input-brief-court" />
              </label>
              <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Show to
                <select className={nativeSelect} value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} data-testid="select-brief-state">
                  <option value="">Everyone (all India)</option>
                  {states.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="grid grid-cols-1 gap-1 text-xs text-muted-foreground">Date (optional)
                <Input type="date" value={draft.publishedOn} onChange={(e) => setDraft({ ...draft, publishedOn: e.target.value })} data-testid="input-brief-date" />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} data-testid="checkbox-brief-active" /> Live on the home page
            </label>
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} disabled={busy || !draft.title.trim()} data-testid="button-save-brief">{busy ? "Saving…" : editing ? "Save changes" : "Add brief"}</Button>
              <Button variant="outline" onClick={() => { setDraft(null); setEditing(null); }}>Cancel</Button>
            </div>
          </div>
        </Panel>
      )}

      {!rows ? <LoadingRows rows={4} /> : !rows.length ? (
        <Notice>No briefs yet. The home page still shows the latest Karnataka (or the visitor's own High Court) and Supreme Court judgments from Indian Kanoon.</Notice>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {rows.map((b) => (
            <div key={b.id} className="rounded-lg border bg-card p-4 flex items-start justify-between gap-4" data-testid={`brief-${b.id}`}>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{b.title}</span>
                  <Tag tone={b.active ? "teal" : "muted"}>{b.active ? "Live" : "Hidden"}</Tag>
                  <Tag>{b.state ?? "All India"}</Tag>
                  {b.publishedOn && <span className="text-[11px] text-muted-foreground">{b.publishedOn}</span>}
                </div>
                {b.summary && <p className="text-sm text-muted-foreground mt-1">{b.summary}</p>}
                {b.url && <a href={b.url} target="_blank" rel="noreferrer" className="text-xs underline text-muted-foreground break-all">{b.url}</a>}
              </div>
              <div className="flex gap-1 shrink-0">
                <Button variant="outline" size="sm" onClick={() => edit(b)} data-testid={`button-edit-brief-${b.id}`}><Pencil /></Button>
                <Button variant="outline" size="sm" onClick={() => remove(b)} data-testid={`button-delete-brief-${b.id}`}><Trash2 /></Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return <div className={cn("mb-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive")}>{message}</div>;
}

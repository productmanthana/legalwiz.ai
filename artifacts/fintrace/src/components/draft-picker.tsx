import { useEffect, useMemo, useState } from "react";
import { FileText, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type DraftType = { id: string; name: string; category: string; forum: string; basis: string };
type Library = { categories: string[]; types: DraftType[] };

/**
 * The papers a chamber drafts, grouped by area of practice. Picking one fills the composer with a
 * request for that document, so the assistant writes the complete paper rather than a note about it.
 */
/** The full request sent to the assistant for a picked paper plus whatever facts the user typed. */
export function draftRequest(t: DraftType, facts: string, general: boolean): string {
  const f = facts.trim();
  const base = general
    ? `Prepare a complete ${t.name} (${t.basis}). Write the document itself, ready to file, with every mandatory part of that paper. Where I have not given a particular, write [to be inserted: <particular>] instead of leaving it out.`
    : `Draft a complete ${t.name} (${t.basis}) for this case. Write the document itself, ready to file, with every mandatory part of that paper. Where the case record does not supply a particular, write [to be inserted: <particular>] instead of leaving it out.`;
  return f ? `${base}\n\nFacts and instructions:\n${f}` : base;
}

export function DraftPicker({ onPick, disabled }: { onPick: (t: DraftType) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [lib, setLib] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open || lib || failed) return;
    let live = true;
    fetch(`${import.meta.env.BASE_URL}api/draft-library`, { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<Library>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (live) setLib(d); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [open, lib, failed]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out: { category: string; items: DraftType[] }[] = [];
    for (const t of lib?.types ?? []) {
      if (term && !`${t.name} ${t.basis} ${t.category} ${t.forum}`.toLowerCase().includes(term)) continue;
      const g = out.find((x) => x.category === t.category);
      if (g) g.items.push(t); else out.push({ category: t.category, items: [t] });
    }
    return out;
  }, [lib, q]);

  const pick = (t: DraftType) => {
    onPick(t);
    setOpen(false);
    setQ("");
  };

  return (
    <div className="relative">
      <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-muted-foreground hover:text-foreground" onClick={() => setOpen((v) => !v)} disabled={disabled} data-testid="button-draft-picker">
        <FileText className="h-4 w-4" /> Draft a document
      </Button>
      {open && (
        <div className="absolute bottom-full left-0 z-20 mb-2 w-[min(560px,calc(100vw-2rem))] rounded-lg border bg-card shadow-lg" data-testid="panel-draft-picker">
          <div className="flex items-center gap-2 border-b p-2">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search plaint, bail, appeal, notice, deed…" className="h-8 border-0 shadow-none focus-visible:ring-0" data-testid="input-draft-search" />
            <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4 text-muted-foreground" /></button>
          </div>
          <div className="thin-scroll max-h-80 overflow-y-auto p-2">
            {failed ? <p className="p-3 text-sm text-muted-foreground">The document library could not be loaded.</p>
              : !lib ? <p className="p-3 text-sm text-muted-foreground">Loading…</p>
              : !groups.length ? <p className="p-3 text-sm text-muted-foreground">No document matches that search.</p>
              : groups.map((g) => (
                <div key={g.category} className="mb-2">
                  <div className="px-2 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.category}</div>
                  {g.items.map((t) => (
                    <button key={t.id} type="button" onClick={() => pick(t)} className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted" data-testid={`draft-type-${t.id}`}>
                      <span className="font-medium">{t.name}</span>
                      <span className="block text-[11px] text-muted-foreground">{t.basis}</span>
                    </button>
                  ))}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}

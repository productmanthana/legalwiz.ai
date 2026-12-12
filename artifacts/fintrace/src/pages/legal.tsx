import { useState } from "react";
import { Plus, Pencil, Search, ShieldCheck, Scale, BookMarked } from "lucide-react";
import {
  useListLegalReferences, useCreateLegalReference, useUpdateLegalReference, useVerifyLegalReference, getListLegalReferencesQueryKey,
  type LegalReference, type LegalReferenceInput, type LegalVerificationInputVerificationStatus,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { LoadingRows, ErrorState, EmptyState, Panel, useInvalidate, nativeSelect, Field } from "@/components/common";
import { EntityFormDialog, type FieldDef } from "@/components/entity-form";
import { LegalCard } from "@/components/legal-card";
import { LegalOnlineResults } from "@/components/legal-online-results";
import { KanoonUsage } from "@/components/kanoon-usage";
import { LEGAL_CATEGORIES, human, errMsg, opts } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const FIELDS: FieldDef[] = [
  { name: "title", label: "Title", required: true, full: true },
  { name: "sourceType", label: "Source type", type: "select", options: opts(["judgment", "statute", "circular", "rule", "notification"]) },
  { name: "bindingStatus", label: "Binding status", type: "select", options: opts(["binding", "persuasive", "not_assessed"]) },
  { name: "court", label: "Court / issuing body" }, { name: "decisionDate", label: "Decision date", type: "date" },
  { name: "caseNumber", label: "Case number" }, { name: "citation", label: "Citation" },
  { name: "provision", label: "Provision" }, { name: "sourceUrl", label: "Source URL" },
  { name: "categories", label: "Categories (comma separated)", full: true, hint: LEGAL_CATEGORIES.join(", ") },
  { name: "legalIssue", label: "Legal issue", type: "textarea" }, { name: "principle", label: "Principle", type: "textarea" },
  { name: "summary", label: "Summary", type: "textarea" }, { name: "relevantParagraphs", label: "Relevant paragraphs" }, { name: "subsequentTreatment", label: "Subsequent treatment" },
];

export default function Legal() {
  const [tab, setTab] = useState<"search" | "saved">("search");
  const [s, setS] = useState("");
  const [libSearch, setLibSearch] = useState("");
  const [cat, setCat] = useState(""); const [st, setSt] = useState(""); const [vs, setVs] = useState("");
  const q = useListLegalReferences({
    search: tab === "saved" ? (libSearch || undefined) : undefined,
    category: tab === "saved" ? (cat || undefined) : undefined,
    sourceType: tab === "saved" ? (st || undefined) : undefined,
    verificationStatus: tab === "saved" ? (vs || undefined) : undefined,
  });
  const cr = useCreateLegalReference(); const up = useUpdateLegalReference(); const ver = useVerifyLegalReference();
  const inv = useInvalidate(); const { toast } = useToast();
  const [form, setForm] = useState<{ open: boolean; edit?: LegalReference }>({ open: false });
  const [vf, setVf] = useState<LegalReference | null>(null); const [vStatus, setVStatus] = useState<LegalVerificationInputVerificationStatus>("verified"); const [vNote, setVNote] = useState("");
  const refresh = () => inv(getListLegalReferencesQueryKey());
  const fail = (e: unknown) => toast({ title: "Failed", description: errMsg(e), variant: "destructive" });
  const savedCount = q.data?.length ?? 0;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Legal references</h1>
          <div className="inline-flex rounded-md border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("search")}
              className={cn("inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors", tab === "search" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              data-testid="tab-judgment-search"
            >
              <Scale className="h-3.5 w-3.5" />Judgment search
            </button>
            <button
              type="button"
              onClick={() => setTab("saved")}
              className={cn("inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-medium transition-colors", tab === "saved" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}
              data-testid="tab-saved-library"
            >
              <BookMarked className="h-3.5 w-3.5" />Saved library{savedCount > 0 ? ` (${savedCount})` : ""}
            </button>
          </div>
        </div>
        <Button size="sm" onClick={() => setForm({ open: true })} data-testid="button-add-reference"><Plus />Add reference</Button>
      </div>

      <KanoonUsage />

      {tab === "search" ? (
        <LegalOnlineResults query={s} onQueryChange={setS} onAdded={refresh} />
      ) : (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Filter saved title, citation, principle" value={libSearch} onChange={(e) => setLibSearch(e.target.value)} data-testid="input-search-saved" />
            </div>
            <select className={nativeSelect} value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{LEGAL_CATEGORIES.map((x) => <option key={x} value={x}>{human(x)}</option>)}</select>
            <select className={nativeSelect} value={st} onChange={(e) => setSt(e.target.value)}><option value="">All sources</option>{["judgment", "statute", "circular", "rule", "notification"].map((x) => <option key={x} value={x}>{human(x)}</option>)}</select>
            <select className={nativeSelect} value={vs} onChange={(e) => setVs(e.target.value)} data-testid="filter-verification"><option value="">Any verification</option>{["verified", "unverified", "disputed"].map((x) => <option key={x} value={x}>{human(x)}</option>)}</select>
          </div>
          {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data?.length ? (
            <Panel><EmptyState icon={<BookMarked className="h-6 w-6" />} title="No saved references yet" body="Search judgments and click Add to library, or add a reference manually." /></Panel>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 stagger">{q.data.map((r) => (
              <LegalCard key={r.id} r={r} actions={<>
                <Button size="icon" variant="ghost" className="h-7 w-7" title="Record verification" onClick={() => { setVf(r); setVStatus("verified"); setVNote(""); }} data-testid={`button-verify-${r.id}`}><ShieldCheck /></Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setForm({ open: true, edit: r })} data-testid={`button-edit-reference-${r.id}`}><Pencil /></Button>
              </>} />
            ))}</div>
          )}
        </>
      )}

      <EntityFormDialog open={form.open} onOpenChange={(o) => setForm({ open: o, edit: form.edit })} title={form.edit ? "Edit reference" : "Add legal reference"} wide fields={FIELDS}
        description="New references start as unverified."
        initial={form.edit ? { ...(form.edit as unknown as Record<string, unknown>), categories: form.edit.categories.join(", ") } : { sourceType: "judgment", bindingStatus: "not_assessed" }} pending={cr.isPending || up.isPending}
        onSubmit={(v) => {
          const data = { ...v, categories: String(v.categories ?? "").split(",").map((x) => x.trim()).filter(Boolean) } as unknown as LegalReferenceInput;
          const cb = { onSuccess: () => { setForm({ open: false }); refresh(); }, onError: fail };
          form.edit ? up.mutate({ referenceId: form.edit.id, data }, cb) : cr.mutate({ data }, cb);
        }} />
      <Dialog open={!!vf} onOpenChange={(o) => !o && setVf(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle className="font-display font-medium text-xl">Record verification</DialogTitle><DialogDescription>{vf?.title}</DialogDescription></DialogHeader>
          <Field label="Status"><select className={nativeSelect} value={vStatus} onChange={(e) => setVStatus(e.target.value as LegalVerificationInputVerificationStatus)} data-testid="select-verification">{["verified", "unverified", "disputed"].map((x) => <option key={x} value={x}>{human(x)}</option>)}</select></Field>
          <Field label="Note"><Textarea rows={3} value={vNote} placeholder="Checked against SCC online; para 14 confirmed." onChange={(e) => setVNote(e.target.value)} data-testid="input-verification-note" /></Field>
          <DialogFooter><Button variant="outline" onClick={() => setVf(null)}>Cancel</Button>
            <Button disabled={ver.isPending} data-testid="button-save-verification" onClick={() => vf && ver.mutate({ referenceId: vf.id, data: { verificationStatus: vStatus, note: vNote } }, { onSuccess: () => { setVf(null); refresh(); }, onError: fail })}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

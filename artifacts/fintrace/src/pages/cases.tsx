import { useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Plus, Search, FolderOpen, ChevronRight, Landmark } from "lucide-react";
import { useListCases, useCreateCase, useGetMe, getListCasesQueryKey, getGetDashboardSummaryQueryKey, type CaseInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, EmptyState, ErrorState, LoadingRows, StatusBadge, DemoBadge, Tag, useInvalidate, nativeSelect, Notice } from "@/components/common";
import { EntityFormDialog } from "@/components/entity-form";
import { CASE_FIELDS } from "@/lib/fields";
import { CASE_TYPES, CASE_TYPE_SHORT, CASE_STATUSES, caseTypeTone, fdate, human, errMsg, isFinancialCaseType } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const QUICK_CHIPS = [
  { value: "", label: "All" },
  { value: "civil_suit", label: "Civil" },
  { value: "criminal_matter", label: "Criminal" },
  { value: "writ_petition", label: "Writ" },
  { value: "family_matrimonial", label: "Family" },
  { value: "commercial_corporate", label: "Commercial" },
  { value: "lokayukta_da", label: "Lokayukta DA" },
  { value: "income_tax_scrutiny", label: "Income Tax" },
];

export default function Cases() {
  const { data: me } = useGetMe();
  const inv = me?.workspace === "investigation";
  const focus = new URLSearchParams(useSearch()).get("focus");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [caseType, setCaseType] = useState("");
  const params = { search: search || undefined, status: status || undefined, caseType: caseType || undefined };
  const q = useListCases(params);
  const allQ = useListCases({});
  const create = useCreateCase();
  const invalidate = useInvalidate();
  const [open, setOpen] = useState(false);
  const [, nav] = useLocation();
  const { toast } = useToast();
  const suffix = focus === "queries" ? "/queries" : focus === "responses" ? "/queries" : "";

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of allQ.data ?? []) map.set(c.caseType, (map.get(c.caseType) ?? 0) + 1);
    return map;
  }, [allQ.data]);

  return (
    <div>
      <PageHeader
        eyebrow="Matters Register"
        title={inv ? "Assigned investigations" : "My cases"}
        description={inv ? "Cases explicitly shared with you. Financial data is read-only; you may raise queries and record assessments." : "Every matter across courts, tribunals, and authorities — organised by practice area."}
        actions={!inv && <>
          <Button onClick={() => setOpen(true)} data-testid="button-create-case"><Plus />New matter</Button>
        </>}
      />
      {focus && <div className="mb-4"><Notice tone="teal">{focus === "queries" ? "Choose a case to manage its queries." : "Choose a case to review submitted responses and record assessments."}</Notice></div>}

      {/* One-click practice-area filter chips */}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {QUICK_CHIPS.map((chip) => {
          const count = chip.value ? (counts.get(chip.value) ?? 0) : (allQ.data?.length ?? 0);
          const active = caseType === chip.value;
          return (
            <button
              key={chip.value || "all"}
              type="button"
              onClick={() => setCaseType(chip.value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                active ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground hover:border-foreground/30",
              )}
              data-testid={`chip-practice-${chip.value || "all"}`}
            >
              <span>{chip.label}</span>
              {count > 0 && <span className={cn("text-[10.5px] num", active ? "text-primary-foreground/80" : "text-muted-foreground/75")}>{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Search matter title, client / party, court, or case / CNR number" value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-search" />
        </div>
        <select className={nativeSelect} value={status} onChange={(e) => setStatus(e.target.value)} data-testid="select-status">
          <option value="">All statuses</option>{CASE_STATUSES.map((s) => <option key={s} value={s}>{human(s)}</option>)}
        </select>
        <select className={nativeSelect} value={caseType} onChange={(e) => setCaseType(e.target.value)} data-testid="select-type">
          <option value="">All practice areas</option>{Object.entries(CASE_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        {q.isLoading ? <div className="p-4"><LoadingRows /></div> : q.isError ? <div className="p-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div> : !q.data?.length ? (
          <EmptyState
            icon={<FolderOpen className="h-6 w-6" />}
            title={search || status || caseType ? "No matters match these filters" : inv ? "No cases have been shared with you" : "No matters yet"}
            body={inv ? "A case owner must share it with your email address as investigator." : "Create your first matter in any practice area — civil, criminal, writ, family, commercial, Lokayukta, or Income Tax."}
            action={!inv && <Button onClick={() => setOpen(true)}><Plus />New matter</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm dense-table">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left">Matter &amp; Ref No.</th>
                  <th className="text-left">Practice Area</th>
                  <th className="text-left">Client / Party</th>
                  <th className="text-left">Court / Forum</th>
                  <th className="text-left">Status</th>
                  <th className="text-left">Modules</th>
                  <th className="text-right">Next Hearing / Due</th>
                  <th />
                </tr>
              </thead>
              <tbody className="stagger">
                {q.data.map((c) => {
                  const hasFin = isFinancialCaseType(c.caseType);
                  return (
                    <tr key={c.id} className="cursor-pointer" onClick={() => nav(`/cases/${c.id}${suffix}`)} data-testid={`row-case-${c.id}`}>
                      <td className="!py-2.5">
                        <div className="flex items-center gap-2">
                          <Link href={`/cases/${c.id}${suffix}`} className="font-medium hover:text-primary" onClick={(e) => e.stopPropagation()}>{c.title}</Link>
                          {c.isDemo && <DemoBadge />}
                        </div>
                        <div className="text-[11px] text-muted-foreground num">{c.referenceNumber ?? `#${c.id}`}{c.legislation ? ` · ${c.legislation}` : ""}</div>
                      </td>
                      <td className="text-xs">
                        <Tag tone={caseTypeTone(c.caseType)}>{CASE_TYPE_SHORT[c.caseType] ?? CASE_TYPES[c.caseType] ?? human(c.caseType)}</Tag>
                      </td>
                      <td className="text-xs">{c.subjectName ?? "—"}</td>
                      <td className="text-xs text-muted-foreground">{c.investigatingAuthority ?? c.jurisdiction ?? "—"}</td>
                      <td><StatusBadge status={c.status} /></td>
                      <td className="text-[11px] text-muted-foreground">
                        {hasFin ? (
                          <span className="inline-flex items-center gap-1 text-foreground/80">
                            <Landmark className="h-3 w-3 text-[hsl(var(--brass))]" />Docs · AI · Financials
                          </span>
                        ) : (
                          <span>Docs · AI</span>
                        )}
                      </td>
                      <td className="text-right num text-xs">{fdate(c.submissionDeadline)}</td>
                      <td className="w-6"><ChevronRight className="h-4 w-4 text-muted-foreground" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EntityFormDialog
        open={open}
        onOpenChange={setOpen}
        title="Open a new matter"
        description="Choose any practice area. Lokayukta and Income Tax fields appear automatically when selected."
        fields={CASE_FIELDS}
        wide
        initial={{ caseType: "civil_suit", status: "open" }}
        pending={create.isPending}
        submitLabel="Create matter"
        onSubmit={(v) => create.mutate({ data: v as unknown as CaseInput }, {
          onSuccess: (c) => { setOpen(false); invalidate(getListCasesQueryKey(), getGetDashboardSummaryQueryKey()); nav(`/cases/${c.id}`); },
          onError: (e) => toast({ title: "Could not create matter", description: errMsg(e), variant: "destructive" }),
        })}
      />
    </div>
  );
}

import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Plus, CalendarClock, FileText, ArrowUpRight, Bot, Scale, Landmark, LayoutGrid, FolderOpen } from "lucide-react";
import {
  useGetDashboardSummary, useGetFinancialOverview, useGetRecentActivity, useGetUpcomingDeadlines, useListCases, useCreateCase, useGetMe,
  getGetDashboardSummaryQueryKey, getListCasesQueryKey, getGetFinancialOverviewQueryKey, getGetRecentActivityQueryKey, getGetUpcomingDeadlinesQueryKey,
  type CaseInput,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader, Panel, Stat, EmptyState, ErrorState, LoadingRows, useInvalidate, Tag, StatusBadge, DemoBadge } from "@/components/common";
import { EntityFormDialog } from "@/components/entity-form";
import { CASE_FIELDS } from "@/lib/fields";
import { CASE_TYPES, CASE_TYPE_SHORT, caseTypeTone, fdate, fdatetime, greetingName, inrCompact, isFinancialCaseType, n, errMsg, human } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { cn } from "@/lib/utils";

export default function Dashboard() {
  const { data: me } = useGetMe();
  const s = useGetDashboardSummary();
  const casesQ = useListCases({});
  const fo = useGetFinancialOverview();
  const act = useGetRecentActivity();
  const dl = useGetUpcomingDeadlines();
  const create = useCreateCase();
  const inv = useInvalidate();
  const [, nav] = useLocation();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"practice" | "financial">("practice");
  const [practiceFilter, setPracticeFilter] = useState<string>("");

  const refreshAll = () => inv(getGetDashboardSummaryQueryKey(), getListCasesQueryKey(), getGetFinancialOverviewQueryKey(), getGetRecentActivityQueryKey(), getGetUpcomingDeadlinesQueryKey());


  const actions = (
    <>
      <Button variant="outline" size="sm" asChild data-testid="button-quick-assistant">
        <Link href="/assistant"><Bot className="h-4 w-4" />AI Assistant</Link>
      </Button>
      <Button variant="outline" size="sm" asChild data-testid="button-quick-legal">
        <Link href="/legal"><Scale className="h-4 w-4" />Legal Research</Link>
      </Button>
      <Button size="sm" onClick={() => setOpen(true)} data-testid="button-create-case">
        <Plus className="h-4 w-4" />New matter
      </Button>
    </>
  );

  const d = s.data;
  const allCases = casesQ.data ?? [];
  const hasCases = (d?.activeCases ?? 0) > 0 || allCases.length > 0;
  const hasFinancialData = useMemo(
    () => allCases.some((c) => isFinancialCaseType(c.caseType)) || (d?.bankAccounts ?? 0) > 0 || (d?.transactions ?? 0) > 0,
    [allCases, d?.bankAccounts, d?.transactions],
  );
  const filteredCases = useMemo(
    () => (practiceFilter ? allCases.filter((c) => c.caseType === practiceFilter) : allCases),
    [allCases, practiceFilter],
  );
  const presentTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of allCases) counts.set(c.caseType, (counts.get(c.caseType) ?? 0) + 1);
    return [...counts.entries()];
  }, [allCases]);

  const greeting = greetingName(me?.displayName);
  const upcomingCount = dl.data?.length ?? 0;

  return (
    <div>
      <PageHeader
        eyebrow={me?.workspace === "investigation" ? "Investigation workspace" : "Chambers workspace"}
        title={`Good to see you${greeting ? `, ${greeting}` : ""}.`}
        description="Every matter across courts, tribunals, and authorities — what needs your attention and what is due next."
        actions={actions}
      />

      {s.isError ? <ErrorState error={s.error} onRetry={() => s.refetch()} /> : s.isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : !hasCases ? (
        <div className="rounded-lg border bg-card ledger-rule">
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No matters on the grid yet"
            body="Open a matter for any Indian forum — civil, criminal, writ, family, commercial, Lokayukta, or Income Tax."
            action={<div className="flex flex-wrap justify-center gap-2">{actions}</div>}
          />
        </div>
      ) : (
        <>
          {/* View mode switcher: universal Practice Overview vs adaptive Financial & Investigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="inline-flex rounded-lg border bg-card p-1 shadow-xs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={view === "practice"}
                onClick={() => setView("practice")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  view === "practice" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                data-testid="tab-dashboard-practice"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Practice Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "financial"}
                onClick={() => setView("financial")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  view === "financial" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                data-testid="tab-dashboard-financial"
              >
                <Landmark className="h-3.5 w-3.5" />
                Financial &amp; Investigation
                {hasFinancialData && (
                  <span className={cn("ml-1 rounded-full px-1.5 py-0.2 text-[10px] num", view === "financial" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    {n(d!.transactions)}
                  </span>
                )}
              </button>
            </div>

            {view === "practice" && presentTypes.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPracticeFilter("")}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    !practiceFilter ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  All ({allCases.length})
                </button>
                {presentTypes.map(([ct, count]) => (
                  <button
                    key={ct}
                    type="button"
                    onClick={() => setPracticeFilter(ct)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      practiceFilter === ct ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {CASE_TYPE_SHORT[ct] ?? human(ct)} ({count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {view === "practice" ? (
            <>
              {/* Universal lawyer KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 stagger">
                <Stat label="Active matters" value={n(d!.activeCases)} />
                <Stat label="Upcoming deadlines" value={n(upcomingCount)} tone={upcomingCount ? "brass" : undefined} />
                <Stat label="Documents vault" value={n(d!.documents)} />
                <Stat label="Pending queries" value={n(d!.pendingQueries)} tone={d!.pendingQueries ? "teal" : undefined} />
                <Stat label="Awaiting review" value={n(d!.responsesAwaitingReview)} />
                <div className="rounded-lg border bg-card px-4 py-3 shadow-xs">
                  <div className="text-[10.5px] uppercase tracking-[0.1em] font-semibold text-muted-foreground">By practice area</div>
                  <div className="mt-1.5 space-y-1">
                    {d!.casesByType.slice(0, 3).map((c) => (
                      <div key={c.caseType} className="flex justify-between gap-2 text-xs">
                        <span className="truncate">{CASE_TYPE_SHORT[c.caseType] ?? CASE_TYPES[c.caseType] ?? human(c.caseType)}</span>
                        <span className="num font-medium">{c.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Primary row: Active Matters + Upcoming Hearings & Deadlines */}
              <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-5 mt-5">
                <Panel
                  title="Active matters"
                  description="Open any matter to view its documents, notes, precedents, AI assistant, or financial modules."
                  actions={<Link href="/cases" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">All matters <ArrowUpRight className="h-3.5 w-3.5" /></Link>}
                >
                  {casesQ.isLoading ? <LoadingRows rows={4} /> : !filteredCases.length ? (
                    <EmptyState icon={<FolderOpen className="h-6 w-6" />} title="No matters in this filter" />
                  ) : (
                    <div className="divide-y">
                      {filteredCases.slice(0, 6).map((c) => (
                        <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 group">
                          <Link href={`/cases/${c.id}`} className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium group-hover:text-primary truncate">{c.title}</span>
                              {c.isDemo && <DemoBadge />}
                              <Tag tone={caseTypeTone(c.caseType)}>{CASE_TYPE_SHORT[c.caseType] ?? human(c.caseType)}</Tag>
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-muted-foreground truncate">
                              {[c.referenceNumber, c.subjectName, c.investigatingAuthority].filter(Boolean).join(" · ") || `Matter #${c.id}`}
                            </div>
                          </Link>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <StatusBadge status={c.status} />
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                              <Link href={`/assistant/${c.id}`} title="Ask AI Assistant about this matter">
                                <Bot className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Panel>

                <Panel title="Upcoming hearings & deadlines" description="Filing deadlines, hearings, and query responses">
                  {dl.isLoading ? <LoadingRows rows={4} /> : dl.isError ? <ErrorState error={dl.error} onRetry={() => dl.refetch()} /> : !dl.data?.length ? (
                    <EmptyState icon={<CalendarClock className="h-6 w-6" />} title="Nothing due" body="Dates appear when matters or queries carry a hearing or due date." />
                  ) : (
                    <div className="divide-y stagger">
                      {dl.data.map((x, i) => {
                        const days = differenceInCalendarDays(parseISO(x.dueDate), new Date());
                        return (
                          <Link key={i} href={x.queryId ? `/cases/${x.caseId}/queries/${x.queryId}` : `/cases/${x.caseId}`} className="flex items-center gap-3 py-2.5 group" data-testid={`link-deadline-${i}`}>
                            <div className="w-12 text-center shrink-0 rounded border py-1">
                              <div className="num text-base leading-none">{fdate(x.dueDate).slice(0, 2)}</div>
                              <div className="text-[9px] uppercase tracking-wider text-muted-foreground mt-0.5">{fdate(x.dueDate).slice(3, 6)}</div>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm truncate group-hover:text-primary">{x.title}</div>
                              <div className="text-[11px] text-muted-foreground truncate">{x.caseTitle} · {human(x.kind)}</div>
                            </div>
                            <Tag tone={days < 0 ? "danger" : days <= 7 ? "brass" : "muted"}>{days < 0 ? `${-days}d overdue` : days === 0 ? "Today" : `${days}d`}</Tag>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </Panel>
              </div>
            </>
          ) : (
            <>
              {/* Financial & Investigation module (Lokayukta DA, Income Tax, bank statement analysis) */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 stagger">
                <Stat label="Bank accounts" value={n(d!.bankAccounts)} />
                <Stat label="Transactions" value={n(d!.transactions)} />
                <Stat label="Awaiting classification" value={n(d!.awaitingClassification)} tone={d!.awaitingClassification ? "brass" : undefined} />
                <Stat label="Awaiting reconciliation" value={n(d!.awaitingReconciliation)} tone={d!.awaitingReconciliation ? "brass" : undefined} />
                <Stat label="Missing documents" value={n(d!.missingDocuments)} hint="High-value, no support linked" tone={d!.missingDocuments ? "danger" : undefined} />
                <Stat label="Financial years" value={n(d!.financialYears.length)} hint={d!.financialYears.length ? `${d!.financialYears[0]} – ${d!.financialYears[d!.financialYears.length - 1]}` : "—"} />
              </div>

              <div className="mt-5">
                <Panel title="Financial overview by financial year" description="Gross credits and debits across all financial, Income Tax, and Lokayukta matters, before reconciliation adjustments.">
                  {fo.isLoading ? <Skeleton className="h-64" /> : fo.isError ? <ErrorState error={fo.error} onRetry={() => fo.refetch()} /> : !fo.data?.length ? (
                    <EmptyState title="No bank statements imported yet" body="Open a Lokayukta, Income Tax, or financial matter (or enable financial analysis inside any case) to import statements and see year-wise movement." />
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer>
                        <BarChart data={fo.data} barGap={2}>
                          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                          <XAxis dataKey="financialYear" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                          <YAxis tickFormatter={(v) => inrCompact(v)} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))", fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={72} />
                          <Tooltip formatter={(v: number) => inrCompact(v)} cursor={{ fill: "hsl(var(--accent) / .5)" }} contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="credits" name="Credits" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} />
                          <Bar dataKey="debits" name="Debits" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Panel>
              </div>
            </>
          )}

          {/* Bottom row: Case Activity + Recent Documents */}
          <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_1fr] gap-5 mt-5">
            <Panel title="Case activity" description="Every change is logged with who, when and what changed.">
              {act.isLoading ? <LoadingRows /> : act.isError ? <ErrorState error={act.error} onRetry={() => act.refetch()} /> : !act.data?.length ? <EmptyState title="No activity yet" /> : (
                <ol className="relative border-l ml-2 space-y-3 stagger">
                  {act.data.slice(0, 10).map((a) => (
                    <li key={a.id} className="pl-4 relative">
                      <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-[hsl(var(--teal))]" />
                      <div className="text-sm"><span className="font-medium">{a.userName ?? "System"}</span> <span className="text-muted-foreground">{a.summary ?? human(a.action)}</span></div>
                      <div className="text-[11px] text-muted-foreground num">{fdatetime(a.createdAt)}{a.caseTitle ? ` · ${a.caseTitle}` : ""}</div>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
            <Panel title="Recent documents">
              {!d!.recentDocuments?.length ? <EmptyState title="No documents yet" /> : (
                <div className="divide-y">
                  {d!.recentDocuments.map((doc) => (
                    <Link key={doc.id} href={`/cases/${doc.caseId}/documents`} className="flex items-center gap-2 py-2 text-sm hover:text-primary" data-testid={`link-doc-${doc.id}`}>
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" /><span className="truncate flex-1">{doc.name}</span>
                      <span className="text-[11px] text-muted-foreground">{fdate(doc.createdAt)}</span><ArrowUpRight className="h-3.5 w-3.5 opacity-40" />
                    </Link>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </>
      )}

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
          onSuccess: (c) => { setOpen(false); refreshAll(); nav(`/cases/${c.id}`); },
          onError: (e) => toast({ title: "Could not create matter", description: errMsg(e), variant: "destructive" }),
        })}
      />
    </div>
  );
}

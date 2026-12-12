import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ChevronRight, Lock, Eye, Landmark } from "lucide-react";
import { useGetCase, useGetMe, getGetCaseQueryKey, type Case } from "@workspace/api-client-react";
import { DemoBadge, ErrorState, StatusBadge, Tag } from "@/components/common";
import { Skeleton } from "@/components/ui/skeleton";
import { CASE_TYPES, caseTypeTone, human, isFinancialCaseType } from "@/lib/format";
import { cn } from "@/lib/utils";

export function useCaseId(): number {
  const p = useParams<{ caseId: string }>();
  return Number(p.caseId);
}

export function access(c?: Case) {
  const r = c?.accessRole;
  return { canEdit: r === "owner" || r === "editor", isOwner: r === "owner", isInvestigator: r === "investigator", readOnly: r === "reviewer" || r === "investigator" };
}

export function CaseLayout({ children }: { children: (c: Case) => ReactNode }) {
  const caseId = useCaseId();
  const [location] = useLocation();
  const tabsRef = useRef<HTMLElement>(null);
  const { data: me } = useGetMe();
  const inv = me?.workspace === "investigation";
  const q = useGetCase(caseId, { query: { enabled: !!caseId, queryKey: getGetCaseQueryKey(caseId) } });
  // Phones: bring the open tab into view in the sideways-scrolling tab row.
  useEffect(() => {
    const nav = tabsRef.current;
    const el = nav?.querySelector<HTMLElement>("[data-active]");
    if (nav && el) nav.scrollLeft = el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2;
  }, [location, q.data?.id]);
  const finKey = `case-financial-tabs-${caseId}`;
  const [finOptIn, setFinOptIn] = useState<boolean>(() => localStorage.getItem(finKey) === "1");
  const toggleFinOptIn = () => {
    setFinOptIn((prev) => {
      const next = !prev;
      localStorage.setItem(finKey, next ? "1" : "0");
      return next;
    });
  };

  if (q.isLoading) return <div className="space-y-3"><Skeleton className="h-5 w-40" /><Skeleton className="h-9 w-96" /><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const c = q.data;
  const a = access(c);

  const base = `/cases/${caseId}`;
  const isNativeFinancial = isFinancialCaseType(c.caseType);
  const onFinancialRoute = /\/(accounts|transactions|reconciliation|income-expenditure|assets|family|lokayukta|income-tax)(\/|$)/.test(location);
  const showFinancialTabs = isNativeFinancial || finOptIn || onFinancialRoute;

  const tabs = [
    { href: base, label: "Overview" },
    ...(showFinancialTabs
      ? [
          { href: `${base}/accounts`, label: "Accounts" },
          { href: `${base}/transactions`, label: "Transactions" },
          { href: `${base}/reconciliation`, label: inv ? "Discrepancy Analysis" : "Reconciliation" },
          { href: `${base}/income-expenditure`, label: "Income & Expenditure" },
          { href: `${base}/assets`, label: "Assets & Liabilities" },
          { href: `${base}/family`, label: "Family" },
          ...(c.caseType === "lokayukta_da" || c.caseType === "other_financial" || onFinancialRoute
            ? [{ href: `${base}/lokayukta`, label: inv ? "DA & Blind Spots" : "DA Analysis" }]
            : []),
          ...(c.caseType === "income_tax_scrutiny" || c.caseType === "income_tax_assessment" || c.caseType === "lokayukta_da" || c.caseType === "other_financial" || onFinancialRoute
            ? [{ href: `${base}/income-tax`, label: "Income Tax" }]
            : []),
        ]
      : []),
    { href: `${base}/documents`, label: "Documents" },
    ...(inv ? [] : [{ href: `${base}/hearings`, label: "Hearings & Dates" }, { href: `${base}/hearing-prep`, label: "Hearing Prep" }]),
    { href: `${base}/queries`, label: inv ? "Query Management" : isNativeFinancial ? "Queries" : "Notes & Queries" },
    { href: `${base}/legal`, label: inv ? "Legal References" : "Legal Research" },
    { href: `/assistant/${caseId}`, label: "AI Assistant" },
    { href: `${base}/reports`, label: inv ? "Investigation Reports" : "Reports" },
  ];

  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-2">
        <Link href="/cases" className="hover:text-foreground" data-testid="link-breadcrumb-cases">{inv ? "Assigned Investigations" : "My Cases"}</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="truncate">{c.referenceNumber ?? `Case ${c.id}`}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 mb-1">
        <h1 className="text-[26px] font-medium leading-tight" data-testid="text-case-title">{c.title}</h1>
        {c.isDemo && <DemoBadge />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mb-4">
        <Tag tone={caseTypeTone(c.caseType)}>{CASE_TYPES[c.caseType] ?? human(c.caseType)}</Tag>
        <StatusBadge status={c.status} />
        {c.subjectName && <><span className="opacity-40">/</span><span>{isNativeFinancial ? "Subject" : "Client / Party"}: <span className="text-foreground">{c.subjectName}</span></span></>}
        {c.investigatingAuthority && <><span className="opacity-40">/</span><span>{c.investigatingAuthority}</span></>}
        <span className="opacity-40">/</span>
        <Tag tone={a.canEdit ? "teal" : "brass"} data-testid="badge-access-role">{a.canEdit ? null : a.isInvestigator ? <Eye className="h-3 w-3" /> : <Lock className="h-3 w-3" />}Your access: {human(c.accessRole)}</Tag>
      </div>
      <div className="sticky top-12 md:top-0 z-10 -mx-4 md:-mx-8 mb-6 bg-background/92 backdrop-blur border-b">
      <nav ref={tabsRef} className="px-4 md:px-8 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Case sections">
        <div className="flex items-center justify-between gap-2 min-w-max">
          <div className="flex gap-0.5">
            {tabs.map((t) => {
              const active = t.href === base ? location === base : location.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} data-active={active || undefined} data-testid={`tab-${t.label.toLowerCase().replace(/[^a-z]+/g, "-")}`}
                  className={cn("relative px-3 py-2.5 text-[12.5px] transition-colors whitespace-nowrap", active ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground")}>
                  {t.label}
                  <span className={cn("absolute left-2 right-2 -bottom-px h-[2px] rounded-full bg-[hsl(var(--teal))] transition-transform origin-left", active ? "scale-x-100" : "scale-x-0")} />
                </Link>
              );
            })}
          </div>
          {!isNativeFinancial && (
            <button
              type="button"
              onClick={toggleFinOptIn}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors my-1 shrink-0",
                showFinancialTabs
                  ? "border-[hsl(var(--teal)/0.45)] bg-[hsl(var(--teal)/0.08)] text-[hsl(var(--teal))]"
                  : "bg-card text-muted-foreground hover:text-foreground hover:border-foreground/30",
              )}
              data-testid="button-toggle-financial-tabs"
            >
              <Landmark className="h-3 w-3" />
              {showFinancialTabs ? "Financial tabs on" : "Enable financial analysis"}
            </button>
          )}
        </div>
      </nav>
      {/* On phones the tab row scrolls sideways; the fade shows there are more tabs. */}
      <div className="md:hidden pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent" />
      </div>
      <div key={location}>{children(c)}</div>
    </div>
  );
}

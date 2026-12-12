import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileCheck2,
  FilePlus2,
  FileSearch,
  Files,
  Landmark,
  ListTodo,
  MessageSquareText,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Upload,
  WalletCards,
  X,
} from "lucide-react";
import { AppLayout } from "./_shared/AppLayout";
import "./_group.css";

type Practice = "Civil" | "Criminal" | "Writ" | "Family" | "Commercial" | "Lokayukta & Tax";
type Matter = {
  title: string;
  court: string;
  number: string;
  practice: Practice;
  date: string;
  days: number;
  stage: string;
  next: string;
  action: string;
};

const matters: Matter[] = [
  {
    title: "Rao v. Bengaluru Development Authority",
    court: "Karnataka High Court",
    number: "W.P. No. 18432/2024",
    practice: "Writ",
    date: "18 Jun",
    days: 2,
    stage: "Arguments",
    next: "Prepare synopsis & authorities",
    action: "Open file",
  },
  {
    title: "Nair v. Nair",
    court: "Family Court, Bengaluru",
    number: "M.C. No. 611/2023",
    practice: "Family",
    date: "20 Jun",
    days: 4,
    stage: "Evidence",
    next: "Review affidavit and exhibits",
    action: "Review file",
  },
  {
    title: "State v. Prakash Hegde",
    court: "LXXI Addl. City Civil & Sessions Court",
    number: "Crl. Misc. No. 702/2025",
    practice: "Criminal",
    date: "21 Jun",
    days: 5,
    stage: "Bail Hearing",
    next: "Finalise surety documents",
    action: "Draft reply",
  },
  {
    title: "Shalini Rao v. Venkatesh Rao",
    court: "City Civil Court, Bengaluru",
    number: "O.S. No. 3901/2022",
    practice: "Civil",
    date: "24 Jun",
    days: 8,
    stage: "Counter Filing",
    next: "File objections to IA No. 4",
    action: "Draft reply",
  },
  {
    title: "State Lokayukta v. R. S. Menon",
    court: "Karnataka Lokayukta, Bengaluru",
    number: "PC. No. 18/2024",
    practice: "Lokayukta & Tax",
    date: "25 Jun",
    days: 9,
    stage: "DA Reply",
    next: "Attach source-of-funds schedule",
    action: "Open file",
  },
  {
    title: "Aranya Components Pvt. Ltd.",
    court: "NCLT, Bengaluru Bench",
    number: "CP (IB) No. 46/BB/2025",
    practice: "Commercial",
    date: "27 Jun",
    days: 11,
    stage: "Reply",
    next: "Confirm statement of accounts",
    action: "Open file",
  },
];

const practiceOptions = ["All Practices", "Civil", "Criminal", "Writ", "Family", "Commercial", "Lokayukta & Tax"] as const;

const practiceCounts: { name: Practice; count: number; color: string }[] = [
  { name: "Civil", count: 18, color: "#31598a" },
  { name: "Criminal", count: 12, color: "#a75750" },
  { name: "Writ", count: 9, color: "#1d9a8c" },
  { name: "Family", count: 8, color: "#927544" },
  { name: "Commercial", count: 6, color: "#6d7192" },
  { name: "Lokayukta & Tax", count: 4, color: "#637b65" },
];

const quickActions = [
  { label: "New Matter", icon: FilePlus2, tone: "primary" },
  { label: "Ask AI Assistant", icon: Sparkles, tone: "plain" },
  { label: "Draft a Document", icon: Files, tone: "plain" },
  { label: "Search Judgments", icon: FileSearch, tone: "plain" },
];

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  accent,
}: {
  icon: typeof BriefcaseBusiness;
  label: string;
  value: string;
  detail: ReactNode;
  accent: string;
}) {
  return (
    <article className="rounded-lg border border-[#dce2ec] bg-[#fdfefe] p-4 shadow-[0_2px_7px_rgba(24,42,77,.025)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_9px_24px_rgba(24,42,77,.08)]">
      <div className="flex items-start justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[.09em] text-[#6b7890]">{label}</span>
        <span className="grid h-8 w-8 place-items-center rounded-md" style={{ background: `${accent}13`, color: accent }}>
          <Icon className="h-4 w-4" strokeWidth={1.8} />
        </span>
      </div>
      <div className="mt-3 font-semibold leading-none text-[27px] tracking-[-.04em] text-[#172a54]">{value}</div>
      <div className="mt-2 min-h-[30px] text-[11px] leading-[1.5] text-[#69758b]">{detail}</div>
    </article>
  );
}

function Tag({ children, color = "#31598a" }: { children: ReactNode; color?: string }) {
  return (
    <span className="inline-flex items-center rounded px-2 py-1 text-[10px] font-semibold tracking-[.02em]" style={{ color, backgroundColor: `${color}12` }}>
      {children}
    </span>
  );
}

export function Dashboard() {
  const [practice, setPractice] = useState<(typeof practiceOptions)[number]>("All Practices");
  const [view, setView] = useState<"overview" | "financial">("overview");
  const [modal, setModal] = useState("");
  const [search, setSearch] = useState("");
  const showFinancialByDefault = practice === "Lokayukta & Tax";
  const isFinancial = view === "financial" || showFinancialByDefault;
  const visibleMatters = useMemo(
    () => matters.filter((matter) => (practice === "All Practices" || matter.practice === practice) && `${matter.title} ${matter.number}`.toLowerCase().includes(search.toLowerCase())),
    [practice, search],
  );
  const label = practice === "All Practices" ? "All Practice Areas" : practice;

  const selectPractice = (value: (typeof practiceOptions)[number]) => {
    setPractice(value);
    if (value === "Lokayukta & Tax") setView("financial");
    else if (view === "financial") setView("overview");
  };

  return (
    <AppLayout active="dashboard" practiceLabel={label}>
      <div className="space-y-5 pb-8">
        <header className="flex flex-col gap-5 border-b border-[#dce2ec] pb-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[.15em] text-[#738096]">
              <span className="h-px w-5 bg-[#1d9a8c]" /> Tuesday, 17 June 2025
            </div>
            <h1 className="vg-display text-[32px] leading-tight tracking-[-.025em] text-[#172a54] md:text-[37px]">Good to see you, Adv. Meera.</h1>
            <p className="mt-1.5 text-[13px] text-[#66738a]">Your chambers, in order. Here is what needs your attention today.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Select practice area</span>
              <select
                value={practice}
                onChange={(event) => selectPractice(event.target.value as (typeof practiceOptions)[number])}
                className="h-9 min-w-[168px] appearance-none rounded-md border border-[#d5dce7] bg-[#fdfefe] pl-3 pr-9 text-[12px] font-medium text-[#33415c] outline-none transition hover:border-[#aebbd0] focus:border-[#1d9a8c]"
              >
                {practiceOptions.map((option) => <option key={option}>{option}</option>)}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-3 h-3.5 w-3.5 text-[#738096]" />
            </label>
            <button type="button" onClick={() => setModal("Notifications")} aria-label="Notifications" className="relative grid h-9 w-9 place-items-center rounded-md border border-[#d5dce7] bg-[#fdfefe] text-[#56647c] transition hover:bg-[#edf3f7]">
              <Bell className="h-4 w-4" />
              <span className="absolute right-[7px] top-[6px] h-1.5 w-1.5 rounded-full bg-[#c46e4b]" />
            </button>
          </div>
        </header>

        <div className="flex flex-wrap gap-2" aria-label="Quick actions">
          {quickActions.map(({ label: action, icon: Icon, tone }) => (
            <button
              type="button"
              key={action}
              onClick={() => setModal(action)}
              className={`inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-[12px] font-semibold transition-all duration-200 ${
                tone === "primary"
                  ? "bg-[#172a54] text-white shadow-[0_2px_5px_rgba(23,42,84,.16)] hover:bg-[#223d71]"
                  : "border border-[#dce2ec] bg-[#fdfefe] text-[#394963] hover:border-[#b4c5d2] hover:bg-[#f1f6f7]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {action}
            </button>
          ))}
        </div>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Universal lawyer KPIs">
          <MetricCard icon={BriefcaseBusiness} label="Active Matters" value={practice === "All Practices" ? "57" : `${practiceCounts.find((item) => item.name === practice)?.count ?? 4}`} accent="#31598a" detail={<><span className="font-medium text-[#495a75]">18 Civil</span> · 12 Criminal · 9 Writ<br />8 Family · 6 Commercial · 4 Tax</>} />
          <MetricCard icon={CalendarDays} label="Hearings & Deadlines" value="08" accent="#a75750" detail={<><span className="font-medium text-[#495a75]">3 hearings</span> and 5 filings this week</>} />
          <MetricCard icon={Files} label="Documents Vault" value="1,284" accent="#1d9a8c" detail={<><span className="font-medium text-[#495a75]">OCR indexed</span> · 16 added this month</>} />
          <MetricCard icon={ListTodo} label="Pending Attention" value="12" accent="#927544" detail={<><span className="font-medium text-[#495a75]">7 tasks</span> · 5 client queries awaiting reply</>} />
          <MetricCard icon={Sparkles} label="AI Drafts Ready" value="03" accent="#6d7192" detail={<><span className="font-medium text-[#495a75]">For your review</span> · Nothing files without you</>} />
        </section>

        <div className="flex flex-col justify-between gap-3 border-b border-[#dce2ec] sm:flex-row sm:items-center">
          <div className="flex gap-1" role="tablist" aria-label="Dashboard view">
            <button type="button" role="tab" aria-selected={!isFinancial} onClick={() => setView("overview")} className={`relative px-3 py-2.5 text-[12px] font-semibold transition-colors ${!isFinancial ? "text-[#172a54]" : "text-[#788397] hover:text-[#33415c]"}`}>
              Practice Overview {!isFinancial && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded bg-[#1d9a8c]" />}
            </button>
            <button type="button" role="tab" aria-selected={isFinancial} onClick={() => setView("financial")} className={`relative flex items-center gap-1.5 px-3 py-2.5 text-[12px] font-semibold transition-colors ${isFinancial ? "text-[#172a54]" : "text-[#788397] hover:text-[#33415c]"}`}>
              <Landmark className="h-3.5 w-3.5" /> Financial &amp; Investigation
              {isFinancial && <span className="absolute inset-x-3 bottom-0 h-[2px] rounded bg-[#1d9a8c]" />}
            </button>
          </div>
          <div className="relative mb-2 sm:mb-0">
            <Search className="absolute left-3 top-[9px] h-3.5 w-3.5 text-[#8190a5]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a matter…" className="h-8 w-full rounded-md border border-[#dce2ec] bg-[#fdfefe] pl-9 pr-3 text-[11px] outline-none transition focus:border-[#1d9a8c] sm:w-[205px]" />
          </div>
        </div>

        {isFinancial ? (
          <FinancialView onOpen={() => setModal("Financial matter")} />
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.9fr)]">
            <section className="overflow-hidden rounded-lg border border-[#dce2ec] bg-[#fdfefe]">
              <div className="flex items-start justify-between border-b border-[#e6eaf0] px-4 py-3.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#1b2d50]">Upcoming hearings &amp; filing deadlines</h2>
                  <p className="mt-1 text-[11px] text-[#768298]">The next dates across your active matters</p>
                </div>
                <button type="button" onClick={() => setModal("Hearings & diary")} className="inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-[#287d78] hover:text-[#145d58]">Full diary <ArrowRight className="h-3 w-3" /></button>
              </div>
              <div className="divide-y divide-[#edf0f4]">
                {visibleMatters.slice(0, 5).map((matter) => (
                  <article key={matter.number} className="grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-[#f7f9fb] sm:grid-cols-[58px_minmax(0,1fr)_auto]">
                    <div className="text-center">
                      <div className="vg-mono text-[12px] font-medium text-[#172a54]">{matter.date}</div>
                      <div className={`mt-1 text-[9px] font-semibold ${matter.days <= 3 ? "text-[#b44f45]" : "text-[#77849a]"}`}>{matter.days} days</div>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-[12px] font-semibold text-[#263651]">{matter.title}</h3>
                        <Tag color={matter.practice === "Criminal" ? "#a75750" : matter.practice === "Lokayukta & Tax" ? "#637b65" : matter.practice === "Family" ? "#927544" : "#31598a"}>{matter.practice}</Tag>
                      </div>
                      <p className="mt-1 truncate text-[10.5px] text-[#788398]">{matter.court} <span className="mx-1 text-[#bdc5d0]">·</span> <span className="vg-mono text-[9px]">{matter.number}</span></p>
                    </div>
                    <div className="hidden min-w-[94px] text-right sm:block">
                      <div className="text-[10px] font-semibold text-[#4a5b73]">{matter.stage}</div>
                      <div className="mt-1 text-[9px] text-[#8590a2]">Next date</div>
                    </div>
                  </article>
                ))}
                {visibleMatters.length === 0 && <EmptyResults />}
              </div>
            </section>

            <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe]">
              <div className="flex items-start justify-between px-4 pb-2 pt-3.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#1b2d50]">Matters by practice area</h2>
                  <p className="mt-1 text-[11px] text-[#768298]">57 active matters across 6 areas</p>
                </div>
                <button type="button" aria-label="About practice distribution" onClick={() => setModal("Practice distribution")} className="rounded p-1 text-[#8390a3] hover:bg-[#f0f3f6]"><CircleHelp className="h-4 w-4" /></button>
              </div>
              <div className="space-y-3.5 px-4 pb-4 pt-2">
                {practiceCounts.map((item) => (
                  <button type="button" key={item.name} onClick={() => selectPractice(item.name)} className="group w-full text-left">
                    <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                      <span className="font-medium text-[#506078] transition-colors group-hover:text-[#172a54]">{item.name}</span>
                      <span className="vg-mono text-[10px] text-[#69758a]">{item.count}<span className="text-[#a1aab8]"> / 57</span></span>
                    </div>
                    <div className="h-[5px] overflow-hidden rounded-full bg-[#edf0f4]">
                      <div className="h-full rounded-full transition-all duration-500 group-hover:opacity-80" style={{ width: `${(item.count / 57) * 100}%`, background: item.color }} />
                    </div>
                  </button>
                ))}
                <button type="button" onClick={() => setModal("All matters")} className="flex w-full items-center justify-between border-t border-[#edf0f4] pt-3 text-[10.5px] font-semibold text-[#287d78] hover:text-[#145d58]">
                  Browse all matters <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </section>

            <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe] xl:col-span-2">
              <div className="flex items-start justify-between border-b border-[#e6eaf0] px-4 py-3.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-[#1b2d50]">Active matters requiring attention</h2>
                  <p className="mt-1 text-[11px] text-[#768298]">A short list of the next useful steps</p>
                </div>
                <span className="rounded-full bg-[#fbf1e8] px-2.5 py-1 text-[10px] font-semibold text-[#9b6740]">4 items</span>
              </div>
              <div className="grid divide-y divide-[#edf0f4] md:grid-cols-2 md:divide-x md:divide-y-0">
                {visibleMatters.slice(0, 4).map((matter, index) => (
                  <article key={matter.number} className={`flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[#f7f9fb] ${index >= 2 ? "md:border-t md:border-[#edf0f4]" : ""}`}>
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-[#f0f3f7] text-[#536581]"><FileCheck2 className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-[11.5px] font-semibold text-[#293954]">{matter.title}</h3>
                        <Tag color={matter.practice === "Criminal" ? "#a75750" : matter.practice === "Lokayukta & Tax" ? "#637b65" : "#31598a"}>{matter.practice}</Tag>
                      </div>
                      <p className="vg-mono mt-1 text-[9px] text-[#8490a2]">{matter.number}</p>
                      <p className="mt-1 text-[10px] text-[#627089]">{matter.next}</p>
                    </div>
                    <button type="button" onClick={() => setModal(matter.action === "Draft reply" ? `Draft reply · ${matter.title}` : `Matter file · ${matter.title}`)} className="shrink-0 rounded-md border border-[#d9e2e7] px-2.5 py-1.5 text-[10px] font-semibold text-[#27756f] transition hover:border-[#8ebdb5] hover:bg-[#eff8f6]">{matter.action}</button>
                  </article>
                ))}
                {visibleMatters.length === 0 && <EmptyResults />}
              </div>
            </section>

            <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe]">
              <div className="flex items-center justify-between border-b border-[#e6eaf0] px-4 py-3">
                <div>
                  <h2 className="text-[13px] font-semibold text-[#1b2d50]">Recent documents &amp; AI drafts</h2>
                  <p className="mt-0.5 text-[10px] text-[#768298]">Files you may want to pick up</p>
                </div>
                <button type="button" onClick={() => setModal("Document vault")} aria-label="Open document vault" className="rounded p-1 text-[#7e8b9e] hover:bg-[#f0f3f6]"><ArrowRight className="h-4 w-4" /></button>
              </div>
              <div className="divide-y divide-[#edf0f4]">
                <DocumentRow icon={FileCheck2} title="Written arguments — Rao v. BDA" meta="AI draft · W.P. 18432/2024" status="Ready to review" onClick={() => setModal("Written arguments draft")} />
                <DocumentRow icon={Upload} title="Affidavit of assets & liabilities" meta="Uploaded today · M.C. 611/2023" status="OCR indexed" onClick={() => setModal("Affidavit document")} />
                <DocumentRow icon={FileCheck2} title="Objections to interim application" meta="AI draft · O.S. 3901/2022" status="In progress" onClick={() => setModal("Objections draft")} />
              </div>
            </section>

            <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe]">
              <div className="border-b border-[#e6eaf0] px-4 py-3">
                <h2 className="text-[13px] font-semibold text-[#1b2d50]">Chambers activity</h2>
                <p className="mt-0.5 text-[10px] text-[#768298]">A quiet record of recent work</p>
              </div>
              <div className="space-y-3 px-4 py-3">
                <Activity icon={Check} tone="#1d9a8c" title="Counter affidavit indexed" detail="W.P. 18432/2024 · 10:42 am" />
                <Activity icon={MessageSquareText} tone="#31598a" title="Client query received" detail="Shalini Rao · 9:18 am" />
                <Activity icon={Sparkles} tone="#927544" title="Bail note draft ready" detail="Crl. Misc. 702/2025 · Yesterday" />
              </div>
            </section>
          </div>
        )}
      </div>
      {modal && <ActionModal title={modal} onClose={() => setModal("")} />}
    </AppLayout>
  );
}

function DocumentRow({ icon: Icon, title, meta, status, onClick }: { icon: typeof FileCheck2; title: string; meta: string; status: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#f7f9fb]">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded bg-[#f0f3f7] text-[#63738c]"><Icon className="h-3.5 w-3.5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10.5px] font-semibold text-[#394963]">{title}</span>
        <span className="mt-0.5 block truncate text-[9px] text-[#8590a2]">{meta}</span>
      </span>
      <span className="hidden whitespace-nowrap text-[9px] font-medium text-[#398176] sm:block">{status}</span>
    </button>
  );
}

function Activity({ icon: Icon, tone, title, detail }: { icon: typeof Check; tone: string; title: string; detail: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ color: tone, background: `${tone}15` }}><Icon className="h-3 w-3" /></span>
      <div><p className="text-[10.5px] font-semibold text-[#46566f]">{title}</p><p className="mt-0.5 text-[9px] text-[#8590a2]">{detail}</p></div>
    </div>
  );
}

function EmptyResults() {
  return <div className="col-span-full px-5 py-9 text-center">
    <div className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-[#f0f4f5] text-[#6c8d89]"><Search className="h-4 w-4" /></div>
    <p className="mt-2 text-[12px] font-semibold text-[#43516a]">No matching matters</p>
    <p className="mt-1 text-[10px] text-[#7f8b9e]">Try another practice area or search term.</p>
  </div>;
}

function FinancialView({ onOpen }: { onOpen: () => void }) {
  const years = ["2021–22", "2022–23", "2023–24", "2024–25"];
  const credits = [58, 76, 65, 92];
  const debits = [43, 52, 61, 69];
  return (
    <div className="space-y-4">
      <div className="flex gap-3 rounded-lg border border-[#d9e4e1] bg-[#f0f7f5] px-4 py-3">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#deeeea] text-[#24756c]"><ShieldAlert className="h-3.5 w-3.5" /></span>
        <div><p className="text-[11px] font-semibold text-[#315c58]">Adaptive financial investigation view</p><p className="mt-0.5 text-[10px] leading-relaxed text-[#657f7b]">This workspace activates automatically for Lokayukta, Income Tax and financial matters. Reconciliation is a working aid; review source records before any filing.</p></div>
      </div>
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard icon={WalletCards} label="Bank Accounts" value="08" accent="#31598a" detail="3 institutions · 2 years connected" />
        <MetricCard icon={ArrowUpRight} label="Transactions" value="1,462" accent="#1d9a8c" detail="Across 8 linked accounts" />
        <MetricCard icon={Clock3} label="Awaiting Classification" value="24" accent="#927544" detail="Needs source & purpose tagging" />
        <MetricCard icon={FileSearch} label="Missing Support Docs" value="07" accent="#a75750" detail="Receipts, vouchers, statements" />
        <MetricCard icon={Landmark} label="Reconciliation" value="82.6%" accent="#637b65" detail="DA / tax records matched" />
      </section>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
        <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="text-[14px] font-semibold text-[#1b2d50]">Credits vs. debits by financial year</h2><p className="mt-1 text-[10px] text-[#768298]">Consolidated view · ₹ lakh · all linked accounts</p></div>
            <div className="flex gap-3 text-[9px] font-medium text-[#637087]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#1d9a8c]" /> Credits</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-[#b7c4d4]" /> Debits</span></div>
          </div>
          <div className="mt-4 flex h-[190px] items-end gap-4 border-b border-l border-[#e7ebf0] px-3 sm:gap-8">
            {years.map((year, index) => (
              <div key={year} className="flex h-full flex-1 flex-col justify-end">
                <div className="flex h-[165px] items-end justify-center gap-1.5">
                  <div title={`Credits ₹${credits[index]} lakh`} className="w-[22px] rounded-t-[3px] bg-[#1d9a8c] transition-all duration-300 hover:opacity-75 sm:w-[30px]" style={{ height: `${credits[index] * 1.45}px` }} />
                  <div title={`Debits ₹${debits[index]} lakh`} className="w-[22px] rounded-t-[3px] bg-[#b7c4d4] transition-all duration-300 hover:opacity-75 sm:w-[30px]" style={{ height: `${debits[index] * 1.45}px` }} />
                </div>
                <span className="pb-2 pt-2 text-center text-[9px] text-[#788398]">{year}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[9px] text-[#8994a4]">Values shown are illustrative of the current matter file.</p>
        </section>
        <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe]">
          <div className="flex items-center justify-between border-b border-[#e6eaf0] px-4 py-3.5">
            <div><h2 className="text-[14px] font-semibold text-[#1b2d50]">DA / Tax reconciliation</h2><p className="mt-1 text-[10px] text-[#768298]">Current investigation file</p></div>
            <Tag color="#637b65">In review</Tag>
          </div>
          <div className="space-y-0 px-4">
            <ReconRow label="Known income" value="₹ 84.7 L" note="Salary, rent, declared interest" />
            <ReconRow label="Assets under review" value="₹ 1.12 Cr" note="Property, deposits, investments" />
            <ReconRow label="Documented sources" value="₹ 96.3 L" note="12 records linked to source" />
            <div className="my-3 rounded-md border border-[#f0ded2] bg-[#fcf5ef] px-3 py-2.5">
              <div className="flex items-center justify-between"><span className="text-[10px] font-semibold text-[#855c43]">Unreconciled difference</span><span className="vg-mono text-[13px] font-semibold text-[#9b6240]">₹ 15.7 L</span></div>
              <p className="mt-1 text-[9px] text-[#9a7964]">3 transactions need supporting documents</p>
            </div>
            <button type="button" onClick={onOpen} className="mb-4 flex w-full items-center justify-center gap-2 rounded-md bg-[#172a54] py-2.5 text-[11px] font-semibold text-white transition hover:bg-[#223d71]">Open reconciliation file <ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
        </section>
        <section className="rounded-lg border border-[#dce2ec] bg-[#fdfefe] xl:col-span-2">
          <div className="flex items-center justify-between border-b border-[#e6eaf0] px-4 py-3.5">
            <div><h2 className="text-[14px] font-semibold text-[#1b2d50]">Bank accounts &amp; recent transactions</h2><p className="mt-1 text-[10px] text-[#768298]">Linked records · last sync 16 Jun 2025</p></div>
            <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#287d78]">View all <ArrowRight className="h-3 w-3" /></button>
          </div>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            <AccountCard bank="State Bank of India" account="•••• 4821 · Savings" balance="₹ 18,42,650" />
            <AccountCard bank="Canara Bank" account="•••• 0916 · Current" balance="₹ 6,17,240" />
            <AccountCard bank="HDFC Bank" account="•••• 2308 · Savings" balance="₹ 12,86,100" />
            <AccountCard bank="Karnataka Bank" account="•••• 7742 · Savings" balance="₹ 4,08,890" />
          </div>
        </section>
      </div>
    </div>
  );
}

function ReconRow({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="flex items-center justify-between border-b border-[#edf0f4] py-3"><div><p className="text-[10.5px] font-semibold text-[#4a5a72]">{label}</p><p className="mt-0.5 text-[9px] text-[#8490a2]">{note}</p></div><span className="vg-mono text-[11px] font-medium text-[#33435f]">{value}</span></div>;
}

function AccountCard({ bank, account, balance }: { bank: string; account: string; balance: string }) {
  return <div className="flex items-center gap-3 rounded-md border border-[#e5eaf0] px-3 py-3 transition-colors hover:bg-[#f8fafb]">
    <div className="grid h-8 w-8 place-items-center rounded bg-[#eef2f6] text-[#526583]"><Landmark className="h-4 w-4" /></div>
    <div className="min-w-0 flex-1"><p className="text-[11px] font-semibold text-[#3b4a63]">{bank}</p><p className="mt-0.5 text-[9px] text-[#8390a2]">{account}</p></div>
    <span className="vg-mono text-[10px] font-medium text-[#41526c]">{balance}</span>
  </div>;
}

function ActionModal({ title, onClose }: { title: string; onClose: () => void }) {
  const [saved, setSaved] = useState(false);
  const isCreate = title === "New Matter";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#101b36]/35 p-4 backdrop-blur-[2px]" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="action-title" className="w-full max-w-[450px] rounded-xl border border-[#dce2ec] bg-[#fdfefe] p-5 shadow-[0_24px_80px_rgba(16,27,54,.23)]">
        <div className="flex items-start justify-between">
          <div><p className="text-[9px] font-semibold uppercase tracking-[.16em] text-[#718096]">Janata Kanoon chambers</p><h2 id="action-title" className="vg-display mt-1 text-[24px] text-[#172a54]">{title}</h2></div>
          <button type="button" aria-label="Close" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-md text-[#6e7a8f] hover:bg-[#f0f3f6]"><X className="h-4 w-4" /></button>
        </div>
        {isCreate ? (
          <form className="mt-5 space-y-3" onSubmit={(event) => { event.preventDefault(); setSaved(true); }}>
            <label className="block text-[10px] font-semibold text-[#59677e]">Matter title<input required placeholder="e.g. Rao v. Bengaluru Development Authority" className="mt-1.5 h-9 w-full rounded-md border border-[#dce2ec] bg-white px-3 text-[11px] font-normal outline-none focus:border-[#1d9a8c]" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-[10px] font-semibold text-[#59677e]">Practice area<select className="mt-1.5 h-9 w-full rounded-md border border-[#dce2ec] bg-white px-2 text-[11px] font-normal outline-none focus:border-[#1d9a8c]">{practiceOptions.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
              <label className="block text-[10px] font-semibold text-[#59677e]">Case / CNR number<input placeholder="Enter number" className="mt-1.5 h-9 w-full rounded-md border border-[#dce2ec] bg-white px-2 text-[11px] font-normal outline-none focus:border-[#1d9a8c]" /></label>
            </div>
            {saved ? <p className="rounded-md bg-[#edf7f4] px-3 py-2 text-[10px] font-medium text-[#26766d]">Matter captured in this mockup session.</p> : null}
            <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={onClose} className="rounded-md border border-[#dce2ec] px-3 py-2 text-[10px] font-semibold text-[#53617a] hover:bg-[#f5f7f9]">Cancel</button><button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-[#172a54] px-3.5 py-2 text-[10px] font-semibold text-white hover:bg-[#223d71]"><Plus className="h-3 w-3" /> Create matter</button></div>
          </form>
        ) : (
          <div className="mt-4">
            <p className="text-[11px] leading-relaxed text-[#66738a]">This action is ready for the chambers workspace. Choose a matter to continue, or open the relevant section from the navigation.</p>
            <div className="mt-4 rounded-lg border border-[#e5eaf0] bg-[#f7f9fb] p-3">
              <div className="flex items-center gap-2 text-[10px] font-semibold text-[#42516a]"><Sparkles className="h-3.5 w-3.5 text-[#1d9a8c]" /> Your documents stay under advocate review</div>
              <p className="mt-1.5 text-[9px] leading-relaxed text-[#7c889b]">AI output is a working draft. Verify citations and facts before use in court or client advice.</p>
            </div>
            <div className="mt-4 flex justify-end"><button type="button" onClick={onClose} className="rounded-md bg-[#172a54] px-4 py-2 text-[10px] font-semibold text-white transition hover:bg-[#223d71]">Understood</button></div>
          </div>
        )}
      </section>
    </div>
  );
}

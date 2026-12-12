import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleAlert,
  Clock3,
  FileStack,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppLayout } from "./_shared/AppLayout";
import "./_group.css";
import "./Cases.css";

type Practice = "Civil" | "Criminal" | "Writ" | "Family" | "Commercial" | "Lokayukta DA" | "Income Tax";
type Matter = {
  id: number;
  title: string;
  number: string;
  practice: Practice;
  client: string;
  opposite: string;
  forum: string;
  act: string;
  stage: string;
  status: string;
  date: string;
  urgency: string;
  urgencyTone: "soon" | "normal" | "late";
  modules: string[];
};

const initialMatters: Matter[] = [
  { id: 1, title: "Raghavendra Rao v. BBMP", number: "O.S. 1422/2025", practice: "Civil", client: "Raghavendra Rao", opposite: "Bruhat Bengaluru Mahanagara Palike", forum: "City Civil Court, Bengaluru", act: "CPC O.39 R.1–2", stage: "Interim relief", status: "Arguments", date: "19 Mar 2026", urgency: "Tomorrow", urgencyTone: "soon", modules: ["Docs", "AI"] },
  { id: 2, title: "State v. Nikhil Shetty", number: "Crl.P. 4821/2026", practice: "Criminal", client: "Nikhil Shetty", opposite: "State of Karnataka", forum: "Karnataka High Court", act: "BNSS S. 482", stage: "Bail hearing", status: "Open", date: "21 Mar 2026", urgency: "3d", urgencyTone: "normal", modules: ["Docs", "AI", "Financials"] },
  { id: 3, title: "Asha Foundation v. State of Karnataka", number: "W.P. 18904/2026", practice: "Writ", client: "Asha Foundation", opposite: "State of Karnataka", forum: "Karnataka High Court", act: "Constitution Art. 226", stage: "Notice issued", status: "Open", date: "24 Mar 2026", urgency: "6d", urgencyTone: "normal", modules: ["Docs", "AI"] },
  { id: 4, title: "Ananya Menon v. Vivek Menon", number: "M.C. 612/2025", practice: "Family", client: "Ananya Menon", opposite: "Vivek Menon", forum: "Family Court, Bengaluru", act: "HMA S. 13(1)(ia)", stage: "Evidence", status: "Open", date: "27 Mar 2026", urgency: "9d", urgencyTone: "normal", modules: ["Docs"] },
  { id: 5, title: "Saffron Tech Pvt. Ltd. — CIRP", number: "CP (IB) 81/BB/2025", practice: "Commercial", client: "Saffron Tech Pvt. Ltd.", opposite: "Vistaar Finance Ltd.", forum: "NCLT, Bengaluru Bench", act: "IBC S. 9", stage: "Reply due", status: "Under Preparation", date: "17 Mar 2026", urgency: "Overdue", urgencyTone: "late", modules: ["Docs", "AI", "Financials"] },
  { id: 6, title: "ITO v. Kaveri Precision Works", number: "ITA 934/Bang/2025", practice: "Income Tax", client: "Kaveri Precision Works", opposite: "Income Tax Department", forum: "ITAT, Bengaluru Bench", act: "Income Tax Act S. 147", stage: "Paper book", status: "Under Preparation", date: "02 Apr 2026", urgency: "16d", urgencyTone: "normal", modules: ["Docs", "AI", "Financials"] },
  { id: 7, title: "DA enquiry — Public Works Division", number: "Cr. No. 14/2021", practice: "Lokayukta DA", client: "R. Mahadev, Executive Engineer", opposite: "Karnataka Lokayukta Police", forum: "Special Court (Lokayukta), Bengaluru", act: "PC Act S. 13(1)(b)", stage: "Statement review", status: "Open", date: "20 Mar 2026", urgency: "2d", urgencyTone: "soon", modules: ["Docs", "AI", "Financials"] },
  { id: 8, title: "Meera Exports v. Union of India", number: "W.P. 2217/2026", practice: "Writ", client: "Meera Exports LLP", opposite: "Union of India", forum: "Karnataka High Court", act: "Customs Act S. 110A", stage: "Orders reserved", status: "Orders Reserved", date: "—", urgency: "Awaiting order", urgencyTone: "normal", modules: ["Docs", "AI"] },
];

const practices = ["All", "Civil", "Criminal", "Writ", "Family", "Commercial", "Lokayukta / Vigilance", "Income Tax"];
const statuses = ["All statuses", "Open", "Under Preparation", "Arguments", "Orders Reserved", "Closed"];
const practiceColor: Record<Practice, string> = {
  Civil: "civil", Criminal: "criminal", Writ: "writ", Family: "family", Commercial: "commercial", "Lokayukta DA": "lokayukta", "Income Tax": "tax",
};

const blankForm = {
  title: "",
  practice: "Civil" as Practice,
  number: "",
  client: "",
  opposite: "",
  forum: "",
  jurisdiction: "",
  act: "",
  date: "",
  advocate: "Adv. Meera Rao",
  finance: false,
  checkPeriod: "",
  officer: "",
  ca: "",
};

function Stat({ label, value, detail, icon: Icon, tone }: { label: string; value: string; detail: string; icon: typeof Activity; tone: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 border-r border-[#e4e8ef] px-4 py-3 last:border-r-0 first:pl-0">
      <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone}`}><Icon className="h-[17px] w-[17px]" /></div>
      <div className="min-w-0">
        <div className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#778197]">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-[20px] font-semibold leading-none tracking-[-.04em] text-[#18233e]">{value}</span>
          <span className="truncate text-[10.5px] text-[#8490a4]">{detail}</span>
        </div>
      </div>
    </div>
  );
}

function NewMatterModal({ onClose, onCreate }: { onClose: () => void; onCreate: (matter: Matter) => void }) {
  const [form, setForm] = useState(blankForm);
  const extraRequired = form.practice === "Lokayukta DA" || form.practice === "Income Tax" || form.finance;
  const update = (key: keyof typeof blankForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));
  const field = (label: string, key: keyof typeof blankForm, placeholder: string, required = false) => (
    <label className="vg-form-field">
      <span>{label}{required && <b> *</b>}</span>
      <input required={required} value={form[key] as string} onChange={(event) => update(key, event.target.value)} placeholder={placeholder} />
    </label>
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onCreate({
      id: Date.now(),
      title: form.title,
      number: form.number || "Pending numbering",
      practice: form.practice,
      client: form.client,
      opposite: form.opposite || "To be confirmed",
      forum: form.forum || form.jurisdiction || "Forum to be assigned",
      act: form.act || "Act / section pending",
      stage: "Matter opened",
      status: "Open",
      date: form.date ? new Date(form.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—",
      urgency: form.date ? "Scheduled" : "No date",
      urgencyTone: "normal",
      modules: form.finance || extraRequired ? ["Docs", "AI", "Financials"] : ["Docs", "AI"],
    });
  }

  return (
    <div className="vg-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="vg-modal" role="dialog" aria-modal="true" aria-labelledby="new-matter-title">
        <header className="vg-modal-head">
          <div>
            <div className="vg-eyebrow">MATTER INTAKE <span>01 / 02</span></div>
            <h2 id="new-matter-title" className="vg-display">Open a new matter</h2>
            <p>One register. The right workflow, shaped around the practice.</p>
          </div>
          <button type="button" className="vg-icon-button" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </header>
        <form onSubmit={submit}>
          <div className="vg-modal-body">
            <div className="vg-form-section-title"><span>01</span> Matter essentials</div>
            <div className="vg-form-grid">
              {field("Matter title", "title", "e.g. Rao v. Bengaluru Development Authority", true)}
              <label className="vg-form-field">
                <span>Practice area <b>*</b></span>
                <div className="vg-select-wrap"><select value={form.practice} onChange={(event) => update("practice", event.target.value as Practice)}>
                  <option value="Civil">Civil</option><option value="Criminal">Criminal</option><option value="Writ">Writ</option><option value="Family">Family</option><option value="Commercial">Commercial / NCLT</option><option value="Lokayukta DA">Lokayukta / Vigilance</option><option value="Income Tax">Income Tax</option>
                </select><ChevronDown /></div>
              </label>
              {field("Case / CNR / Crime No.", "number", "e.g. O.S. 1422/2025")}
              {field("Client / party name", "client", "Individual or organisation", true)}
              {field("Opposite party", "opposite", "Name of respondent / accused")}
              {field("Court / forum / authority", "forum", "Court, tribunal or authority")}
              {field("Jurisdiction", "jurisdiction", "e.g. Bengaluru Urban")}
              {field("Act / sections", "act", "e.g. CPC O.39 R.1–2")}
              <label className="vg-form-field"><span>Next hearing / due date</span><input type="date" value={form.date} onChange={(event) => update("date", event.target.value)} /></label>
              <label className="vg-form-field"><span>Assigned advocate</span><div className="vg-select-wrap"><select value={form.advocate} onChange={(event) => update("advocate", event.target.value)}><option>Adv. Meera Rao</option><option>Adv. Arjun Kulkarni</option><option>Adv. Priya Nair</option></select><ChevronDown /></div></label>
            </div>
            <div className={`vg-finance-toggle ${form.finance ? "is-on" : ""}`}>
              <div className="vg-finance-icon"><Activity className="h-4 w-4" /></div>
              <div className="flex-1"><strong>Enable Financial &amp; Bank Statement Analysis</strong><p>Reconciliation, asset trail and statement review tools.</p></div>
              <button type="button" role="switch" aria-checked={form.finance} className={`vg-switch ${form.finance ? "active" : ""}`} onClick={() => update("finance", !form.finance)}><span /></button>
            </div>
            {extraRequired && (
              <div className="vg-adaptive-fields">
                <div className="vg-form-section-title"><span>02</span> Adaptive financial review <em>Added for this practice</em></div>
                <div className="vg-form-grid">
                  {field("Check period / FY", "checkPeriod", "e.g. FY 2020–21 to FY 2024–25")}
                  {field("Investigating officer", "officer", "Officer name / unit")}
                  {field("Assigned CA", "ca", "Chartered accountant")}
                </div>
              </div>
            )}
          </div>
          <footer className="vg-modal-footer">
            <span><ShieldCheck className="h-3.5 w-3.5" /> Matter details stay within your chambers workspace</span>
            <div><button type="button" className="vg-secondary-btn" onClick={onClose}>Cancel</button><button className="vg-primary-btn" type="submit"><Plus className="h-4 w-4" /> Create matter</button></div>
          </footer>
        </form>
      </section>
    </div>
  );
}

export function Cases() {
  const [matters, setMatters] = useState(initialMatters);
  const [practice, setPractice] = useState("All");
  const [status, setStatus] = useState("All statuses");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [sortNewest, setSortNewest] = useState(false);
  const filtered = useMemo(() => matters.filter((matter) => {
    const practiceMatch = practice === "All" || (practice === "Lokayukta / Vigilance" ? matter.practice === "Lokayukta DA" : matter.practice === practice);
    const statusMatch = status === "All statuses" || matter.status === status;
    const query = search.trim().toLowerCase();
    const searchMatch = !query || [matter.title, matter.number, matter.client, matter.opposite, matter.forum, matter.act, matter.practice].some((value) => value.toLowerCase().includes(query));
    return practiceMatch && statusMatch && searchMatch;
  }), [matters, practice, status, search]);
  const visible = sortNewest ? [...filtered].reverse() : filtered;

  return (
    <AppLayout active="cases" practiceLabel="All Practice Areas">
      <div className="vg-cases-page">
        <div className="vg-topline"><div className="vg-breadcrumb">Workspace <span>/</span> Matters register</div><div className="vg-sync"><span /> Last synced just now <span className="vg-top-divider" /> <button type="button" onClick={() => setModalOpen(true)}><Plus className="h-3.5 w-3.5" /> Quick add</button></div></div>
        <header className="vg-page-header">
          <div><div className="vg-page-kicker"><span className="vg-kicker-line" /> CHAMBERS REGISTER</div><h1 className="vg-display">My Cases</h1><p>Every matter across courts, tribunals, and authorities — organised by practice area.</p></div>
          <div className="vg-header-actions"><button type="button" className="vg-preview-btn" onClick={() => setModalOpen(true)}><FileStack className="h-4 w-4" /> Preview intake</button><button type="button" className="vg-primary-btn" onClick={() => setModalOpen(true)}><Plus className="h-[17px] w-[17px]" /> New Matter</button></div>
        </header>

        <section className="vg-summary-strip" aria-label="Matter summary">
          <Stat label="Total active" value={`${matters.filter((m) => m.status !== "Closed").length}`} detail="across 7 practices" icon={FileStack} tone="vg-stat-blue" />
          <Stat label="Hearings this week" value="04" detail="next 7 days" icon={CalendarDays} tone="vg-stat-teal" />
          <Stat label="Urgent / overdue" value="02" detail="needs attention" icon={CircleAlert} tone="vg-stat-amber" />
          <Stat label="Financial module" value="03" detail="enabled matters" icon={Activity} tone="vg-stat-plum" />
        </section>

        <section className="vg-register-panel">
          <div className="vg-register-heading"><div><div className="vg-register-title-row"><h2>Universal matters register</h2><span className="vg-count">{filtered.length} matters</span></div><p>One view across your entire practice.</p></div><button type="button" className="vg-view-control" onClick={() => setSortNewest(!sortNewest)}><ArrowDownUp className="h-3.5 w-3.5" /> {sortNewest ? "Recently added" : "Default order"}</button></div>
          <div className="vg-filter-bar">
            <div className="vg-chip-row" role="tablist" aria-label="Filter by practice area">
              {practices.map((item) => <button key={item} type="button" role="tab" aria-selected={practice === item} className={`vg-practice-chip ${practice === item ? "selected" : ""}`} onClick={() => setPractice(item)}>{item === "All" && <span className="vg-all-dot" />}{item}</button>)}
            </div>
            <div className="vg-query-controls">
              <label className="vg-search"><Search className="h-4 w-4" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search case title, party, court, CNR / Crime No., or Act..." aria-label="Search matters" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search"><X className="h-3.5 w-3.5" /></button>}<kbd>⌘ K</kbd></label>
              <div className="vg-select-wrap vg-status-select"><SlidersHorizontal className="h-3.5 w-3.5" /><select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)}>{statuses.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown /></div>
            </div>
          </div>

          <div className="vg-table-scroll">
            <table className="vg-matters-table">
              <thead><tr><th className="vg-matter-column">Matter <span>&amp; case number</span></th><th>Practice area</th><th>Client / party <span>&amp; opposite party</span></th><th>Court / forum <span>&amp; act / section</span></th><th>Stage / status</th><th>Next date</th><th>Active modules</th><th aria-label="Open matter" /></tr></thead>
              <tbody>
                {visible.map((matter) => <tr key={matter.id}>
                  <td className="vg-matter-cell"><a href="#matter" onClick={(event) => event.preventDefault()}>{matter.title}</a><div className="vg-case-number">{matter.number}</div></td>
                  <td><span className={`vg-area-tag ${practiceColor[matter.practice]}`}><i />{matter.practice}</span></td>
                  <td><div className="vg-party-primary">{matter.client}</div><div className="vg-party-secondary">v. {matter.opposite}</div></td>
                  <td><div className="vg-forum-primary">{matter.forum}</div><div className="vg-forum-secondary">{matter.act}</div></td>
                  <td><div className="vg-stage-primary">{matter.stage}</div><span className={`vg-status-tag ${matter.status.toLowerCase().replaceAll(" ", "-")}`}><i />{matter.status}</span></td>
                  <td><div className="vg-date-line"><Clock3 className="h-3.5 w-3.5" />{matter.date}</div><span className={`vg-urgency ${matter.urgencyTone}`}>{matter.urgencyTone === "late" && <CircleAlert className="h-3 w-3" />}{matter.urgency}</span></td>
                  <td><div className="vg-module-list">{matter.modules.map((module) => <span key={module} className={module === "Financials" ? "financial" : ""}>{module === "Docs" ? <FileStack /> : module === "AI" ? <span className="vg-ai-mark">AI</span> : <Activity />}{module}</span>)}</div></td>
                  <td><button type="button" className="vg-row-open" aria-label={`Open ${matter.title}`} onClick={() => setModalOpen(true)}><ArrowRight className="h-4 w-4" /></button></td>
                </tr>)}
                {visible.length === 0 && <tr><td colSpan={8}><div className="vg-empty-state"><div className="vg-empty-icon"><Search /></div><strong>No matters match these filters</strong><p>Try a different practice area or clear your search.</p><button type="button" onClick={() => { setPractice("All"); setStatus("All statuses"); setSearch(""); }}>Clear filters</button></div></td></tr>}
              </tbody>
            </table>
          </div>
          <footer className="vg-table-footer"><span>Showing <b>{visible.length ? 1 : 0}–{visible.length}</b> of <b>{matters.length}</b> matters</span><div className="vg-footer-note"><Check className="h-3.5 w-3.5" /> All practice areas in one secure register</div><button type="button" onClick={() => setModalOpen(true)}>Open a matter <ArrowRight className="h-3.5 w-3.5" /></button></footer>
        </section>
        <div className="vg-page-footnote"><span>LEGAL INTELLIGENCE GRID</span><span>Records organised. Decisions remain yours.</span></div>
      </div>
      {modalOpen && <NewMatterModal onClose={() => setModalOpen(false)} onCreate={(matter) => { setMatters((current) => [matter, ...current]); setModalOpen(false); setPractice("All"); setStatus("All statuses"); setSearch(""); }} />}
    </AppLayout>
  );
}

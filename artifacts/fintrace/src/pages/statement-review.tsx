import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowLeft, Check, Loader2, Pencil, Plus, Send, Sparkles, Trash2, Undo2, ZoomIn, ZoomOut, ExternalLink, ChevronLeft, ChevronRight, FileText } from "lucide-react";
import {
  useGetDocumentStatement, useUpdateStatementRow, useAddStatementRow, useSendStatementRows, useMapStatementRows, useListBankAccounts, useListDocuments,
  getGetDocumentStatementQueryKey, getListDocumentsQueryKey, getListTransactionsQueryKey, getListBankAccountsQueryKey, getListStatementsQueryKey, getGetCaseSummaryQueryKey,
  type Case, type StatementRow, type StatementGap, type StatementMapResult, type StatementSendResult, type StatementRowUpdate,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { CaseLayout, access } from "@/components/case-layout";
import { Panel, LoadingRows, ErrorState, EmptyState, Tag, Notice, Money, Field, Stat, ConfirmButton, useInvalidate, nativeSelect } from "@/components/common";
import { TallyIcon, tallyLabel, tallySentence, tallyTone } from "@/components/statement-tally";
import { human, inr, n, errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const READER: Record<StatementRow["reader"], string> = {
  code: "Read from the file itself, no AI", both: "Both AI readers agree", reader_a: "Seen by the first AI reader only", reader_b: "Seen by the second AI reader only",
  reread: "Found on the second look at this spot", user: "Entered by hand",
};
const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/,/g, "")));
const amt = (v: number | null | undefined) => (v == null ? "" : String(v));

/** What a gap means in plain words. */
function gapText(g: StatementGap) {
  const what = g.gap > 0 ? `a credit of ${inr(g.gap)}` : `a debit of ${inr(Math.abs(g.gap))}`;
  return `Page ${g.page}${g.rowNo ? `, at row ${g.rowNo}` : ""}: the rows add up to ${inr(g.expected)} but the statement prints ${inr(g.printed)}. ${what[0]!.toUpperCase()}${what.slice(1)} is not accounted for.`;
}

type EditState = { row: StatementRow; date: string; ref: string; particulars: string; debit: string; credit: string; balance: string; reason: string };
type AddState = { page: string; afterRowId: number | null; date: string; ref: string; particulars: string; debit: string; credit: string; balance: string; reason: string };

type RowText = { date: string; ref: string; particulars: string; debit: string; credit: string; balance: string; reason: string };

function RowFields({ v, patch, reasonHint }: { v: RowText; patch: (p: Partial<RowText>) => void; reasonHint: string }) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <Field label="Date" hint="As printed, e.g. 05/04/2019"><Input value={v.date} onChange={(e) => patch({ date: e.target.value })} data-testid="input-row-date" /></Field>
      <Field label="Cheque / ref no." className="col-span-2"><Input value={v.ref} onChange={(e) => patch({ ref: e.target.value })} data-testid="input-row-ref" /></Field>
      <Field label="Particulars" className="col-span-3"><Input value={v.particulars} onChange={(e) => patch({ particulars: e.target.value })} data-testid="input-row-particulars" /></Field>
      <Field label="Debit (withdrawal)"><Input className="num text-right" inputMode="decimal" value={v.debit} onChange={(e) => patch({ debit: e.target.value })} data-testid="input-row-debit" /></Field>
      <Field label="Credit (deposit)"><Input className="num text-right" inputMode="decimal" value={v.credit} onChange={(e) => patch({ credit: e.target.value })} data-testid="input-row-credit" /></Field>
      <Field label="Balance after"><Input className="num text-right" inputMode="decimal" value={v.balance} onChange={(e) => patch({ balance: e.target.value })} data-testid="input-row-balance" /></Field>
      <Field label="Reason *" className="col-span-3" hint={reasonHint}><Textarea rows={2} value={v.reason} onChange={(e) => patch({ reason: e.target.value })} data-testid="input-row-reason" /></Field>
    </div>
  );
}

function PageViewer({ documentId, page, pageCount, onPage }: { documentId: number; page: number; pageCount: number; onPage: (p: number) => void }) {
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = `${import.meta.env.BASE_URL}api/documents/${documentId}/pages/${page}/image`;
  useEffect(() => setFailed(false), [url]);
  return (
    <div className="rounded-lg border bg-card overflow-hidden" data-testid="statement-page-viewer">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b text-xs">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={page <= 1} onClick={() => onPage(page - 1)} title="Previous page"><ChevronLeft /></Button>
          <span className="num font-medium" data-testid="text-viewer-page">Page {page} of {Math.max(pageCount, page)}</span>
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={page >= pageCount} onClick={() => onPage(page + 1)} title="Next page"><ChevronRight /></Button>
        </div>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setZoom(!zoom)} title={zoom ? "Fit to width" : "Enlarge"}>{zoom ? <ZoomOut /> : <ZoomIn />}</Button>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-muted" title="Open page in a new tab"><ExternalLink className="h-4 w-4" /></a>
        </div>
      </div>
      <div className="max-h-[calc(100dvh-220px)] overflow-auto bg-white">
        {failed ? <div className="h-48 grid grid-cols-1 place-items-center text-xs text-muted-foreground"><div className="text-center"><FileText className="h-6 w-6 mx-auto mb-1" />The picture of this page could not be shown.</div></div>
          : <img src={url} alt={`Page ${page} of the statement`} onError={() => setFailed(true)} className={zoom ? "w-[190%] max-w-none" : "w-full"} />}
      </div>
    </div>
  );
}

function MapResult({ r }: { r: StatementMapResult }) {
  const left = r.unmappedRows.length;
  return (
    <Panel title={`${n(r.mapped)} of ${n(r.total)} rows have a suggested head`} description="Suggestions only. Nothing feeds a schedule until a person approves it in Transactions." bodyClass="p-0">
      <div data-testid="map-result">
        {left > 0 && <div className="p-3 border-b"><Notice tone="brass">{n(left)} row{left === 1 ? "" : "s"} could not be mapped because the purpose is not evident from the statement. They are listed below, not dropped.</Notice></div>}
        <div className="overflow-x-auto"><table className="w-full text-[12.5px] dense-table">
          <thead className="bg-muted/50"><tr><th className="text-left">Head</th><th className="text-right">Entries</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
          <tbody>{r.byHead.map((h) => <tr key={h.head}><td>{human(h.head)}</td><td className="text-right num">{n(h.entries)}</td><td className="text-right"><Money v={h.debit} dim /></td><td className="text-right text-[hsl(var(--teal))]"><Money v={h.credit} dim /></td></tr>)}</tbody>
        </table></div>
        {left > 0 && (
          <div className="border-t max-h-64 overflow-auto"><table className="w-full text-[12.5px] dense-table">
            <thead className="bg-muted/50 sticky top-0"><tr><th className="text-left">Not mapped — row</th><th className="text-left">Page</th><th className="text-left">Date</th><th className="text-left w-full">Particulars</th><th className="text-right">Debit</th><th className="text-right">Credit</th></tr></thead>
            <tbody>{r.unmappedRows.map((u) => <tr key={u.rowNo} title={u.reason ?? undefined}><td className="num">{u.rowNo}</td><td className="num">{u.page}</td><td className="num whitespace-nowrap">{u.date}</td><td className="max-w-[320px] truncate">{u.particulars}</td><td className="text-right"><Money v={u.debit} dim /></td><td className="text-right text-[hsl(var(--teal))]"><Money v={u.credit} dim /></td></tr>)}</tbody>
          </table></div>
        )}
      </div>
    </Panel>
  );
}

function Body({ c }: { c: Case }) {
  const caseId = c.id;
  const documentId = Number(useParams<{ documentId: string }>().documentId);
  const a = access(c);
  const inv = useInvalidate();
  const { toast } = useToast();
  const q = useGetDocumentStatement(documentId, {
    query: { queryKey: getGetDocumentStatementQueryKey(documentId), enabled: Number.isFinite(documentId), refetchInterval: (query) => (query.state.data?.reading ? 4000 : false) },
  });
  const accts = useListBankAccounts(caseId);
  const docs = useListDocuments(caseId);
  const upd = useUpdateStatementRow(); const add = useAddStatementRow(); const send = useSendStatementRows(); const map = useMapStatementRows();

  const d = q.data;
  const rows = d?.rows ?? [];
  const tally = d?.tally ?? null;
  const live = useMemo(() => rows.filter((r) => !r.isRemoved && r.kind === "txn"), [rows]);
  const toCheck = useMemo(() => live.filter((r) => r.needsReview && !r.isConfirmed), [live]);
  const gapRows = useMemo(() => new Set((tally?.breaks ?? []).map((g) => `${g.page}:${g.rowNo ?? ""}`)), [tally]);
  const sentCount = live.filter((r) => r.transactionId != null).length;

  const [filter, setFilter] = useState<"all" | "check" | "page">("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [adding, setAdding] = useState<AddState | null>(null);
  const [removing, setRemoving] = useState<{ row: StatementRow; reason: string } | null>(null);
  const [accountId, setAccountId] = useState("");
  const [sendResult, setSendResult] = useState<StatementSendResult | null>(null);
  const [mapResult, setMapResult] = useState<StatementMapResult | null>(null);
  const [busyRow, setBusyRow] = useState<number | null>(null);

  // Open on the rows that need a person, when there are any.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (!d || opened || d.reading) return;
    setOpened(true);
    if (toCheck.length) { setFilter("check"); setPage(toCheck[0]!.page); setSelected(toCheck[0]!.id); }
  }, [d, opened, toCheck]);
  const importAccountId = docs.data?.find((x) => x.id === documentId)?.importAccountId;
  useEffect(() => {
    if (accountId || !accts.data?.length) return;
    const pick = importAccountId ?? (accts.data.length === 1 ? accts.data[0]!.id : null);
    if (pick != null) setAccountId(String(pick));
  }, [accts.data, importAccountId, accountId]);

  const shown = filter === "check" ? rows.filter((r) => r.needsReview && !r.isConfirmed && !r.isRemoved) : filter === "page" ? rows.filter((r) => r.page === page) : rows;
  const refresh = () => inv(getGetDocumentStatementQueryKey(documentId), getListDocumentsQueryKey(caseId));
  const fail = (title: string) => (e: unknown) => toast({ title, description: errMsg(e), variant: "destructive" });
  const pick = (r: StatementRow) => { setSelected(r.id); setPage(r.page); };
  // Bring a row into view when it was chosen from outside the table (a gap, or the first row to check).
  const [reveal, setReveal] = useState<number | null>(null);
  useEffect(() => {
    if (reveal == null) return;
    document.querySelector(`[data-testid="row-statement-row-${reveal}"]`)?.scrollIntoView({ block: "center" });
    setReveal(null);
  }, [reveal, filter, page]);

  const patch = (row: StatementRow, data: StatementRowUpdate, after?: () => void) => {
    setBusyRow(row.id);
    upd.mutate({ rowId: row.id, data }, {
      onSuccess: (res) => {
        refresh();
        if (row.transactionId != null) inv(getListTransactionsQueryKey(caseId));
        if (res.notice) toast({ title: "Saved", description: res.notice });
        after?.();
      },
      onError: fail("Could not save"), onSettled: () => setBusyRow(null),
    });
  };

  const saveEdit = () => {
    if (!edit) return;
    const r = edit.row;
    const data: StatementRowUpdate = { reason: edit.reason.trim() };
    if (edit.date.trim() !== r.dateText) data.date = edit.date.trim();
    if (edit.ref.trim() !== r.ref) data.ref = edit.ref.trim();
    if (edit.particulars.trim() !== r.particulars) data.particulars = edit.particulars.trim();
    if (num(edit.debit) !== (r.debit ?? null)) data.debit = num(edit.debit);
    if (num(edit.credit) !== (r.credit ?? null)) data.credit = num(edit.credit);
    if (num(edit.balance) !== (r.balance ?? null)) data.balance = num(edit.balance);
    if (Object.keys(data).length === 1) { toast({ title: "Nothing was changed", description: "Use the tick to confirm a row that was read correctly." }); return; }
    patch(r, data, () => setEdit(null));
  };

  const saveAdd = () => {
    if (!adding) return;
    add.mutate({ documentId, data: { page: Number(adding.page) || 1, afterRowId: adding.afterRowId, date: adding.date.trim(), ref: adding.ref.trim(), particulars: adding.particulars.trim(), debit: num(adding.debit), credit: num(adding.credit), balance: num(adding.balance), reason: adding.reason.trim() } }, {
      onSuccess: (res) => { refresh(); setAdding(null); setSelected(res.row.id); setPage(res.row.page); toast({ title: `Row ${res.row.rowNo ?? ""} added`, description: `The statement now ${res.tally.status === "ties" ? "ties to its printed balance." : res.tally.status === "does_not_tie" ? `has ${res.tally.breaks.length} place(s) where the balance does not follow.` : "still cannot be checked against a balance."}` }); },
      onError: fail("Could not add the row"),
    });
  };

  const doSend = () => send.mutate({ documentId, data: { bankAccountId: Number(accountId) } }, {
    onSuccess: (res) => { setSendResult(res); refresh(); inv(getListTransactionsQueryKey(caseId), getListBankAccountsQueryKey(caseId), getListStatementsQueryKey(caseId), getGetCaseSummaryQueryKey(caseId)); },
    onError: fail("Could not send the rows"),
  });
  const doMap = (remap: boolean) => map.mutate({ documentId, data: { remap } }, { onSuccess: (res) => { setMapResult(res); refresh(); }, onError: fail("Could not map the rows") });

  const back = <Link href={`/cases/${caseId}/documents`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" data-testid="link-back-documents"><ArrowLeft className="h-3.5 w-3.5" />Documents</Link>;
  if (q.isLoading) return <div className="space-y-3">{back}<LoadingRows /></div>;
  if (q.isError || !d) return <div className="space-y-3">{back}<ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;

  const account = accts.data?.find((x) => String(x.id) === accountId);
  const mapped = live.filter((r) => r.suggestedCategory).length;
  const selectedRow = rows.find((r) => r.id === selected) ?? null;
  const canEdit = a.canEdit && !d.reading;
  const validRow = (v: { date: string; particulars: string; debit: string; credit: string; reason: string }) => v.reason.trim().length >= 3;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {back}
          <h2 className="font-display text-xl truncate mt-1" data-testid="text-statement-name">{d.name}</h2>
          <p className="text-xs text-muted-foreground">Every row read from this statement, beside the page it was read from. The rows are checked against the statement's own running balance.</p>
        </div>
        {canEdit && tally && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setAdding({ page: String(selectedRow?.page ?? page), afterRowId: selectedRow?.id ?? null, date: "", ref: "", particulars: "", debit: "", credit: "", balance: "", reason: "" })} data-testid="button-add-row"><Plus />Add a missing row</Button>
            <Button variant="outline" size="sm" disabled={map.isPending || !live.length} onClick={() => doMap(false)} data-testid="button-map-rows">{map.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}{map.isPending ? "Mapping every row…" : mapped ? "Map remaining rows" : "Map rows to heads"}</Button>
          </div>
        )}
      </div>

      {d.reading && <Notice tone="brass" icon={<Loader2 className="h-4 w-4 shrink-0 mt-px animate-spin" />}>This document is being read right now. Scanned pages are read by two AI readers and checked, which takes about a minute per page. The rows appear here when reading has finished.</Notice>}
      {d.readError && <Notice tone="danger">The document could not be read: {d.readError}</Notice>}

      {!tally ? (!d.reading && <EmptyState title="No statement rows were found" body="No bank statement table was found in this document. If it is a statement, set its category to Bank statement on the Documents tab and read it again." />) : (
        <>
          <div className={cn("rounded-lg border p-4", tally.status === "ties" ? "border-[hsl(var(--success)/0.3)] bg-[hsl(var(--success)/0.05)]" : tally.status === "does_not_tie" ? "border-destructive/25 bg-destructive/5" : "border-[hsl(var(--brass)/0.3)] bg-[hsl(var(--brass-soft))]")} data-testid="statement-tally">
            <div className="flex flex-wrap items-center gap-2">
              <Tag tone={tallyTone(tally.status)} data-testid="tag-tally-status"><TallyIcon status={tally.status} />{tallyLabel(tally.status)}</Tag>
              <span className="text-sm">{tallySentence({ status: tally.status, rowCount: tally.rowCount, closingBalance: tally.closingBalance, gaps: tally.breaks.length })}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-3">
              <Stat label="Rows" value={n(tally.rowCount)} hint={sentCount ? `${n(sentCount)} sent to Transactions` : "None sent yet"} />
              <Stat label="Total credits" value={inr(tally.totalCredit)} tone="teal" hint={tally.printedTotalCredit != null ? `Printed total ${inr(tally.printedTotalCredit)}` : undefined} />
              <Stat label="Total debits" value={inr(tally.totalDebit)} hint={tally.printedTotalDebit != null ? `Printed total ${inr(tally.printedTotalDebit)}` : undefined} />
              <Stat label="Opening balance" value={tally.openingBalance != null ? inr(tally.openingBalance) : "—"} />
              <Stat label="Closing balance" value={tally.closingBalance != null ? inr(tally.closingBalance) : "—"} />
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2.5 text-[11px] text-muted-foreground">
              <span>How it was read:</span>
              {tally.readers.includes("code") && <Tag>From the file itself, no AI</Tag>}
              {(() => { const ai = tally.readers.filter((r) => r !== "code"); return ai.length ? <Tag title={ai.join(", ")}>{ai.length > 1 ? `${ai.length} different AI readers, cross-checked` : "One AI reader"} · {ai.join(" + ")}</Tag> : null; })()}
              {tally.editedRows > 0 && <Tag tone="brass">{n(tally.editedRows)} changed by hand</Tag>}
            </div>
            {tally.breaks.length > 0 && (
              <ul className="mt-3 space-y-1.5" data-testid="list-gaps">
                {tally.breaks.map((g, i) => {
                  const at = rows.find((r) => r.page === g.page && r.rowNo === g.rowNo);
                  return (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/20 bg-card px-3 py-2 text-xs">
                      <span>{gapText(g)}</span>
                      <Button size="sm" variant="outline" className="h-7" onClick={() => { setFilter("page"); setPage(g.page); setSelected(at?.id ?? null); setReveal(at?.id ?? null); }} data-testid={`button-show-gap-${i}`}>Show page {g.page}</Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {tally.warnings.length > 0 && <ul className="mt-2.5 text-xs list-disc pl-5 space-y-0.5 text-[hsl(36_60%_24%)]">{tally.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          </div>

          {a.canEdit && (
            <Panel title="Send the rows to Transactions" description="Rows already sent and duplicates of existing entries are skipped, so this is safe to repeat. Each entry keeps a link to its page.">
              {!accts.data?.length ? <div className="text-xs text-muted-foreground">Add the bank account on the <Link href={`/cases/${caseId}/accounts`} className="underline">Accounts tab</Link> first.</div> : (
                <div className="flex flex-wrap items-center gap-2">
                  <select className={cn(nativeSelect, "min-w-64")} value={accountId} onChange={(e) => setAccountId(e.target.value)} data-testid="select-send-account">
                    <option value="">Choose the bank account</option>
                    {accts.data.map((x) => <option key={x.id} value={x.id}>{x.bankName} {x.maskedAccountNumber} — {x.accountHolder}</option>)}
                  </select>
                  <ConfirmButton destructive={false} title={`Send ${n(live.length)} rows to Transactions?`} confirmLabel="Send rows"
                    description={<>The rows go to <b>{account?.bankName} {account?.maskedAccountNumber}</b>.{sentCount > 0 && ` ${n(sentCount)} were sent before and will be skipped.`}{tally.status === "does_not_tie" && " This statement does not tie to its printed balance: an entry may be missing, so totals in Transactions may be short until the gaps are resolved."}{toCheck.length > 0 && ` ${n(toCheck.length)} row(s) still need checking and will be marked as flagged in Transactions.`}</>}
                    onConfirm={doSend}
                    trigger={<Button disabled={!accountId || send.isPending || d.reading || !live.length} data-testid="button-send-rows">{send.isPending ? <Loader2 className="animate-spin" /> : <Send />}Send to Transactions</Button>} />
                  {sentCount > 0 && <Link href={`/cases/${caseId}/transactions`} className="text-xs text-primary hover:underline">Open Transactions</Link>}
                </div>
              )}
            </Panel>
          )}

          {mapResult && <MapResult r={mapResult} />}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
            <div className="rounded-lg border bg-card overflow-hidden">
              <div className="flex flex-wrap items-center gap-1.5 p-2 border-b text-xs">
                {([["check", `To check (${n(toCheck.length)})`], ["all", `All rows (${n(live.length)})`], ["page", `Page ${page} only`]] as const).map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setFilter(k)} data-testid={`filter-rows-${k}`}
                    className={cn("rounded-md border px-2.5 py-1 font-medium", filter === k ? "border-[hsl(var(--teal))] bg-accent/50 text-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>
                ))}
                <span className="ml-auto text-muted-foreground">Click a row to see its page</span>
              </div>
              {!shown.length ? <EmptyState icon={<Check className="h-6 w-6" />} title={filter === "check" ? "No rows waiting to be checked" : "No rows on this page"} body={filter === "check" ? "Every row passed the balance check or was confirmed by a person." : undefined} /> : (
                <div className="overflow-auto max-h-[calc(100dvh-220px)]">
                  <table className="w-full text-[12.5px] dense-table">
                    <thead className="bg-muted sticky top-0 z-[1]"><tr><th className="text-left">Row</th><th className="text-left">Date</th><th className="text-left w-full">Particulars</th><th className="text-right">Debit</th><th className="text-right">Credit</th><th className="text-right">Balance</th>{a.canEdit && <th className="sticky right-0 bg-muted" />}</tr></thead>
                    <tbody>
                      {shown.map((r) => {
                        const flagged = r.needsReview && !r.isConfirmed;
                        const atGap = gapRows.has(`${r.page}:${r.rowNo ?? ""}`) && r.kind === "txn";
                        return (
                          <tr key={r.id} onClick={() => pick(r)} data-testid={`row-statement-row-${r.id}`}
                            className={cn("cursor-pointer align-top", r.isRemoved && "opacity-50", r.kind !== "txn" && "text-muted-foreground italic", flagged && "bg-[hsl(var(--brass-soft))]", selected === r.id && "!bg-accent")}>
                            <td className="num text-muted-foreground whitespace-nowrap">{r.rowNo ?? "—"}<div className="text-[10.5px] not-italic">p.{r.page}</div></td>
                            <td className="num whitespace-nowrap">{r.dateText}</td>
                            <td className="min-w-[150px] !whitespace-normal">
                              <div className={cn("break-words", r.isRemoved && "line-through")}>{r.particulars}{r.ref && <span className="num text-[11px] text-muted-foreground"> · {r.ref}</span>}</div>
                              <div className="flex flex-wrap gap-1 mt-0.5 not-italic">
                                {r.kind !== "txn" && <Tag>{human(r.kind)}</Tag>}
                                {r.isRemoved && <Tag>Removed</Tag>}
                                {atGap && !r.isRemoved && <Tag tone="danger">Balance does not follow here</Tag>}
                                {flagged && !atGap && <Tag tone="brass">Check against the page</Tag>}
                                {r.isConfirmed && <Tag tone="success"><Check className="h-3 w-3" />Confirmed</Tag>}
                                {r.isAdded ? <Tag tone="brass">Added by hand</Tag> : r.isEdited && <Tag tone="brass">Corrected by hand</Tag>}
                                {r.check === "corrected" && !r.isEdited && <Tag title="The amount was printed in the other column; the running balance showed which column is right.">Column set by balance</Tag>}
                                {(r.reader === "reader_a" || r.reader === "reader_b" || r.reader === "reread") && <Tag title={READER[r.reader]}>{r.reader === "reread" ? "Second look" : "One reader"}</Tag>}
                                {r.suggestedCategory && <Tag tone="teal" title={r.suggestionReason ?? undefined}><Sparkles className="h-3 w-3" />{human(r.suggestedCategory)}</Tag>}
                                {r.transactionId != null && <Tag tone="navy">Sent</Tag>}
                              </div>
                              {flagged && r.flag && <div className="text-[11px] mt-0.5 text-[hsl(36_60%_24%)] not-italic">{r.flag}</div>}
                              {(r.isEdited || r.isRemoved || r.isAdded) && r.editReason && <div className="text-[11px] mt-0.5 text-muted-foreground not-italic">Reason: {r.editReason}</div>}
                              {r.isEdited && !r.isAdded && (r.origDebit !== r.debit || r.origCredit !== r.credit || r.origBalance !== r.balance || r.origDateText !== r.dateText || r.origParticulars !== r.particulars) && (
                                <div className="text-[11px] mt-0.5 text-muted-foreground not-italic">As read: {r.origDateText} · {r.origParticulars.slice(0, 60)} · Dr {r.origDebit != null ? inr(r.origDebit) : "—"} · Cr {r.origCredit != null ? inr(r.origCredit) : "—"} · Bal {r.origBalance != null ? inr(r.origBalance) : "—"}</div>
                              )}
                            </td>
                            <td className="text-right"><Money v={r.debit} dim /></td>
                            <td className="text-right text-[hsl(var(--teal))]"><Money v={r.credit} dim /></td>
                            <td className="text-right text-muted-foreground"><Money v={r.balance} dim /></td>
                            {a.canEdit && (
                              <td className={cn("text-right whitespace-nowrap not-italic sticky right-0", selected === r.id ? "bg-accent" : flagged ? "bg-[hsl(var(--brass-soft))]" : "bg-card")} onClick={(e) => e.stopPropagation()}>
                                {canEdit && r.kind === "txn" && (busyRow === r.id ? <Loader2 className="h-4 w-4 animate-spin inline" /> : r.isRemoved ? (
                                  <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => setRemoving({ row: r, reason: "" })} data-testid={`button-restore-row-${r.id}`}><Undo2 />Restore</Button>
                                ) : (
                                  <div className="flex justify-end gap-0.5">
                                    {(r.needsReview || r.isConfirmed) && <Button size="icon" variant="ghost" className={cn("h-7 w-7", r.isConfirmed && "text-[hsl(var(--success))]")} title={r.isConfirmed ? "Mark for checking again" : "I checked this row against the page: it is right"} onClick={() => patch(r, { confirmed: !r.isConfirmed })} data-testid={`button-confirm-row-${r.id}`}><Check /></Button>}
                                    <Button size="icon" variant="ghost" className="h-7 w-7" title="Correct this row" onClick={() => { pick(r); setEdit({ row: r, date: r.dateText, ref: r.ref, particulars: r.particulars, debit: amt(r.debit), credit: amt(r.credit), balance: amt(r.balance), reason: "" }); }} data-testid={`button-edit-row-${r.id}`}><Pencil /></Button>
                                    <Button size="icon" variant="ghost" className="h-7 w-7" title="This line is not a transaction on the page: remove it" onClick={() => setRemoving({ row: r, reason: "" })} data-testid={`button-remove-row-${r.id}`}><Trash2 /></Button>
                                  </div>
                                ))}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="xl:sticky xl:top-14">
              {d.hasPageImages ? <PageViewer documentId={documentId} page={page} pageCount={d.pageCount} onPage={(p) => { setPage(p); if (filter === "page") setSelected(null); }} />
                : <Notice>This file is a spreadsheet or text file, so there is no page picture. Its rows were read directly from the file, without AI. Download the file from the Documents tab to compare.</Notice>}
              {selectedRow && <div className="mt-2 rounded-md border bg-card px-3 py-2 text-xs" data-testid="selected-row-note"><b>Row {selectedRow.rowNo ?? "—"}</b> · page {selectedRow.page} · {READER[selectedRow.reader]}{selectedRow.flag && !selectedRow.isConfirmed ? <div className="mt-0.5 text-[hsl(36_60%_24%)]">{selectedRow.flag}</div> : null}</div>}
            </div>
          </div>
        </>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle className="font-display font-medium text-xl">Correct row {edit?.row.rowNo ?? ""}</DialogTitle><DialogDescription>Page {edit?.row.page}. Type what the page shows. The values as first read stay on record, and the balance check runs again when you save.</DialogDescription></DialogHeader>
          {edit && <RowFields v={edit} patch={(p) => setEdit({ ...edit, ...p })} reasonHint="Required, for example: checked against the original page." />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
            <Button disabled={!edit || !validRow(edit) || upd.isPending} onClick={saveEdit} data-testid="button-save-row">{upd.isPending && <Loader2 className="animate-spin" />}Record correction</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adding} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle className="font-display font-medium text-xl">Add a missing row</DialogTitle><DialogDescription>Only for a transaction that is printed on the page but was not read. It is marked as added by hand, and the balance check runs again.</DialogDescription></DialogHeader>
          {adding && <>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Page"><Input className="num" type="number" min={1} value={adding.page} onChange={(e) => setAdding({ ...adding, page: e.target.value })} data-testid="input-row-page" /></Field>
              <Field label="Place it after" className="col-span-2">
                <select className={nativeSelect} value={adding.afterRowId ?? ""} onChange={(e) => setAdding({ ...adding, afterRowId: e.target.value ? Number(e.target.value) : null })} data-testid="select-row-after">
                  <option value="">At the very beginning</option>
                  {rows.filter((r) => !r.isRemoved).map((r) => <option key={r.id} value={r.id}>{r.rowNo ? `Row ${r.rowNo}` : human(r.kind)} · p.{r.page} · {r.dateText} · {r.particulars.slice(0, 40)}</option>)}
                </select>
              </Field>
            </div>
            <RowFields v={adding} patch={(p) => setAdding({ ...adding, ...p })} reasonHint="Required, for example: printed on page 3 between rows 41 and 42 but not read." />
          </>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdding(null)}>Cancel</Button>
            <Button disabled={!adding || !validRow(adding) || !adding.date.trim() || !adding.particulars.trim() || (!num(adding.debit) && !num(adding.credit)) || add.isPending} onClick={saveAdd} data-testid="button-save-new-row">{add.isPending && <Loader2 className="animate-spin" />}Add row</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display font-medium text-xl">{removing?.row.isRemoved ? "Restore" : "Remove"} row {removing?.row.rowNo ?? ""}?</DialogTitle>
            <DialogDescription>{removing?.row.isRemoved ? "The row is counted again in the totals and the balance check." : "Use this when the line is not a transaction on the page (for example a repeated row or a total read as an entry). The row stays on record as removed and can be restored."}</DialogDescription>
          </DialogHeader>
          {removing && <Field label="Reason *"><Textarea rows={2} value={removing.reason} onChange={(e) => setRemoving({ ...removing, reason: e.target.value })} data-testid="input-remove-reason" /></Field>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button disabled={!removing || removing.reason.trim().length < 3 || upd.isPending} onClick={() => removing && patch(removing.row, { removed: !removing.row.isRemoved, reason: removing.reason.trim() }, () => setRemoving(null))} data-testid="button-confirm-remove">{removing?.row.isRemoved ? "Restore row" : "Remove row"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!sendResult} onOpenChange={(o) => !o && setSendResult(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle className="font-display font-medium text-xl">{n(sendResult?.sent ?? 0)} rows sent to Transactions</DialogTitle><DialogDescription>Out of {n(sendResult?.rows ?? 0)} transaction rows in this statement.</DialogDescription></DialogHeader>
          {sendResult && (
            <div className="space-y-3 text-sm" data-testid="send-result">
              <div className="grid grid-cols-3 gap-2">
                {[["Sent now", sendResult.sent], ["Sent before", sendResult.alreadySent], ["Duplicates skipped", sendResult.duplicatesSkipped]].map(([k, v]) => (
                  <div key={k as string} className="rounded border p-3"><div className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-semibold">{k}</div><div className="num text-xl">{n(v as number)}</div></div>
                ))}
              </div>
              {sendResult.flaggedSent > 0 && <Notice tone="brass">{n(sendResult.flaggedSent)} of the rows sent still need checking against the page. They are marked as flagged in Transactions.</Notice>}
              {sendResult.skipped.length > 0 && <div><div className="text-xs font-semibold mb-1 text-destructive">Not sent ({sendResult.skipped.length})</div><ul className="text-xs list-disc pl-5 space-y-0.5 max-h-32 overflow-auto">{sendResult.skipped.map((s, i) => <li key={i}>Row {s.rowNo ?? "—"}, page {s.page}: {s.reason}</li>)}</ul></div>}
              {sendResult.warnings.length > 0 && <ul className="text-xs list-disc pl-5 space-y-0.5 text-[hsl(36_60%_24%)]">{sendResult.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSendResult(null)}>Close</Button>
            <Link href={`/cases/${caseId}/transactions`} className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" data-testid="link-open-transactions">Open Transactions</Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function StatementReview() {
  return <CaseLayout>{(c) => <Body c={c} />}</CaseLayout>;
}

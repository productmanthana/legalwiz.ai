import { useEffect, useRef, useState } from "react";
import { Plus, Pencil, Trash2, Upload, Landmark, Loader2, CheckCircle2, XCircle, AlertTriangle, FileUp } from "lucide-react";
import { Link } from "wouter";
import {
  useListBankAccounts, useCreateBankAccount, useUpdateBankAccount, useDeleteBankAccount, useImportStatement, useListStatements, useListFamilyMembers,
  useRequestUploadUrl, useCreateDocument, useGetDocumentStatement, getGetDocumentStatementQueryKey, getListDocumentsQueryKey,
  getListBankAccountsQueryKey, getListStatementsQueryKey, getListTransactionsQueryKey, getGetCaseSummaryQueryKey, getGetDashboardSummaryQueryKey, getGetFinancialOverviewQueryKey,
  type Case, type BankAccount, type BankAccountInput, type StatementImportResult, type StatementImportInputFileType,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CaseLayout, access, useCaseId } from "@/components/case-layout";
import { Panel, LoadingRows, ErrorState, EmptyState, ConfirmButton, Tag, StatusBadge, useInvalidate, Field, Notice, Money } from "@/components/common";
import { EntityFormDialog, type FieldDef } from "@/components/entity-form";
import { fdate, fdatetime, human, n, errMsg, opts } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { TallyIcon, tallyLabel, tallySentence, tallyTone, statementPath } from "@/components/statement-tally";

/** PDF and picture statements are stored as a case document and read page by page; CSV and Excel are read at once. */
const READ_AS_DOCUMENT = /\.(pdf|png|jpe?g|webp)$/i;

async function sha256(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Follows a PDF or scanned statement while it is read, then shows the balance check and how many rows reached the account. */
function DocumentImportProgress({ caseId, documentId, onDone, onAnother }: { caseId: number; documentId: number; onDone: () => void; onAnother: () => void }) {
  const inv = useInvalidate();
  const q = useGetDocumentStatement(documentId, { query: { queryKey: getGetDocumentStatementQueryKey(documentId), refetchInterval: (query) => (!query.state.data || query.state.data.reading ? 4000 : false) } });
  const d = q.data;
  const finished = !!d && !d.reading;
  useEffect(() => {
    if (finished) inv(getListBankAccountsQueryKey(caseId), getListStatementsQueryKey(caseId), getListTransactionsQueryKey(caseId), getListDocumentsQueryKey(caseId), getGetCaseSummaryQueryKey(caseId), getGetDashboardSummaryQueryKey(), getGetFinancialOverviewQueryKey());
  }, [finished]); // eslint-disable-line react-hooks/exhaustive-deps
  const live = d?.rows.filter((r) => !r.isRemoved && r.kind === "txn") ?? [];
  const sent = live.filter((r) => r.transactionId != null).length;
  const toCheck = live.filter((r) => r.needsReview && !r.isConfirmed).length;
  const t = d?.tally;
  return (
    <div className="space-y-4 rise" data-testid="document-import-progress">
      {!finished ? (
        <Notice tone="brass" icon={<Loader2 className="h-4 w-4 shrink-0 mt-px animate-spin" />}>
          <b>The statement was uploaded and is being read.</b> A PDF with selectable text takes a few seconds. Scanned pages are read by two AI readers and checked against the running balance, about a minute per page. You can close this window: reading continues, and the rows are added to this account when it finishes. The file is also kept under Documents.
        </Notice>
      ) : d.readError ? <Notice tone="danger">The statement could not be read: {d.readError}</Notice>
        : !t ? <Notice tone="danger">No bank statement table was found in this file, so nothing was added to the account.</Notice> : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Tag tone={tallyTone(t.status)} data-testid="tag-import-tally"><TallyIcon status={t.status} />{tallyLabel(t.status)}</Tag>
              <span className="text-sm">{tallySentence({ status: t.status, rowCount: t.rowCount, closingBalance: t.closingBalance, gaps: t.breaks.length })}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[["Rows read", t.rowCount], ["Added to this account", sent], ["Rows to check", toCheck]].map(([k, v]) => (
                <div key={k as string} className="rounded border p-3"><div className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-semibold">{k}</div><div className="num text-xl">{n(v as number)}</div></div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border p-3">Total credits<div className="num text-sm"><Money v={t.totalCredit} /></div></div>
              <div className="rounded border p-3">Total debits<div className="num text-sm"><Money v={t.totalDebit} /></div></div>
            </div>
            {sent < live.length && <Notice tone="brass">{n(live.length - sent)} row(s) were not added, either because the same entry already exists in this account or because the row could not be used. Open the rows to see them.</Notice>}
            {t.status !== "ties" && <Notice tone={t.status === "does_not_tie" ? "danger" : "brass"}>{t.status === "does_not_tie" ? "An entry may be missing or misread where the balance does not follow. Open the rows to see each place beside its page and correct it." : "Check the rows against the pages before relying on the totals."}</Notice>}
          </>
        )}
      <div className="flex flex-wrap justify-end gap-2">
        {finished && t && <Link href={statementPath(caseId, documentId)} className="inline-flex h-9 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted" data-testid="link-review-imported">Check the rows against the pages</Link>}
        {finished && <Button variant="outline" onClick={onAnother}>Import another</Button>}
        <Button onClick={onDone}>{finished ? "Done" : "Close"}</Button>
      </div>
    </div>
  );
}

function readFile(file: File, asText: boolean): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(r.error);
    r.onload = () => {
      const v = r.result as string;
      res(asText ? v : v.slice(v.indexOf(",") + 1));
    };
    asText ? r.readAsText(file) : r.readAsDataURL(file);
  });
}

function ImportDialog({ account, open, onOpenChange }: { account: BankAccount | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const caseId = useCaseId();
  const imp = useImportStatement();
  const inv = useInvalidate();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [ob, setOb] = useState(""); const [cb, setCb] = useState("");
  const [result, setResult] = useState<StatementImportResult | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const reqUrl = useRequestUploadUrl(); const createDoc = useCreateDocument();
  const [docId, setDocId] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const reset = () => { setFile(null); setOb(""); setCb(""); setResult(null); setDocId(null); };
  const asDocument = !!file && READ_AS_DOCUMENT.test(file.name);

  const run = async () => {
    if (!file || !account) return;
    if (asDocument) {
      setUploading(true);
      try {
        const contentType = file.type || "application/octet-stream";
        const hash = await sha256(file);
        const { uploadURL, objectPath } = await reqUrl.mutateAsync({ data: { name: file.name, size: file.size, contentType } });
        // Cookies go to this app's own server only: the storage service refuses an upload that carries them.
        const put = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": contentType }, credentials: "same-origin" });
        if (!put.ok) throw new Error(`Upload failed (${put.status})`);
        const doc = await createDoc.mutateAsync({ caseId, data: { name: file.name, category: "bank_statement", description: `Statement of ${account.bankName} ${account.maskedAccountNumber}`, objectPath, sha256: hash, sizeBytes: file.size, contentType, importToAccountId: account.id } });
        inv(getListDocumentsQueryKey(caseId));
        setDocId(doc.id);
      } catch (e) {
        toast({ title: "Import failed", description: errMsg(e), variant: "destructive" });
      } finally {
        setUploading(false);
      }
      return;
    }
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    const fileType: StatementImportInputFileType = ext === "csv" ? "csv" : "xlsx";
    const content = await readFile(file, fileType === "csv");
    imp.mutate({ accountId: account.id, data: { fileName: file.name, fileType, content, declaredOpeningBalance: ob ? Number(ob) : null, declaredClosingBalance: cb ? Number(cb) : null } }, {
      onSuccess: (r) => { setResult(r); inv(getListBankAccountsQueryKey(caseId), getListStatementsQueryKey(caseId), getListTransactionsQueryKey(caseId), getGetCaseSummaryQueryKey(caseId), getGetDashboardSummaryQueryKey(), getGetFinancialOverviewQueryKey()); },
      onError: (e) => toast({ title: "Import failed", description: errMsg(e), variant: "destructive" }),
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display font-medium text-xl">Import statement</DialogTitle>
          <DialogDescription>{account?.bankName} · <span className="num">{account?.maskedAccountNumber}</span></DialogDescription>
        </DialogHeader>
        {docId != null ? <DocumentImportProgress caseId={caseId} documentId={docId} onDone={() => { onOpenChange(false); reset(); }} onAnother={reset} /> : !result ? (
          <div className="space-y-4">
            <button type="button" onClick={() => ref.current?.click()} data-testid="button-pick-file"
              className={cn("w-full rounded-lg border-2 border-dashed p-6 text-center transition-colors", file ? "border-[hsl(var(--teal))] bg-accent/40" : "hover:bg-muted/60")}>
              <FileUp className="h-6 w-6 mx-auto text-[hsl(var(--teal))]" />
              <div className="text-sm mt-2 font-medium">{file ? file.name : "Choose a CSV, Excel, PDF or scanned statement"}</div>
              <div className="text-xs text-muted-foreground mt-1">{file ? `${n(file.size)} bytes` : ".csv, .xlsx, .xls, .pdf, or a photo / scan (.jpg, .png)"}</div>
            </button>
            <input ref={ref} type="file" accept=".csv,.xlsx,.xls,.pdf,.png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="input-file" />
            {asDocument ? (
              <Notice tone="teal">PDF and scanned statements are read page by page. Every row is checked against the running balance printed on the statement, and you are told plainly if anything is missing. The file is also kept under Documents, where each row can be checked beside its page.</Notice>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Declared opening balance" hint="Optional, from the statement header"><Input className="num text-right" type="number" step="any" value={ob} onChange={(e) => setOb(e.target.value)} data-testid="input-opening" /></Field>
                  <Field label="Declared closing balance" hint="Used for the balance check"><Input className="num text-right" type="number" step="any" value={cb} onChange={(e) => setCb(e.target.value)} data-testid="input-closing" /></Field>
                </div>
                <Notice>Expected CSV columns: <span className="num">Date, Value Date, Description/Narration, Ref No, Debit/Withdrawal, Credit/Deposit, Balance</span>. PDF and scanned statements can be imported here too.</Notice>
              </>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={run} disabled={!file || imp.isPending || uploading} data-testid="button-run-import">{imp.isPending || uploading ? <Loader2 className="animate-spin" /> : <Upload />}{uploading ? "Uploading…" : "Import"}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rise" data-testid="import-result">
            <div className="flex items-center gap-2">
              {result.status === "imported" ? <CheckCircle2 className="h-5 w-5 text-[hsl(var(--success))]" /> : result.status === "imported_with_warnings" ? <AlertTriangle className="h-5 w-5 text-[hsl(var(--brass))]" /> : <XCircle className="h-5 w-5 text-destructive" />}
              <span className="font-display text-lg">{result.status === "unsupported" ? "Format not supported" : human(result.status)}</span>
              <StatusBadge status={result.status} />
            </div>
            {result.status === "unsupported" && <Notice tone="danger">This file could not be read as a table of transactions. Check that it is a bank statement with date, debit, credit and balance columns.</Notice>}
            <div className="grid grid-cols-3 gap-2">
              {[["Rows read", result.rowsRead], ["Imported", result.imported], ["Duplicates skipped", result.duplicatesSkipped]].map(([k, v]) => (
                <div key={k as string} className="rounded border p-3"><div className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-semibold">{k}</div><div className="num text-xl">{n(v as number)}</div></div>
              ))}
            </div>
            <div className="rounded border p-3 text-sm">
              <div className="flex items-center justify-between"><span className="font-medium">Balance check</span><StatusBadge status={result.balanceCheck.status} /></div>
              <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                <div>Computed closing<div className="num"><Money v={result.balanceCheck.computedClosing} /></div></div>
                <div>Declared closing<div className="num"><Money v={result.balanceCheck.declaredClosing} /></div></div>
                <div>Running-balance breaks<div className={cn("num", result.balanceCheck.breaks ? "text-destructive" : "")}>{n(result.balanceCheck.breaks ?? 0)}</div></div>
              </div>
            </div>
            {!!result.detectedColumns?.length && <div className="text-xs"><span className="text-muted-foreground">Detected columns: </span>{result.detectedColumns.map((c) => <Tag key={c} className="mr-1">{c}</Tag>)}</div>}
            {!!result.warnings.length && <div><div className="text-xs font-semibold mb-1 text-[hsl(var(--brass))]">Warnings</div><ul className="text-xs list-disc pl-5 space-y-0.5">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
            {!!result.errors.length && <div><div className="text-xs font-semibold mb-1 text-destructive">Errors</div><ul className="text-xs list-disc pl-5 space-y-0.5">{result.errors.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={reset}>Import another</Button><Button onClick={() => onOpenChange(false)}>Done</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Body({ c }: { c: Case }) {
  const caseId = useCaseId();
  const a = access(c);
  const inv = useInvalidate();
  const { toast } = useToast();
  const accts = useListBankAccounts(caseId);
  const stmts = useListStatements(caseId);
  const fam = useListFamilyMembers(caseId);
  const create = useCreateBankAccount(); const upd = useUpdateBankAccount(); const del = useDeleteBankAccount();
  const [form, setForm] = useState<{ open: boolean; edit?: BankAccount }>({ open: false });
  const [importFor, setImportFor] = useState<BankAccount | null>(null);
  const refresh = () => inv(getListBankAccountsQueryKey(caseId), getGetCaseSummaryQueryKey(caseId), getGetDashboardSummaryQueryKey());

  const fields: FieldDef[] = [
    { name: "bankName", label: "Bank", required: true },
    { name: "accountHolder", label: "Account holder", required: true },
    { name: "maskedAccountNumber", label: "Account number (masked)", required: true, placeholder: "XXXX XXXX 4821", hint: "Store only the last 4 digits." },
    { name: "accountType", label: "Type", type: "select", options: opts(["savings", "current", "fixed_deposit", "loan", "credit_card", "other"]) },
    { name: "ownership", label: "Ownership", type: "select", options: opts(["self", "spouse", "joint", "family_member", "other"]) },
    { name: "familyMemberId", label: "Family member", type: "select", nullableSelect: true, options: (fam.data ?? []).map((f) => ({ value: String(f.id), label: f.name })) },
    { name: "ifsc", label: "IFSC" }, { name: "branch", label: "Branch" },
    { name: "jointHolders", label: "Joint holders", full: true },
    { name: "openingDate", label: "Opened", type: "date" }, { name: "closingDate", label: "Closed", type: "date" },
  ];

  return (
    <div className="space-y-5">
      <Panel title="Bank accounts" description="Account numbers are stored masked." bodyClass="p-0"
        actions={a.canEdit && <Button size="sm" onClick={() => setForm({ open: true })} data-testid="button-add-account"><Plus />Add account</Button>}>
        {accts.isLoading ? <div className="p-4"><LoadingRows /></div> : accts.isError ? <div className="p-4"><ErrorState error={accts.error} onRetry={() => accts.refetch()} /></div> : !accts.data?.length ? (
          <EmptyState icon={<Landmark className="h-6 w-6" />} title="No accounts yet" body="Add each bank, FD, loan or card account held by the subject or family." action={a.canEdit && <Button onClick={() => setForm({ open: true })}><Plus />Add account</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm dense-table">
              <thead className="bg-muted/50"><tr><th className="text-left">Bank / holder</th><th className="text-left">Account</th><th className="text-left">Type</th><th className="text-left">Ownership</th><th className="text-right">Txns</th><th className="text-left">Coverage</th><th className="text-right">Credits</th><th className="text-right">Debits</th><th /></tr></thead>
              <tbody className="stagger">
                {accts.data.map((x) => (
                  <tr key={x.id} data-testid={`row-account-${x.id}`}>
                    <td><div className="font-medium">{x.bankName}</div><div className="text-[11px] text-muted-foreground">{x.accountHolder}{x.branch ? ` · ${x.branch}` : ""}</div></td>
                    <td className="num text-xs">{x.maskedAccountNumber}</td>
                    <td className="text-xs">{human(x.accountType)}</td>
                    <td><Tag tone={x.ownership === "self" ? "navy" : "muted"}>{human(x.ownership)}</Tag></td>
                    <td className="text-right num">{n(x.transactionCount)}</td>
                    <td className="text-xs num">{x.firstTransactionDate ? `${fdate(x.firstTransactionDate)} – ${fdate(x.lastTransactionDate)}` : "—"}</td>
                    <td className="text-right"><Money v={x.totalCredits} dim /></td>
                    <td className="text-right"><Money v={x.totalDebits} dim /></td>
                    <td className="text-right">
                      {a.canEdit && <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => setImportFor(x)} data-testid={`button-import-${x.id}`}><Upload />Import</Button>
                        <Button size="icon" variant="ghost" onClick={() => setForm({ open: true, edit: x })} data-testid={`button-edit-account-${x.id}`}><Pencil /></Button>
                        <ConfirmButton title="Delete account?" description="Its imported transactions will also be removed." onConfirm={() => del.mutate({ accountId: x.id }, { onSuccess: () => { refresh(); inv(getListTransactionsQueryKey(caseId)); }, onError: (e) => toast({ title: "Delete failed", description: errMsg(e), variant: "destructive" }) })}
                          trigger={<Button size="icon" variant="ghost" data-testid={`button-delete-account-${x.id}`}><Trash2 /></Button>} />
                      </div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="Imported statements" description="Every import is fingerprinted; re-importing the same rows skips duplicates." bodyClass="p-0">
        {stmts.isLoading ? <div className="p-4"><LoadingRows rows={3} /></div> : stmts.isError ? <div className="p-4"><ErrorState error={stmts.error} /></div> : !stmts.data?.length ? <EmptyState title="No statements imported" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm dense-table">
              <thead className="bg-muted/50"><tr><th className="text-left">File</th><th className="text-left">Account</th><th className="text-left">Period</th><th className="text-right">Rows</th><th className="text-right">Dupes</th><th className="text-left">Balance</th><th className="text-left">Status</th><th className="text-left">Hash</th><th className="text-right">Imported</th></tr></thead>
              <tbody>
                {stmts.data.map((s) => (
                  <tr key={s.id} data-testid={`row-statement-${s.id}`}>
                    <td className="max-w-[220px] truncate">{s.fileName} <Tag>{s.fileType.toUpperCase()}</Tag>{!!s.warnings?.length && <Tag tone="brass" className="ml-1">{s.warnings.length} warnings</Tag>}</td>
                    <td className="text-xs">{s.bankName} <span className="num">{s.maskedAccountNumber}</span></td>
                    <td className="text-xs num">{s.periodStart ? `${fdate(s.periodStart)} – ${fdate(s.periodEnd)}` : "—"}</td>
                    <td className="text-right num">{n(s.rowsImported)}</td>
                    <td className="text-right num">{n(s.duplicatesSkipped)}</td>
                    <td><StatusBadge status={s.balanceCheckStatus ?? "not_available"} /></td>
                    <td><StatusBadge status={s.status} /></td>
                    <td className="num text-[11px] text-muted-foreground" title={s.fileHash}>{s.fileHash.slice(0, 10)}…</td>
                    <td className="text-right num text-xs">{fdatetime(s.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <EntityFormDialog open={form.open} onOpenChange={(o) => setForm({ open: o, edit: form.edit })} title={form.edit ? "Edit account" : "Add bank account"} fields={fields}
        initial={form.edit ? (form.edit as unknown as Record<string, unknown>) : { accountType: "savings", ownership: "self" }} pending={create.isPending || upd.isPending}
        onSubmit={(v) => {
          const data = v as unknown as BankAccountInput;
          const cb = { onSuccess: () => { setForm({ open: false }); refresh(); }, onError: (e: unknown) => toast({ title: "Save failed", description: errMsg(e), variant: "destructive" }) };
          form.edit ? upd.mutate({ accountId: form.edit.id, data }, cb) : create.mutate({ caseId, data }, cb);
        }} />
      <ImportDialog account={importFor} open={!!importFor} onOpenChange={(o) => !o && setImportFor(null)} />
    </div>
  );
}

export default function Accounts() {
  return <CaseLayout>{(c) => <Body c={c} />}</CaseLayout>;
}

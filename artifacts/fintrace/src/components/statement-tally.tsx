import { CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";
import { Link } from "wouter";
import type { StatementSummary } from "@workspace/api-client-react";
import { Tag } from "@/components/common";
import { inr, n } from "@/lib/format";

type Status = StatementSummary["status"];

export const tallyTone = (s: Status) => (s === "ties" ? "success" : s === "does_not_tie" ? "danger" : "brass") as "success" | "danger" | "brass";
export const tallyLabel = (s: Status) => (s === "ties" ? "Ties" : s === "does_not_tie" ? "Does not tie" : "Cannot be checked");
export const TallyIcon = ({ status, className = "h-3 w-3" }: { status: Status; className?: string }) =>
  status === "ties" ? <CheckCircle2 className={className} /> : status === "does_not_tie" ? <AlertTriangle className={className} /> : <HelpCircle className={className} />;

export const statementPath = (caseId: number, documentId: number) => `/cases/${caseId}/documents/${documentId}/statement`;

/** What the balance check found, in one plain sentence. */
export function tallySentence(s: Pick<StatementSummary, "status" | "rowCount" | "closingBalance"> & { gaps: number }) {
  if (s.status === "ties") return `${n(s.rowCount)} rows read. Every row follows from the one before${s.closingBalance != null ? `, down to the closing balance of ${inr(s.closingBalance)}` : ""}.`;
  if (s.status === "does_not_tie") return `${n(s.rowCount)} rows read, but the balance does not follow at ${n(s.gaps)} place${s.gaps === 1 ? "" : "s"}. An entry may be missing or misread there.`;
  return `${n(s.rowCount)} rows read. This statement prints no running balance or totals, so it cannot be proved complete.`;
}

/** Tag on a document: did its statement rows tie to the printed balance. Opens the row review. */
export function StatementTag({ caseId, documentId, s }: { caseId: number; documentId: number; s: StatementSummary }) {
  return (
    <Link href={statementPath(caseId, documentId)} title={`${tallySentence(s)} Click to check the rows.`} data-testid={`tag-statement-${documentId}`}>
      <Tag tone={tallyTone(s.status)} className="hover:brightness-95 cursor-pointer">
        <TallyIcon status={s.status} />
        {tallyLabel(s.status)} · {n(s.rowCount)} rows
        {s.status === "does_not_tie" && ` · ${n(s.gaps)} gap${s.gaps === 1 ? "" : "s"}`}
        {s.flaggedRows > 0 && ` · ${n(s.flaggedRows)} to check`}
      </Tag>
    </Link>
  );
}

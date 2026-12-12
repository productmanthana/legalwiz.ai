import { Loader2, ScanSearch, AlertTriangle, Eye, RefreshCw } from "lucide-react";
import { useReindexDocument, getListDocumentsQueryKey, type Document } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton, Tag, useInvalidate } from "@/components/common";
import { useToast } from "@/hooks/use-toast";
import { errMsg } from "@/lib/format";

export const isIndexing = (d: Document) => d.indexStatus === "queued" || d.indexStatus === "processing";

/** Search-index badge: how the document was read (text / vision) and whether it is searchable. */
export function DocumentIndexTag({ d }: { d: Document }) {
  if (isIndexing(d)) return <Tag tone="brass" data-testid={`tag-index-${d.id}`}><Loader2 className="h-3 w-3 animate-spin" />{d.indexStatus === "queued" ? "Queued" : d.indexProgress ? `${d.indexProgress}…` : "Reading…"}</Tag>;
  if (d.indexStatus === "failed") return <span title={d.indexError ?? undefined}><Tag tone="danger" data-testid={`tag-index-${d.id}`}><AlertTriangle className="h-3 w-3" />Not searchable</Tag></span>;
  if (d.indexStatus !== "indexed") return null;
  // Rows were read, but search is not set up on this server: do not call the document searchable.
  if (!d.indexedChunks) return d.statement ? null : <span title={d.indexError ?? undefined}><Tag data-testid={`tag-index-${d.id}`}><ScanSearch className="h-3 w-3" />Read · no rows found</Tag></span>;
  const title = [`${d.indexedPages} page(s), ${d.indexedChunks} passage(s)`, d.visionPages ? `${d.visionPages} page(s) read by vision AI` : "", d.indexError ?? ""].filter(Boolean).join(" · ");
  return (
    <span title={title}>
      <Tag tone="success" data-testid={`tag-index-${d.id}`}>
        {d.visionPages ? <Eye className="h-3 w-3" /> : <ScanSearch className="h-3 w-3" />}
        Searchable{d.visionPages ? ` · ${d.visionPages} vision` : ""}
        {d.indexError && <AlertTriangle className="h-3 w-3" />}
      </Tag>
    </span>
  );
}

export function ReindexButton({ d, caseId, onStarted }: { d: Document; caseId: number; onStarted?: () => void }) {
  const re = useReindexDocument();
  const inv = useInvalidate();
  const { toast } = useToast();
  const run = () => re.mutate({ documentId: d.id }, { onSuccess: () => { inv(getListDocumentsQueryKey(caseId)); onStarted?.(); }, onError: (e) => toast({ title: "Could not read again", description: errMsg(e), variant: "destructive" }) });
  const button = (
    <Button size="icon" variant="ghost" title="Read this document again" disabled={re.isPending || isIndexing(d)} onClick={d.statement?.editedRows ? undefined : run} data-testid={`button-reindex-${d.id}`}>
      <RefreshCw />
    </Button>
  );
  // A new reading replaces the rows, so corrections made by hand would be lost without warning.
  if (!d.statement?.editedRows) return button;
  return (
    <ConfirmButton trigger={button} title="Read this statement again?" confirmLabel="Read again"
      description={`You corrected, added or removed ${d.statement.editedRows} row(s) by hand. Reading again replaces all rows with a fresh reading, so those corrections and any rows you added by hand will be lost. Entries already sent to Transactions stay there.`}
      onConfirm={run} />
  );
}

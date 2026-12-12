import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, FileSignature, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PageHeader, Panel, LoadingRows, ErrorState, EmptyState, Tag } from "@/components/common";
import { getJson } from "@/lib/declaration";

interface Row { id: number; userId: number | null; signedName: string; email: string; role: string; firmName: string | null; mobile: string | null; version: string; acceptedAt: string; ipAddress: string | null; userAgent: string | null }
interface Resp { currentVersion: string; totalUsers: number; items: Row[] }

const base = import.meta.env.BASE_URL;
const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Super admin: every signed declaration, with the signed PDF copy. */
export default function DeclarationsAdmin() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ["admin-declarations"], queryFn: () => getJson<Resp>("admin/declarations") });
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.items ?? []).filter((r) => !s || [r.signedName, r.email, r.firmName, r.mobile].some((v) => v?.toLowerCase().includes(s)));
  }, [data, q]);
  const signedNow = new Set((data?.items ?? []).filter((r) => r.version === data?.currentVersion).map((r) => r.userId)).size;

  return (
    <div>
      <PageHeader eyebrow="Super admin" title="Signed declarations" description="Every user signs the declaration once before using the workspace. Open or download any signed copy." />
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-5">
          <div className="rounded-lg border bg-card p-4"><div className="text-xs text-muted-foreground">Signed current version</div><div className="num text-2xl mt-1" data-testid="text-declarations-signed">{signedNow} <span className="text-sm text-muted-foreground">of {data.totalUsers} active users</span></div></div>
          <div className="rounded-lg border bg-card p-4"><div className="text-xs text-muted-foreground">Total signed copies</div><div className="num text-2xl mt-1">{data.items.length}</div></div>
          <div className="rounded-lg border bg-card p-4 col-span-2 md:col-span-1"><div className="text-xs text-muted-foreground">Current version</div><div className="num text-2xl mt-1">{data.currentVersion}</div></div>
        </div>
      )}
      <Panel title="Signed copies" actions={<div className="relative"><Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, firm…" className="h-8 pl-8 w-56" data-testid="input-declarations-search" /></div>} bodyClass="p-0">
        {isLoading && <div className="p-4"><LoadingRows /></div>}
        {error && <div className="p-4"><ErrorState error={error} onRetry={() => refetch()} /></div>}
        {data && !items.length && <EmptyState icon={<FileSignature className="h-6 w-6" />} title={q ? "No match" : "No declarations signed yet"} body={q ? undefined : "Signed copies appear here as soon as users sign."} />}
        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wide text-muted-foreground border-b">
                <tr><th className="px-4 py-2.5">Signed by</th><th className="px-4 py-2.5">Role / firm</th><th className="px-4 py-2.5">Signed on (IST)</th><th className="px-4 py-2.5">IP address</th><th className="px-4 py-2.5">Version</th><th className="px-4 py-2.5 text-right">Copy</th></tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-muted/40" data-testid={`row-declaration-${r.id}`}>
                    <td className="px-4 py-3"><div className="font-medium">{r.signedName}</div><div className="text-xs text-muted-foreground">{r.email}{r.mobile ? ` · ${r.mobile}` : ""}</div></td>
                    <td className="px-4 py-3"><div>{r.role}</div><div className="text-xs text-muted-foreground">{r.firmName ?? "—"}</div></td>
                    <td className="px-4 py-3 whitespace-nowrap">{fmt(r.acceptedAt)}</td>
                    <td className="px-4 py-3 font-mono text-xs" title={r.userAgent ?? undefined}>{r.ipAddress ?? "—"}</td>
                    <td className="px-4 py-3">{r.version === data?.currentVersion ? <Tag tone="teal">{r.version}</Tag> : <Tag>{r.version}</Tag>}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <a href={`${base}api/admin/declarations/${r.id}/pdf`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs hover:bg-muted mr-1.5" data-testid={`link-declaration-view-${r.id}`}><Eye className="h-3.5 w-3.5" />View</a>
                      <a href={`${base}api/admin/declarations/${r.id}/pdf?download=1`} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs hover:bg-muted" data-testid={`link-declaration-download-${r.id}`}><Download className="h-3.5 w-3.5" />PDF</a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

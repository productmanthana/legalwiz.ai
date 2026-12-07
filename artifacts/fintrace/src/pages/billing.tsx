import { useEffect, useState } from "react";
import { Redirect } from "wouter";
import { Receipt, RefreshCw } from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, Panel, Stat, LoadingRows, ErrorState, Notice, Tag } from "@/components/common";
import { inr } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type Row = {
  userId: number; displayName: string; email: string; superAdmin: boolean;
  calls24h: number; spent24hPaise: number; saved24hPaise: number;
  calls30d: number; spent30dPaise: number; saved30dPaise: number;
  monthlyBudgetPaise: number; remainingPaise: number;
};
type Spend = { calls24h: number; spent24hPaise: number; saved24hPaise: number; calls30d: number; spent30dPaise: number; saved30dPaise: number };
type Billing = {
  configured: boolean;
  defaultBudgetPaise: number;
  rows: Row[];
  system: Spend;
  orphan: Spend;
  totals: { calls24h: number; spent24hPaise: number; calls30d: number; spent30dPaise: number; saved30dPaise: number; budgetPaise: number; remainingPaise: number };
};

const rupees = (paise: number) => inr(paise / 100);
const api = `${import.meta.env.BASE_URL}api`;

export default function Billing() {
  const me = useGetMe();
  if (me.isLoading) return <LoadingRows rows={6} />;
  if (!me.data?.isSuperAdmin) return <Redirect to="/dashboard" />;
  return <BillingPage />;
}

function BillingPage() {
  const [d, setD] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true);
    try {
      const res = await fetch(`${api}/billing/usage`, { credentials: "include" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not load billing");
      setD(body as Billing);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load billing");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => { load(); }, []);

  const setBudget = (userId: number, monthlyBudgetPaise: number) => {
    setD((cur) => {
      if (!cur) return cur;
      const rows = cur.rows.map((r) => r.userId === userId ? { ...r, monthlyBudgetPaise, remainingPaise: monthlyBudgetPaise - r.spent30dPaise } : r);
      return {
        ...cur,
        rows,
        totals: {
          ...cur.totals,
          budgetPaise: rows.reduce((a, r) => a + r.monthlyBudgetPaise, 0),
          remainingPaise: rows.reduce((a, r) => a + r.remainingPaise, 0),
        },
      };
    });
  };

  return (
    <div>
      <PageHeader eyebrow="Super admin" title="Billing"
        description="Indian Kanoon spend by person over the last 30 days, against each person's monthly allowance."
        actions={<Button variant="outline" onClick={load} disabled={busy} data-testid="button-billing-refresh"><RefreshCw className={cn(busy && "animate-spin")} />Refresh</Button>} />

      {error ? <ErrorState error={error} onRetry={load} /> : !d ? <LoadingRows rows={6} /> : (
        <>
          {!d.configured && <div className="mb-4"><Notice tone="brass">Indian Kanoon is not configured, so no spend is being recorded. Add the API key to start metering calls.</Notice></div>}

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 stagger">
            <Stat label="Spent, last 30 days" value={rupees(d.totals.spent30dPaise)} hint={`${d.totals.calls30d} calls`} />
            <Stat label="Saved by caching" value={rupees(d.totals.saved30dPaise)} hint="Reused results never paid for twice" tone="teal" />
            <Stat label="Allowance this month" value={rupees(d.totals.budgetPaise)} hint="Sum of every person's monthly allowance" />
            <Stat label="Remaining" value={rupees(d.totals.remainingPaise)} hint="Allowance minus spend" tone={d.totals.remainingPaise < 0 ? "danger" : undefined} />
          </div>

          <Panel title="Spend by person" description="24 hours and 30 days, with the monthly allowance set for each account." bodyClass="p-0">
            <div className="overflow-x-auto"><table className="w-full text-[12.5px] dense-table">
              <thead className="bg-muted/50"><tr>
                <th className="text-left">Person</th>
                <th className="text-right">Calls (24h)</th>
                <th className="text-right">Spent (24h)</th>
                <th className="text-right">Spent (30 days)</th>
                <th className="text-right">Saved (30 days)</th>
                <th className="text-right">Monthly allowance</th>
                <th className="text-right">Remaining</th>
              </tr></thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r.userId} data-testid={`row-billing-${r.userId}`}>
                    <td>
                      <div className="font-medium">{r.displayName}</div>
                      <div className="text-[11px] text-muted-foreground">{r.email}</div>
                    </td>
                    <td className="num text-right">{r.calls24h}</td>
                    <td className="num text-right">{rupees(r.spent24hPaise)}</td>
                    <td className="num text-right">{rupees(r.spent30dPaise)}</td>
                    <td className="num text-right text-[hsl(var(--teal))]">{rupees(r.saved30dPaise)}</td>
                    <td className="text-right"><BudgetCell row={r} onSaved={(p) => setBudget(r.userId, p)} /></td>
                    <td className={cn("num text-right font-medium", r.remainingPaise < 0 ? "text-destructive" : "text-[hsl(var(--success))]")} data-testid={`text-remaining-${r.userId}`}>
                      {r.remainingPaise < 0 ? `${rupees(-r.remainingPaise)} over` : rupees(r.remainingPaise)}
                    </td>
                  </tr>
                ))}
                {d.orphan.calls30d > 0 && (
                  <tr className="text-muted-foreground">
                    <td>
                      <div className="font-medium text-foreground">Removed accounts</div>
                      <div className="text-[11px]">Spend from accounts that no longer exist</div>
                    </td>
                    <td className="num text-right">{d.orphan.calls24h}</td>
                    <td className="num text-right">{rupees(d.orphan.spent24hPaise)}</td>
                    <td className="num text-right">{rupees(d.orphan.spent30dPaise)}</td>
                    <td className="num text-right">{rupees(d.orphan.saved30dPaise)}</td>
                    <td className="text-right"><Tag>No allowance</Tag></td>
                    <td className="text-right">—</td>
                  </tr>
                )}
                {d.system.calls30d > 0 && (
                  <tr className="text-muted-foreground">
                    <td>
                      <div className="font-medium text-foreground">System (case watches)</div>
                      <div className="text-[11px]">Automatic daily searches not tied to a person</div>
                    </td>
                    <td className="num text-right">{d.system.calls24h}</td>
                    <td className="num text-right">{rupees(d.system.spent24hPaise)}</td>
                    <td className="num text-right">{rupees(d.system.spent30dPaise)}</td>
                    <td className="num text-right">{rupees(d.system.saved30dPaise)}</td>
                    <td className="text-right"><Tag>No allowance</Tag></td>
                    <td className="text-right">—</td>
                  </tr>
                )}
              </tbody>
            </table></div>
          </Panel>
        </>
      )}
    </div>
  );
}

/** Inline editor for one person's monthly allowance, saved in rupees. */
function BudgetCell({ row, onSaved }: { row: Row; onSaved: (paise: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const value = draft ?? String(Math.round(row.monthlyBudgetPaise / 100));
  const changed = draft !== null && Number(draft) * 100 !== row.monthlyBudgetPaise;

  const save = async () => {
    const paise = Math.round(Number(value) * 100);
    if (!Number.isFinite(paise) || paise < 0) {
      toast({ title: "Enter an allowance in rupees", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${api}/billing/users/${row.userId}/budget`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthlyBudgetPaise: paise }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not save the allowance");
      onSaved(body.monthlyBudgetPaise);
      setDraft(null);
      toast({ title: "Allowance updated", description: `${row.displayName}: ${rupees(body.monthlyBudgetPaise)} a month` });
    } catch (e) {
      toast({ title: "Could not save", description: e instanceof Error ? e.message : "Try again", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center justify-end gap-1">
      <span className="text-muted-foreground">₹</span>
      <Input className="h-8 w-24 text-right num" inputMode="numeric" value={value}
        onChange={(e) => setDraft(e.target.value.replace(/[^\d.]/g, ""))} data-testid={`input-budget-${row.userId}`} />
      {changed && <Button size="sm" variant="outline" className="h-8" onClick={save} disabled={saving} data-testid={`button-save-budget-${row.userId}`}>{saving ? "Saving…" : "Save"}</Button>}
    </div>
  );
}

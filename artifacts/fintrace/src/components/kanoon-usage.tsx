import { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";

type Usage = { configured: boolean; calls: number; paidCalls: number; cachedCalls: number; costPaise: number; savedPaise: number };

const inr = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

/**
 * Running Indian Kanoon meter: what was spent and what caching saved, over the last 24 hours.
 * Spend is a super-admin-only figure, so it renders for those two accounts and nobody else.
 */
export function KanoonUsage() {
  const { data: me } = useGetMe();
  const superAdmin = !!me?.isSuperAdmin;
  const [u, setU] = useState<Usage | null>(null);

  useEffect(() => {
    if (!superAdmin) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/legal-kanoon/usage`, { credentials: "include" });
        if (res.ok && alive) setU(await res.json());
      } catch {
        // The meter is informational; never break the page for it.
      }
    };
    load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, [superAdmin]);

  if (!superAdmin || !u?.configured) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mb-4" data-testid="kanoon-usage">
      <Receipt className="h-3.5 w-3.5" />
      <span className="font-medium text-foreground">Judgment search usage, last 24 hours</span>
      <span>{u.calls} calls</span>
      <span>{inr(u.costPaise)} spent</span>
      <span>{u.cachedCalls} served from cache ({inr(u.savedPaise)} saved)</span>
    </div>
  );
}

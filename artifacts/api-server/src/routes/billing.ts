import { Router, type IRouter, type Request, type Response } from "express";
import { eq, gte, sql } from "drizzle-orm";
import { db, usersTable, kanoonApiCallsTable } from "@workspace/db";
import { currentUser, intParam, isSuperAdmin } from "../lib/access";
import { audit } from "../lib/audit";
import { kanoonConfigured } from "../lib/indianKanoon";

const router: IRouter = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
/** Default monthly Indian Kanoon allowance per person, in paise (₹500). */
const DEFAULT_BUDGET_PAISE = 50_000;
const MAX_BUDGET_PAISE = 10_000_000;

/** Billing is a super-admin surface: spend per person is never exposed to other accounts. */
function requireSuperAdmin(req: Request, res: Response): boolean {
  if (!isSuperAdmin(currentUser(req))) {
    res.status(403).json({ error: "Only a super admin can view billing" });
    return false;
  }
  return true;
}

type Spend = { calls: number; paidCalls: number; cachedCalls: number; costPaise: number; savedPaise: number };

async function spendSince(since: Date): Promise<Map<number | null, Spend>> {
  const rows = await db
    .select({
      userId: kanoonApiCallsTable.userId,
      calls: sql<number>`count(*)::int`,
      paidCalls: sql<number>`coalesce(sum(case when ${kanoonApiCallsTable.cached} then 0 else 1 end), 0)::int`,
      cachedCalls: sql<number>`coalesce(sum(case when ${kanoonApiCallsTable.cached} then 1 else 0 end), 0)::int`,
      costPaise: sql<number>`coalesce(sum(${kanoonApiCallsTable.costPaise}), 0)::int`,
      savedPaise: sql<number>`coalesce(sum(${kanoonApiCallsTable.savedPaise}), 0)::int`,
    })
    .from(kanoonApiCallsTable)
    .where(gte(kanoonApiCallsTable.createdAt, since))
    .groupBy(kanoonApiCallsTable.userId);
  return new Map(rows.map((r) => [r.userId, r]));
}

const EMPTY: Spend = { calls: 0, paidCalls: 0, cachedCalls: 0, costPaise: 0, savedPaise: 0 };

router.get("/billing/usage", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;

  const [last24h, last30d] = await Promise.all([
    spendSince(new Date(Date.now() - DAY_MS)),
    spendSince(new Date(Date.now() - 30 * DAY_MS)),
  ]);

  const users = await db.select().from(usersTable).orderBy(usersTable.id);
  const rows = users.map((u) => {
    const d30 = last30d.get(u.id) ?? EMPTY;
    const d1 = last24h.get(u.id) ?? EMPTY;
    const budget = u.kanoonBudgetPaise;
    return {
      userId: u.id,
      displayName: u.displayName,
      email: u.email,
      superAdmin: isSuperAdmin(u),
      calls24h: d1.calls,
      spent24hPaise: d1.costPaise,
      saved24hPaise: d1.savedPaise,
      calls30d: d30.calls,
      spent30dPaise: d30.costPaise,
      saved30dPaise: d30.savedPaise,
      monthlyBudgetPaise: budget,
      remainingPaise: budget - d30.costPaise,
    };
  });

  const unattributed = last30d.get(null) ?? EMPTY;
  const unattributed24h = last24h.get(null) ?? EMPTY;

  // Spend whose account no longer exists still belongs in the totals.
  const known = new Set(users.map((u) => u.id));
  const orphan = (m: Map<number | null, Spend>) => {
    let out: Spend = { ...EMPTY };
    for (const [id, v] of m) {
      if (id === null || known.has(id)) continue;
      out = { calls: out.calls + v.calls, paidCalls: out.paidCalls + v.paidCalls, cachedCalls: out.cachedCalls + v.cachedCalls, costPaise: out.costPaise + v.costPaise, savedPaise: out.savedPaise + v.savedPaise };
    }
    return out;
  };
  const orphan30 = orphan(last30d);
  const orphan24 = orphan(last24h);

  res.json({
    configured: kanoonConfigured(),
    defaultBudgetPaise: DEFAULT_BUDGET_PAISE,
    rows,
    system: {
      calls24h: unattributed24h.calls,
      spent24hPaise: unattributed24h.costPaise,
      saved24hPaise: unattributed24h.savedPaise,
      calls30d: unattributed.calls,
      spent30dPaise: unattributed.costPaise,
      saved30dPaise: unattributed.savedPaise,
    },
    orphan: {
      calls24h: orphan24.calls,
      spent24hPaise: orphan24.costPaise,
      saved24hPaise: orphan24.savedPaise,
      calls30d: orphan30.calls,
      spent30dPaise: orphan30.costPaise,
      saved30dPaise: orphan30.savedPaise,
    },
    totals: {
      calls24h: rows.reduce((a, r) => a + r.calls24h, unattributed24h.calls + orphan24.calls),
      spent24hPaise: rows.reduce((a, r) => a + r.spent24hPaise, unattributed24h.costPaise + orphan24.costPaise),
      calls30d: rows.reduce((a, r) => a + r.calls30d, unattributed.calls + orphan30.calls),
      spent30dPaise: rows.reduce((a, r) => a + r.spent30dPaise, unattributed.costPaise + orphan30.costPaise),
      saved30dPaise: rows.reduce((a, r) => a + r.saved30dPaise, unattributed.savedPaise + orphan30.savedPaise),
      budgetPaise: rows.reduce((a, r) => a + r.monthlyBudgetPaise, 0),
      remainingPaise: rows.reduce((a, r) => a + r.remainingPaise, 0),
    },
  });
});

router.patch("/billing/users/:userId/budget", async (req, res): Promise<void> => {
  if (!requireSuperAdmin(req, res)) return;
  const paise = Math.round(Number(req.body?.monthlyBudgetPaise));
  if (!Number.isFinite(paise) || paise < 0 || paise > MAX_BUDGET_PAISE) {
    res.status(400).json({ error: "Enter a monthly allowance between ₹0 and ₹1,00,000" });
    return;
  }
  const userId = intParam(req, "userId");
  const [before] = await db.select().from(usersTable).where(eq(usersTable.id, userId));
  if (!before) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  const [updated] = await db.update(usersTable).set({ kanoonBudgetPaise: paise }).where(eq(usersTable.id, userId)).returning();
  await audit(req, {
    action: "billing.budget_updated",
    entityType: "user",
    entityId: userId,
    summary: `Set the monthly legal-search allowance for ${updated!.email} to ₹${(paise / 100).toFixed(2)}`,
    previous: { monthlyBudgetPaise: before.kanoonBudgetPaise },
    next: { monthlyBudgetPaise: updated!.kanoonBudgetPaise },
  });
  res.json({ userId, monthlyBudgetPaise: updated!.kanoonBudgetPaise });
});

export default router;

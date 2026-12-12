import { eq, isNull } from "drizzle-orm";
import { db, firmsTable, usersTable, type Firm, type User } from "@workspace/db";
import { logger } from "./logger";

/**
 * Every user belongs to a firm. Accounts made before firms existed (and seeded demo accounts) get
 * a firm of their own, named after their organisation or themselves, and become its admin.
 * Runs at start-up; only users without a firm are touched.
 */
export async function ensureFirms(): Promise<void> {
  const loose = await db.select().from(usersTable).where(isNull(usersTable.firmId));
  for (const u of loose) {
    const [f] = await db.insert(firmsTable).values({ name: u.organisation?.trim() || u.displayName, city: u.city }).returning();
    await db.update(usersTable).set({ firmId: f!.id, isFirmAdmin: true }).where(eq(usersTable.id, u.id));
  }
  if (loose.length) logger.info({ count: loose.length }, "Placed existing accounts in their own firms");
}

export async function firmOf(user: Pick<User, "firmId">): Promise<Firm | null> {
  if (!user.firmId) return null;
  const [f] = await db.select().from(firmsTable).where(eq(firmsTable.id, user.firmId));
  return f ?? null;
}

/** The workspace that fits a profession: authorised officers review shared cases, everyone else prepares them. */
export function workspaceFor(role: string): "client" | "investigation" {
  return role === "investigation_officer" ? "investigation" : "client";
}

export function serializeFirm(f: Firm) {
  return {
    id: f.id,
    name: f.name,
    hasLogo: !!f.logoPath,
    logoUrl: f.logoPath ? `firms/${f.id}/logo?v=${encodeURIComponent(f.logoPath.slice(-8))}` : null,
    address: f.address,
    phone: f.phone,
    email: f.email,
    city: f.city,
    status: f.status as "active" | "suspended",
    createdAt: f.createdAt.toISOString(),
  };
}

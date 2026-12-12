import { and, eq } from "drizzle-orm";
import { db, auditLogsTable, usersTable } from "@workspace/db";
import { hashPassword } from "./auth";

/**
 * The platform owner's account is always a super admin (manages firms and users, sees Indian Kanoon
 * spend, billing and every user's audit history). Created on boot when missing; an existing account
 * is promoted. The password below is applied once per account (marked by an audit line), so a later
 * change made in the app is not overwritten on the next start. Bump PASSWORD_MARK to apply it again.
 */
const SUPER_ADMINS = [
  { email: "drsampathkumarpatil@gmail.com", displayName: "Dr Sampath Kumar Patil" },
  { email: "sanjk0604@gmail.com", displayName: "Sanjay K" },
] as const;

export const SUPER_ADMIN_PASSWORD = "idealabs123";
const PASSWORD_MARK = "superadmin.password_seeded_v2";

async function applySeedPasswordOnce(userId: number, displayName: string): Promise<void> {
  const [done] = await db.select({ id: auditLogsTable.id }).from(auditLogsTable)
    .where(and(eq(auditLogsTable.action, PASSWORD_MARK), eq(auditLogsTable.entityId, userId)));
  if (done) return;
  await db.update(usersTable).set({ passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD) }).where(eq(usersTable.id, userId));
  await db.insert(auditLogsTable).values({ userId: null, userName: null, action: PASSWORD_MARK, entityType: "user", entityId: userId, summary: `Super-admin password set for ${displayName}` });
}

export async function seedSuperAdmins(): Promise<void> {
  for (const spec of SUPER_ADMINS) {
    const email = spec.email.toLowerCase();
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, email));
    if (existing) {
      await db
        .update(usersTable)
        .set({
          role: "admin",
          onboarded: true,
          isSuperAdmin: true,
          isActive: true,
        })
        .where(eq(usersTable.id, existing.id));
      await applySeedPasswordOnce(existing.id, existing.displayName);
      continue;
    }
    const [created] = await db
      .insert(usersTable)
      .values({
        email,
        displayName: spec.displayName,
        passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD),
        workspace: "client",
        role: "admin",
        onboarded: true,
        isSuperAdmin: true,
      })
      .onConflictDoNothing()
      .returning();
    if (created) await applySeedPasswordOnce(created.id, created.displayName);
  }
}

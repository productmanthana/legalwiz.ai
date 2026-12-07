import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { hashPassword } from "./auth";

/**
 * The two platform super admins. Only these accounts see Indian Kanoon spend and the billing page,
 * and only they see every user's audit history. Created on boot when missing so the first sign-in
 * needs no manual setup; an existing account is promoted without touching its password.
 */
const SUPER_ADMINS = [
  { email: "drsampathkumarpatil@gmail.com", displayName: "Dr Sampath Kumar Patil" },
  { email: "sanjk0604@gmail.com", displayName: "Sanjay K" },
] as const;

export const SUPER_ADMIN_PASSWORD = "legal@8723";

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
          ...(existing.passwordHash ? {} : { passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD) }),
        })
        .where(eq(usersTable.id, existing.id));
      continue;
    }
    await db
      .insert(usersTable)
      .values({
        email,
        displayName: spec.displayName,
        passwordHash: await hashPassword(SUPER_ADMIN_PASSWORD),
        workspace: "client",
        role: "admin",
        onboarded: true,
      })
      .onConflictDoNothing();
  }
}

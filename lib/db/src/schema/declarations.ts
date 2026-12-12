import { index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/**
 * A user's signed declaration. The exact text the user saw is kept with the row (and its SHA-256),
 * so the signed copy can be reproduced word for word even after the declaration is revised.
 */
export const userDeclarationsTable = pgTable("user_declarations", {
  id: serial("id").primaryKey(),
  /** Kept when the user is deleted: the signed record is evidence. */
  userId: integer("user_id").references(() => usersTable.id, { onDelete: "set null" }),
  version: text("version").notNull(),
  /** Name typed by the user as their signature. */
  signedName: text("signed_name").notNull(),
  email: text("email").notNull(),
  role: text("role"),
  firmName: text("firm_name"),
  mobile: text("mobile"),
  /** The full declaration text as shown (title + paragraphs), JSON. */
  body: text("body").notNull(),
  bodySha256: text("body_sha256").notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("user_declarations_user_version_idx").on(t.userId, t.version),
  index("user_declarations_accepted_idx").on(t.acceptedAt),
]);

export type UserDeclaration = typeof userDeclarationsTable.$inferSelect;

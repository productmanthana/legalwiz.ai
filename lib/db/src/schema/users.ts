import { pgTable, text, serial, timestamp, boolean, integer, index } from "drizzle-orm/pg-core";

/** A firm, chambers or office. Every user belongs to one; its admins manage its users and logo. */
export const firmsTable = pgTable("firms", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  /** Stored logo file (App Storage object path). */
  logoPath: text("logo_path"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  city: text("city"),
  /** active | suspended — a suspended firm's users cannot sign in. */
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Firm = typeof firmsTable.$inferSelect;

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  /** scrypt hash, `salt:hash` in hex. */
  passwordHash: text("password_hash"),
  displayName: text("display_name").notNull(),
  workspace: text("workspace").notNull().default("client"),
  role: text("role").notNull().default("individual"),
  organisation: text("organisation"),
  firmId: integer("firm_id").references(() => firmsTable.id, { onDelete: "set null" }),
  /** Firm admins add users, change the logo and see every case owned by people in their firm. */
  isFirmAdmin: boolean("is_firm_admin").notNull().default(false),
  isSuperAdmin: boolean("is_super_admin").notNull().default(false),
  /** A switched-off user cannot sign in. */
  isActive: boolean("is_active").notNull().default(true),
  mobile: text("mobile"),
  barEnrolment: text("bar_enrolment"),
  city: text("city"),
  onboarded: boolean("onboarded").notNull().default(false),
  /** Monthly Indian Kanoon allowance in paise, used by the billing page. */
  kanoonBudgetPaise: integer("kanoon_budget_paise").notNull().default(50000),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof usersTable.$inferSelect;

/** Sign-in sessions; only a SHA-256 of the cookie token is stored. */
export const sessionsTable = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Shown to the user in "Signed-in devices"; the IP is stored only as a masked prefix. */
  userAgent: text("user_agent"),
  ipPrefix: text("ip_prefix"),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
});

/** Failed sign-in attempts, used to slow down password guessing. */
export const signInAttemptsTable = pgTable("sign_in_attempts", {
  id: serial("id").primaryKey(),
  email: text("email").notNull(),
  ipHash: text("ip_hash"),
  success: boolean("success").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sign_in_attempts_email_idx").on(t.email, t.createdAt)]);

import { boolean, date, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/**
 * News and judgment briefs written by a super admin and shown on the public home page,
 * alongside the latest judgments pulled live from Indian Kanoon.
 */
export const latestBriefsTable = pgTable("latest_briefs", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  summary: text("summary"),
  url: text("url"),
  court: text("court"),
  /** State the brief belongs to; null means it is shown everywhere. */
  state: text("state"),
  publishedOn: date("published_on", { mode: "string" }),
  active: boolean("active").notNull().default(true),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type LatestBriefRow = typeof latestBriefsTable.$inferSelect;

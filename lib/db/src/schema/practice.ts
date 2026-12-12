import { date, index, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { casesTable } from "./cases";

/** Hearing and order diary of a case: what happened on each date and when it is listed next. */
export const caseHearingsTable = pgTable("case_hearings", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull().references(() => casesTable.id, { onDelete: "cascade" }),
  hearingDate: date("hearing_date", { mode: "string" }).notNull(),
  court: text("court"),
  bench: text("bench"),
  /** Purpose / stage, e.g. "Arguments on bail", "Evidence". */
  stage: text("stage"),
  /** What happened, or the order passed. */
  outcome: text("outcome"),
  nextDate: date("next_date", { mode: "string" }),
  nextPurpose: text("next_purpose"),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("case_hearings_case_idx").on(t.caseId, t.hearingDate)]);

/** Limitation / filing deadlines worked out with the calculator and kept on a case. */
export const caseLimitationsTable = pgTable("case_limitations", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull().references(() => casesTable.id, { onDelete: "cascade" }),
  /** Key of the rule in the calculator's list ("custom" for a hand-entered period). */
  ruleKey: text("rule_key").notNull(),
  label: text("label").notNull(),
  provision: text("provision"),
  startDate: date("start_date", { mode: "string" }).notNull(),
  excludedDays: integer("excluded_days").notNull().default(0),
  deadline: date("deadline", { mode: "string" }).notNull(),
  note: text("note"),
  /** open | filed | dropped */
  status: text("status").notNull().default("open"),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("case_limitations_case_idx").on(t.caseId, t.deadline)]);

/** AI hearing-preparation outputs kept on the case: hearing briefs, mock-court sessions, client updates. */
export const casePrepTable = pgTable("case_prep", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull().references(() => casesTable.id, { onDelete: "cascade" }),
  /** brief | mock | client_update */
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  /** brief/client_update: { markdown, language? }; mock: { turns: [{ role, text }], feedback? } */
  data: jsonb("data").notNull(),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("case_prep_case_idx").on(t.caseId, t.kind)]);

export type CaseHearing = typeof caseHearingsTable.$inferSelect;
export type CaseLimitation = typeof caseLimitationsTable.$inferSelect;
export type CasePrep = typeof casePrepTable.$inferSelect;

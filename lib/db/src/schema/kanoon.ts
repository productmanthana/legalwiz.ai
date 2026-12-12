import { boolean, date, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { casesTable } from "./cases";

/** A judgment referenced by another judgment (cited / citing). */
export type KanoonCiteRef = { tid: string; title: string; court: string | null; url: string };

export type KanoonStoredResult = {
  tid: string;
  title: string;
  court: string | null;
  date: string | null;
  url: string;
  summary: string | null;
  /** Present when the search asked for citations (maxcites). */
  citeList?: KanoonCiteRef[];
};

/**
 * Judgments downloaded from Indian Kanoon. Kept permanently so the same judgment
 * is never paid for twice: opening it again is free.
 */
export const kanoonDocumentsTable = pgTable("kanoon_documents", {
  id: serial("id").primaryKey(),
  tid: text("tid").notNull(),
  title: text("title").notNull(),
  court: text("court"),
  publishDate: date("publish_date", { mode: "string" }),
  url: text("url").notNull(),
  textContent: text("text_content").notNull(),
  /** Judgments this one cites, and later judgments that cite it. */
  citeList: jsonb("cite_list").$type<KanoonCiteRef[]>().notNull().default([]),
  citedbyList: jsonb("citedby_list").$type<KanoonCiteRef[]>().notNull().default([]),
  /** Set when the citation lists have been fetched, so an empty list is not re-bought. */
  citesFetchedAt: timestamp("cites_fetched_at", { withTimezone: true }),
  /** The original court copy (origdoc), stored once. */
  originalHtml: text("original_html"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("kanoon_documents_tid_idx").on(t.tid)]);

/** Search results, reused for 24 hours so a repeated query costs nothing. */
export const kanoonSearchesTable = pgTable("kanoon_searches", {
  id: serial("id").primaryKey(),
  queryKey: text("query_key").notNull(),
  query: text("query").notNull(),
  page: integer("page").notNull().default(0),
  results: jsonb("results").$type<KanoonStoredResult[]>().notNull().default([]),
  found: integer("found").notNull().default(0),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("kanoon_searches_key_idx").on(t.queryKey)]);

/** Matching paragraphs (docfragment) for one judgment and one query, reused for a day. */
export const kanoonFragmentsTable = pgTable("kanoon_fragments", {
  id: serial("id").primaryKey(),
  queryKey: text("query_key").notNull(),
  tid: text("tid").notNull(),
  query: text("query").notNull(),
  fragments: jsonb("fragments").$type<string[]>().notNull().default([]),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("kanoon_fragments_key_idx").on(t.queryKey)]);

/** Every paid (or cache-served) call, for the running cost meter. */
export const kanoonApiCallsTable = pgTable("kanoon_api_calls", {
  id: serial("id").primaryKey(),
  userId: integer("user_id"),
  endpoint: text("endpoint").notNull(),
  query: text("query"),
  cached: boolean("cached").notNull().default(false),
  costPaise: integer("cost_paise").notNull().default(0),
  savedPaise: integer("saved_paise").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("kanoon_calls_created_idx").on(t.createdAt)]);

/** Cached AI answers, so an identical question is never paid for twice. */
export const aiAnswerCacheTable = pgTable("ai_answer_cache", {
  id: serial("id").primaryKey(),
  cacheKey: text("cache_key").notNull(),
  kind: text("kind").notNull(),
  payload: jsonb("payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("ai_answer_cache_key_idx").on(t.cacheKey)]);

/**
 * A case's legal-issue watch: one automatic Indian Kanoon search a day,
 * limited to judgments published since the last check.
 */
export const caseLegalWatchesTable = pgTable("case_legal_watches", {
  id: serial("id").primaryKey(),
  caseId: integer("case_id").notNull().references(() => casesTable.id, { onDelete: "cascade" }),
  query: text("query").notNull(),
  doctypes: text("doctypes"),
  /** Research since this date is the night-before hearing pack. */
  lastHearingDate: date("last_hearing_date", { mode: "string" }),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastSeenDate: date("last_seen_date", { mode: "string" }),
  enabled: boolean("enabled").notNull().default(true),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("case_legal_watches_case_idx").on(t.caseId)]);

/** Judgments delivered by a watch, stored so the list survives without paid calls. */
export const caseLegalAlertsTable = pgTable("case_legal_alerts", {
  id: serial("id").primaryKey(),
  watchId: integer("watch_id").notNull().references(() => caseLegalWatchesTable.id, { onDelete: "cascade" }),
  caseId: integer("case_id").notNull().references(() => casesTable.id, { onDelete: "cascade" }),
  tid: text("tid").notNull(),
  title: text("title").notNull(),
  court: text("court"),
  publishDate: date("publish_date", { mode: "string" }),
  url: text("url").notNull(),
  summary: text("summary"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("case_legal_alerts_unique_idx").on(t.watchId, t.tid)]);

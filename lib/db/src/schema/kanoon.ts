import { pgTable, text, serial, integer, jsonb, timestamp, date, boolean, index, uniqueIndex } from "drizzle-orm/pg-core";

export type KanoonStoredResult = {
  tid: string;
  title: string;
  court: string | null;
  date: string | null;
  url: string;
  summary: string | null;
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

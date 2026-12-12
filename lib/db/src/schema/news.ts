import { boolean, customType, date, index, integer, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/**
 * Janata Kanoon News: public reports written by AI from real Indian Kanoon judgments (facts only).
 * One story per judgment (`tid`). Super admins can hide a story or pin it to the top.
 */
export const newsStoriesTable = pgTable("news_stories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull(),
  /** Indian Kanoon document id of the judgment the story is written from. */
  tid: text("tid").notNull(),
  /** "sc" for the Supreme Court, "hc" for a High Court. */
  courtType: text("court_type").notNull(),
  /** "supreme-court" or the High Court key, e.g. "karnataka". */
  courtKey: text("court_key").notNull(),
  court: text("court").notNull(),
  headline: text("headline").notNull(),
  standfirst: text("standfirst").notNull(),
  /** Paragraphs separated by a blank line. */
  body: text("body").notNull(),
  outcome: text("outcome"),
  law: text("law"),
  topic: text("topic").notNull(),
  bench: text("bench"),
  judgmentTitle: text("judgment_title").notNull(),
  judgmentDate: date("judgment_date", { mode: "string" }),
  judgmentUrl: text("judgment_url").notNull(),
  imageKey: text("image_key").notNull(),
  /** Point-wise views of the judgment (takeaways, for lawyers, in simple words, sections). Null until written. */
  brief: jsonb("brief").$type<NewsBrief>(),
  hidden: boolean("hidden").notNull().default(false),
  pinned: boolean("pinned").notNull().default(false),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("news_stories_slug_idx").on(t.slug),
  uniqueIndex("news_stories_tid_idx").on(t.tid),
  index("news_stories_court_idx").on(t.courtKey),
]);

/** Judgments the news desk looked at and decided not to write up (too short, procedural), so they are not paid for again. */
export const newsSkippedTable = pgTable("news_skipped", {
  tid: text("tid").primaryKey(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NewsBrief = {
  /** 3 to 4 one-line takeaways. */
  keyPoints: string[];
  /** Headnote-style subject words, e.g. "Service law", "Regularisation". */
  catchwords: string[];
  caseNumber: string | null;
  plain: { whatHappened: string[]; whatCourtSaid: string[]; whatItMeans: string[] };
  lawyer: {
    issues: string[];
    held: string[];
    reasoning: string[];
    argumentsFor: string[];
    argumentsAgainst: string[];
    /** Only judgments named in the judgment text (checked in code). */
    precedents: { name: string; point: string }[];
  };
  provisions: { provision: string; act: string; how: string }[];
  finalOrder: string[];
  /** Advocates who appeared, from the judgment's appearance lines (absent on stories written before it was collected). */
  counsel?: NewsCounsel[];
};

export type NewsCounsel = { name: string; firm: string | null; side: "petitioner" | "respondent" | "other"; senior: boolean; government: boolean };

/**
 * "Listen" audio for a story: a short conversation between two hosts (a woman and a man, Indian
 * English voices) about the judgment. Kept in the database so it survives redeploys; streamed only,
 * never offered as a download.
 */
export const newsAudioTable = pgTable("news_audio", {
  storyId: integer("story_id").primaryKey().references(() => newsStoriesTable.id, { onDelete: "cascade" }),
  /** MP3 bytes. */
  audio: bytea("audio").notNull(),
  /** The conversation that was spoken, turn by turn. */
  script: jsonb("script").$type<{ speaker: "female" | "male"; text: string }[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type NewsStoryRow = typeof newsStoriesTable.$inferSelect;

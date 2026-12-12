import { boolean, index, integer, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/**
 * Public podcast / video episodes published by a super admin. An episode plays from a YouTube
 * link or from a file uploaded to App Storage (audio or video).
 */
export const podcastEpisodesTable = pgTable("podcast_episodes", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  /** Pinned above the comments to invite discussion. */
  question: text("question"),
  youtubeId: text("youtube_id"),
  mediaPath: text("media_path"),
  mediaType: text("media_type"),
  coverPath: text("cover_path"),
  // When an audio file and a cover picture are both given, they are merged into an MP4 (mediaPath);
  // the original audio is kept here so the video can be made again if the cover changes.
  audioPath: text("audio_path"),
  videoStatus: text("video_status"), // null | making | ready | failed
  videoError: text("video_error"),
  guests: text("guests"),
  category: text("category"),
  durationMinutes: integer("duration_minutes"),
  published: boolean("published").notNull().default(false),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  views: integer("views").notNull().default(0),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One like per visitor (anonymous cookie id) per episode. */
export const podcastLikesTable = pgTable("podcast_likes", {
  id: serial("id").primaryKey(),
  episodeId: integer("episode_id").notNull().references(() => podcastEpisodesTable.id, { onDelete: "cascade" }),
  visitorId: text("visitor_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("podcast_likes_visitor_idx").on(t.episodeId, t.visitorId)]);

export const podcastCommentsTable = pgTable("podcast_comments", {
  id: serial("id").primaryKey(),
  episodeId: integer("episode_id").notNull().references(() => podcastEpisodesTable.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  body: text("body").notNull(),
  userId: integer("user_id"),
  visitorId: text("visitor_id").notNull(),
  /** SHA-256 of the client IP, for rate limiting and abuse handling; the raw IP is not stored. */
  ipHash: text("ip_hash"),
  hidden: boolean("hidden").notNull().default(false),
  pinned: boolean("pinned").notNull().default(false),
  /** Set when the host replies, shown under the comment. */
  reply: text("reply"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("podcast_comments_episode_idx").on(t.episodeId)]);

export type PodcastEpisode = typeof podcastEpisodesTable.$inferSelect;
export type PodcastComment = typeof podcastCommentsTable.$inferSelect;

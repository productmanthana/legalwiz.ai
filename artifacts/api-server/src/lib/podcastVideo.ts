import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import { eq, inArray } from "drizzle-orm";
import { db, podcastEpisodesTable } from "@workspace/db";
import { ObjectStorageService } from "./objectStorage";
import { logger } from "./logger";

/**
 * Merges a podcast's cover picture and audio into one MP4 (the picture stays on screen for the
 * whole episode), so the episode plays as a video and can be shared or posted elsewhere.
 * Runs in the background; the audio keeps playing on the site until the video is ready.
 */
const storage = new ObjectStorageService();
const running = new Set<number>();

function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d: Buffer) => { err = (err + d.toString()).slice(-2000); });
    p.on("error", reject);
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${err.split("\n").slice(-4).join(" ")}`))));
  });
}

async function download(objectPath: string, to: string): Promise<void> {
  const f = await storage.getObjectEntityFile(objectPath);
  await pipeline(f.createReadStream() as Readable, createWriteStream(to));
}

export function makePodcastVideo(episodeId: number): void {
  if (running.has(episodeId)) return;
  running.add(episodeId);
  run(episodeId).catch((e) => logger.error({ err: e, episodeId }, "Podcast video merge crashed")).finally(() => running.delete(episodeId));
}

async function run(episodeId: number): Promise<void> {
  const [e] = await db.select().from(podcastEpisodesTable).where(eq(podcastEpisodesTable.id, episodeId));
  if (!e) return;
  const audio = e.mediaType === "audio" ? e.mediaPath : e.audioPath;
  if (!audio || !e.coverPath) { await db.update(podcastEpisodesTable).set({ videoStatus: null, videoError: null }).where(eq(podcastEpisodesTable.id, e.id)); return; }
  const startedWith = { audio, cover: e.coverPath };
  const dir = await mkdtemp(path.join(tmpdir(), "podcast-"));
  try {
    const a = path.join(dir, "audio"), c = path.join(dir, "cover"), out = path.join(dir, "episode.mp4");
    await Promise.all([download(audio, a), download(startedWith.cover, c)]);
    // 1280×720, picture fitted inside a dark frame; one frame per second is enough for a still picture.
    await ffmpeg([
      "-y", "-loop", "1", "-framerate", "1", "-i", c, "-i", a,
      "-vf", "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x172a54,format=yuv420p",
      "-c:v", "libx264", "-preset", "veryfast", "-tune", "stillimage", "-r", "1",
      "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out,
    ]);
    if (!(await stat(out)).size) throw new Error("The merged video is empty");
    const videoPath = await storage.saveObjectEntityFromFile(out, "video/mp4");
    // The admin may have changed the audio or cover meanwhile: then this video is stale.
    const [now] = await db.select().from(podcastEpisodesTable).where(eq(podcastEpisodesTable.id, e.id));
    const nowAudio = now ? (now.mediaType === "audio" ? now.mediaPath : now.audioPath) : null;
    if (!now || nowAudio !== startedWith.audio || now.coverPath !== startedWith.cover) {
      await storage.deleteObjectEntity(videoPath).catch(() => {});
      if (now) makePodcastVideo(now.id);
      return;
    }
    const oldVideo = now.mediaType === "video" && now.audioPath ? now.mediaPath : null;
    await db.update(podcastEpisodesTable).set({ mediaPath: videoPath, mediaType: "video", audioPath: startedWith.audio, videoStatus: "ready", videoError: null, updatedAt: new Date() }).where(eq(podcastEpisodesTable.id, e.id));
    if (oldVideo && oldVideo !== videoPath) storage.deleteObjectEntity(oldVideo).catch(() => {});
    logger.info({ episodeId: e.id }, "Podcast video made from cover + audio");
  } catch (err) {
    logger.error({ err, episodeId: e.id }, "Podcast video merge failed");
    await db.update(podcastEpisodesTable).set({ videoStatus: "failed", videoError: "The video could not be made from this audio and picture. The audio still plays on the site." }).where(eq(podcastEpisodesTable.id, e.id));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Videos cut off by a restart are made again. */
export async function resumePodcastVideos(): Promise<void> {
  const rows = await db.select({ id: podcastEpisodesTable.id }).from(podcastEpisodesTable).where(inArray(podcastEpisodesTable.videoStatus, ["making"]));
  for (const r of rows) makePodcastVideo(r.id);
}

import { eq, isNull, desc } from "drizzle-orm";
import { db, newsAudioTable, newsStoriesTable, type NewsStoryRow } from "@workspace/db";
import { aiConfigured, completeJson, INDIAN_ENGLISH } from "./ai";
import { logger } from "./logger";

/**
 * "Listen" for each news story: the AI writes a short two-host conversation about the judgment
 * (Priya and Arjun), and each turn is spoken in an Indian English voice — a woman's and a man's.
 * The turns are joined into one MP3 and stored with the story. Only the stored report is used,
 * so no judgment is fetched again.
 */

type Turn = { speaker: "female" | "male"; text: string };

const VOICES = { female: "coral", male: "ash" } as const;
const TTS_MODEL = "gpt-4o-mini-tts";
const VOICE_STYLE =
  "Speak with a natural, educated Indian English accent, as a host on an Indian legal news podcast. Warm, clear and conversational, at a relaxed pace. " +
  "Pronounce Indian names, places and legal terms (lakh, crore, Hon'ble, FIR, Section) the way they are said in India.";

const SCRIPT_SYSTEM = `You write the script for a short Indian legal news podcast episode about ONE court judgment, spoken by two hosts:
- Priya (woman) opens, guides the conversation and asks what listeners would ask.
- Arjun (man) explains the case and the law in plain words.

Use ONLY the facts in the report given. 10 to 14 turns, alternating, 380 to 480 words in total (about three minutes). Natural, friendly spoken English — short sentences, no lists, no headings, no stage directions, no sound effects.
Cover: what the case was about, what the court decided and why, the section or law involved, and what it means for people in a similar situation (cautiously, no legal advice). Say "the court" or "the Bench" respectfully. Priya closes by inviting listeners to read the full report on vakilgenius News.
Write numbers the way they are spoken (e.g. "one lakh thirty-nine thousand rupees", "Section four eighty-two").

Return ONLY JSON: {"turns":[{"speaker":"Priya"|"Arjun","text":string}]}${INDIAN_ENGLISH}`;

async function writeScript(s: NewsStoryRow): Promise<Turn[]> {
  const points = s.brief ? [...s.brief.keyPoints, ...s.brief.plain.whatItMeans, ...s.brief.finalOrder].join("\n") : "";
  const out = await completeJson<{ turns?: { speaker?: string; text?: string }[] }>(SCRIPT_SYSTEM,
    `Court: ${s.court}\nDecided: ${s.judgmentDate ?? "not stated"}\nHeadline: ${s.headline}\nSummary: ${s.standfirst}\nOutcome: ${s.outcome ?? ""}\nLaw: ${s.law ?? ""}\n\nReport:\n${s.body}\n\nKey points:\n${points}`);
  return (out.turns ?? [])
    .filter((t) => typeof t.text === "string" && t.text.trim())
    .map((t): Turn => ({ speaker: /arjun/i.test(String(t.speaker)) ? "male" : "female", text: String(t.text).trim().slice(0, 1200) }))
    .slice(0, 16);
}

/** MP3 pieces join cleanly once any ID3 tag at the start of a piece is dropped. */
function stripId3(b: Buffer): Buffer {
  if (b.length > 10 && b.toString("latin1", 0, 3) === "ID3") {
    const size = ((b[6]! & 0x7f) << 21) | ((b[7]! & 0x7f) << 14) | ((b[8]! & 0x7f) << 7) | (b[9]! & 0x7f);
    return b.subarray(10 + size);
  }
  return b;
}

async function speak(turn: Turn): Promise<Buffer> {
  const { openai } = await import("@workspace/integrations-openai-ai-server");
  const r = await openai.audio.speech.create({ model: TTS_MODEL, voice: VOICES[turn.speaker], input: turn.text, instructions: VOICE_STYLE, response_format: "mp3" });
  return stripId3(Buffer.from(await r.arrayBuffer()));
}

/** Writes and records the conversation for one story. */
export async function makeStoryAudio(storyId: number): Promise<boolean> {
  const [s] = await db.select().from(newsStoriesTable).where(eq(newsStoriesTable.id, storyId));
  if (!s) return false;
  const script = await writeScript(s);
  if (script.length < 4) return false;
  const parts: Buffer[] = [];
  for (let i = 0; i < script.length; i += 4) parts.push(...(await Promise.all(script.slice(i, i + 4).map(speak))));
  const audio = Buffer.concat(parts);
  await db.insert(newsAudioTable).values({ storyId, audio, script })
    .onConflictDoUpdate({ target: newsAudioTable.storyId, set: { audio, script, createdAt: new Date() } });
  return true;
}

/** Newest stories without audio get it (a few per run, so one run stays short). */
export async function backfillAudio(limit = 12): Promise<number> {
  if (!aiConfigured()) return 0;
  const rows = await db.select({ id: newsStoriesTable.id }).from(newsStoriesTable)
    .leftJoin(newsAudioTable, eq(newsAudioTable.storyId, newsStoriesTable.id))
    .where(isNull(newsAudioTable.storyId)).orderBy(desc(newsStoriesTable.judgmentDate)).limit(limit);
  let n = 0;
  for (let i = 0; i < rows.length; i += 3) {
    const done = await Promise.allSettled(rows.slice(i, i + 3).map((r) => makeStoryAudio(r.id)));
    for (const d of done) {
      if (d.status === "fulfilled" && d.value) n++;
      else if (d.status === "rejected") logger.warn({ err: d.reason }, "News desk could not make a story's audio");
    }
  }
  return n;
}

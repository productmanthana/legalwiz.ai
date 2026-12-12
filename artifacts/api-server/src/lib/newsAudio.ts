import { eq, isNull, desc } from "drizzle-orm";
import { db, newsAudioTable, newsStoriesTable, type NewsStoryRow } from "@workspace/db";
import { aiConfigured, completeJson, INDIAN_ENGLISH } from "./ai";
import { logger } from "./logger";

/**
 * "Listen" for each news story: the AI writes a NotebookLM-style, unscripted-sounding chat between two
 * co-hosts (no names, no brand) in very simple Indian English, and each turn is spoken by a native Indian voice
 * (Sarvam AI Bulbul, a woman's and a man's) — or, without SARVAM_API_KEY, an OpenAI voice told to use an Indian accent.
 * The turns are joined into one MP3 and stored with the story. Only the stored report is used,
 * so no judgment is fetched again.
 */

type Turn = { speaker: "female" | "male"; text: string };
type ScriptTurn = Turn & { tone: string };

/** Native Indian voices (Sarvam AI Bulbul) when SARVAM_API_KEY is set; otherwise OpenAI voices told to use an Indian accent. */
const SARVAM_VOICES = { female: "priya", male: "rahul" } as const;
const VOICES = { female: "coral", male: "ash" } as const;
const TTS_MODEL = "gpt-4o-mini-tts";
/** Direction for the voice: two friends chatting, not a newsreader. The turn's own tone is added per line. */
const voiceStyle = (tone: string) =>
  "Accent: you are an Indian person born and raised in India — speak with a clear, natural INDIAN English accent, like an educated professional from Delhi, Mumbai or Bengaluru chatting with a friend. " +
  "Indian intonation and rhythm, Indian pronunciation of vowels and consonants (soft 't' and 'd', syllable-timed rhythm). Absolutely NOT an American, British or other foreign accent. " +
  "You are one of two Indian friends having a relaxed, unscripted chat about a court case — NOT reading news or a script. " +
  "Sound spontaneous and human: natural pauses, light emphasis, a little laughter or surprise where it fits. Never sound like an announcer, presenter or audiobook narrator. " +
  "Say Indian names, places and legal terms (lakh, crore, FIR, Section, Hon'ble) the way people in India say them." +
  (tone ? ` Tone for this line: ${tone}.` : "");

const SCRIPT_SYSTEM = `You write a natural, unscripted-sounding two-person "deep dive" conversation about ONE Indian court judgment, in the style of Google NotebookLM's audio overviews.
Two Indian co-hosts (a woman, "A", and a man, "B") who are curious, sharp friends talking it through together — not newsreaders, not an interview. Both explain, both react, both ask.
They talk the way educated Indians actually speak English in conversation — Indian English phrasing and rhythm, with natural Indian touches used lightly ("na?", "no?", "actually", "see,", "basically", "arre", "achha", "correct", "that's the thing only"), and Indian everyday analogies. Never American or British slang or idioms ("gonna", "y'all", "folks", "mate", "brilliant").

How it must sound:
- Jump straight in with a hook ("Okay, so this one is actually really interesting…"). NO welcome, NO show name, NO app or website name, NO host names, NO "listeners", NO sign-off promo. End with a natural closing thought, not an announcement.
- Real conversation: short back-and-forth turns, reactions ("Right.", "Wait, really?", "Exactly — and that's the key bit."), finishing each other's points, rephrasing ("So basically…"), the odd "you know", "I mean", "hmm", a light moment of humour or surprise. Vary turn length — some just a few words, some a few sentences.
- VERY SIMPLE English that an ordinary Indian with school-level English easily follows: short sentences (mostly under 15 words), common everyday words only, no fancy vocabulary, no long legal phrases. If a legal word must be used, say what it means right away in simple words, with an everyday Indian example.
- Keep it tight and to the point — only the most important points: in one or two lines the story behind the case, then clearly what the court decided (the final order) and why, the law or section involved, and why it matters to ordinary people in a similar spot (cautiously, no legal advice). Speak about the court respectfully.
- Use ONLY the facts in the report. No lists, headings, stage directions or sound effects in the text.
- 8 to 12 turns, alternating, 220 to 250 words total — the whole chat MUST stay under two minutes. Skip side details and repetition.
- Write numbers as spoken ("one lakh thirty-nine thousand rupees", "Section four eighty-two").
- For each turn give a short "tone" (e.g. "curious, leaning in", "amused", "surprised", "thoughtful, slower").

Return ONLY JSON: {"turns":[{"speaker":"A"|"B","text":string,"tone":string}]}${INDIAN_ENGLISH}`;

async function writeScript(s: NewsStoryRow): Promise<ScriptTurn[]> {
  const points = s.brief ? [...s.brief.keyPoints, ...s.brief.plain.whatItMeans, ...s.brief.finalOrder].join("\n") : "";
  const out = await completeJson<{ turns?: { speaker?: string; text?: string; tone?: string }[] }>(SCRIPT_SYSTEM,
    `Court: ${s.court}\nDecided: ${s.judgmentDate ?? "not stated"}\nHeadline: ${s.headline}\nSummary: ${s.standfirst}\nOutcome: ${s.outcome ?? ""}\nLaw: ${s.law ?? ""}\n\nReport:\n${s.body}\n\nKey points:\n${points}`);
  return (out.turns ?? [])
    .filter((t) => typeof t.text === "string" && t.text.trim())
    .map((t): ScriptTurn => ({
      speaker: /^\s*b\b/i.test(String(t.speaker)) ? "male" : "female",
      text: String(t.text).trim().slice(0, 1200),
      tone: String(t.tone ?? "").slice(0, 80),
    }))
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

async function speakSarvam(turn: ScriptTurn, key: string): Promise<Buffer> {
  const r = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: turn.text.slice(0, 2500), language_code: "en-IN", model: "bulbul:v3", speaker: SARVAM_VOICES[turn.speaker],
      pace: 1.0, speech_sample_rate: 24000, output_audio_codec: "mp3", enable_preprocessing: true,
    }),
  });
  if (!r.ok) throw new Error(`Indian voice service returned ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const out = (await r.json()) as { audios?: string[] };
  return Buffer.concat((out.audios ?? []).map((a) => stripId3(Buffer.from(a, "base64"))));
}

async function speak(turn: ScriptTurn): Promise<Buffer> {
  const sarvamKey = process.env.SARVAM_API_KEY;
  if (sarvamKey) return speakSarvam(turn, sarvamKey);
  const { openai } = await import("@workspace/integrations-openai-ai-server");
  const r = await openai.audio.speech.create({ model: TTS_MODEL, voice: VOICES[turn.speaker], input: turn.text, instructions: voiceStyle(turn.tone), response_format: "mp3" });
  return stripId3(Buffer.from(await r.arrayBuffer()));
}

/** Writes and records the conversation for one story. */
export async function makeStoryAudio(storyId: number): Promise<boolean> {
  const [s] = await db.select().from(newsStoriesTable).where(eq(newsStoriesTable.id, storyId));
  if (!s) return false;
  const turns = await writeScript(s);
  if (turns.length < 4) return false;
  const parts: Buffer[] = [];
  for (let i = 0; i < turns.length; i += 4) parts.push(...(await Promise.all(turns.slice(i, i + 4).map(speak))));
  const audio = Buffer.concat(parts);
  const script: Turn[] = turns.map(({ speaker, text }) => ({ speaker, text }));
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

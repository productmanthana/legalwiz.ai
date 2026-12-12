import { count, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db, newsSkippedTable, newsStoriesTable, type NewsBrief } from "@workspace/db";
import { aiConfigured, completeJson } from "./ai";
import { getKanoonDocument, kanoonConfigured, searchKanoon } from "./indianKanoon";
import { logger } from "./logger";
import { backfillCounsel, extractCounsel } from "./newsCounsel";
import { backfillAudio } from "./newsAudio";

/**
 * The news desk: picks the latest Supreme Court and High Court judgments from Indian Kanoon and has
 * the AI write a short factual report on each. Only facts in the judgment text are used; the story
 * always links to the judgment copy. A daily cap keeps the Indian Kanoon bill small (searches are
 * cached for a day, so repeated runs on the same day cost nothing for searching).
 */

export type NewsCourt = { key: string; name: string; short: string; doctypes: string; perRun: number };

export const SUPREME_COURT: NewsCourt = { key: "supreme-court", name: "Supreme Court of India", short: "Supreme Court", doctypes: "supremecourt", perRun: 8 };

/** The High Courts covered, in the order shown in the "Your High Court" list. */
export const NEWS_HIGH_COURTS: NewsCourt[] = [
  { key: "karnataka", name: "Karnataka High Court", short: "Karnataka", doctypes: "karnataka", perRun: 5 },
  { key: "delhi", name: "Delhi High Court", short: "Delhi", doctypes: "delhi", perRun: 5 },
  { key: "bombay", name: "Bombay High Court", short: "Bombay", doctypes: "bombay", perRun: 5 },
  { key: "madras", name: "Madras High Court", short: "Madras", doctypes: "chennai", perRun: 5 },
  { key: "allahabad", name: "Allahabad High Court", short: "Allahabad", doctypes: "allahabad", perRun: 5 },
  { key: "kerala", name: "Kerala High Court", short: "Kerala", doctypes: "kerala", perRun: 5 },
  { key: "calcutta", name: "Calcutta High Court", short: "Calcutta", doctypes: "kolkata", perRun: 4 },
  { key: "gujarat", name: "Gujarat High Court", short: "Gujarat", doctypes: "gujarat", perRun: 4 },
  { key: "punjab-haryana", name: "Punjab & Haryana High Court", short: "Punjab & Haryana", doctypes: "punjab", perRun: 4 },
  { key: "telangana", name: "Telangana High Court", short: "Telangana", doctypes: "telangana", perRun: 4 },
  { key: "rajasthan", name: "Rajasthan High Court", short: "Rajasthan", doctypes: "rajasthan", perRun: 4 },
  { key: "madhya-pradesh", name: "Madhya Pradesh High Court", short: "Madhya Pradesh", doctypes: "madhyapradesh", perRun: 4 },
  { key: "andhra-pradesh", name: "Andhra Pradesh High Court", short: "Andhra Pradesh", doctypes: "andhra", perRun: 3 },
  { key: "patna", name: "Patna High Court", short: "Patna", doctypes: "patna", perRun: 3 },
  { key: "orissa", name: "Orissa High Court", short: "Orissa", doctypes: "orissa", perRun: 3 },
  { key: "gauhati", name: "Gauhati High Court", short: "Gauhati", doctypes: "gauhati", perRun: 3 },
  { key: "jharkhand", name: "Jharkhand High Court", short: "Jharkhand", doctypes: "jharkhand", perRun: 3 },
  { key: "chhattisgarh", name: "Chhattisgarh High Court", short: "Chhattisgarh", doctypes: "chattisgarh", perRun: 3 },
  { key: "jammu-kashmir", name: "Jammu & Kashmir and Ladakh High Court", short: "Jammu & Kashmir", doctypes: "jammu,srinagar", perRun: 3 },
  { key: "himachal-pradesh", name: "Himachal Pradesh High Court", short: "Himachal Pradesh", doctypes: "himachal_pradesh", perRun: 3 },
  { key: "uttarakhand", name: "Uttarakhand High Court", short: "Uttarakhand", doctypes: "uttaranchal", perRun: 3 },
  { key: "tripura", name: "Tripura High Court", short: "Tripura", doctypes: "tripura", perRun: 2 },
  { key: "meghalaya", name: "Meghalaya High Court", short: "Meghalaya", doctypes: "meghalaya", perRun: 2 },
  { key: "manipur", name: "Manipur High Court", short: "Manipur", doctypes: "manipur", perRun: 2 },
  { key: "sikkim", name: "Sikkim High Court", short: "Sikkim", doctypes: "sikkim", perRun: 2 },
];

export const NEWS_TOPICS = ["Criminal", "Tax", "Property", "Family", "Service", "Consumer", "Constitutional", "Civil", "Commercial", "Other"] as const;
type Topic = (typeof NEWS_TOPICS)[number];

const TOPIC_IMAGE: Record<Topic, string> = {
  Criminal: "criminal", Tax: "tax", Property: "property", Family: "family", Service: "advocates",
  Consumer: "consumer", Constitutional: "constitution", Civil: "gavel-files", Commercial: "gavel-files", Other: "courtroom",
};

/** Photos the AI may pick from (files in fintrace/public/images/news). Representative only, never of the real case. */
export const PHOTO_SCENES: Record<string, string> = {
  "road-accident": "road or motor accident, motor accident claims",
  railway: "railways, train passengers, railway claims",
  "prison-bail": "bail, jail, custody, prisoners, sentence",
  police: "police investigation, FIR, arrest",
  criminal: "other criminal trials and convictions",
  narcotics: "NDPS, drugs, seized contraband",
  cyber: "cyber crime, IT Act, online fraud, data, technology",
  "land-acquisition": "land acquisition, compensation for land, highways, agricultural land",
  property: "property disputes, title, sale deeds, tenancy, partition",
  housing: "real estate, builders, flats, RERA, municipal building",
  election: "elections, voters, nomination, election petitions",
  labour: "workmen, daily-wage workers, industrial disputes, regularisation of workers",
  "government-office": "government service, transfers, promotions, departmental files",
  pension: "pension, retirement benefits, gratuity, senior citizens",
  "bank-cheque": "banks, loans, cheque bounce, SARFAESI, recovery",
  insurance: "insurance claims and policies",
  tax: "income tax, GST, customs, excise",
  business: "companies, contracts, arbitration, insolvency, commercial disputes",
  consumer: "consumer complaints, deficiency in service",
  marriage: "marriage, divorce, maintenance, dowry",
  children: "child custody, children, juveniles, POCSO",
  family: "other family matters, succession, wills",
  environment: "environment, forests, pollution, wildlife, rivers",
  "power-water": "electricity, water supply, utilities",
  mining: "mining, minerals, quarrying",
  education: "schools, colleges, admissions, exams, teachers",
  medical: "hospitals, doctors, medical negligence, health",
  constitution: "fundamental rights, constitutional validity, writs",
  courtroom: "court procedure, contempt, advocates' conduct",
  "gavel-files": "civil suits and other matters",
};
const SCENE_KEYS = Object.keys(PHOTO_SCENES);
const SCENE_LIST = Object.entries(PHOTO_SCENES).map(([k, v]) => `${k} (${v})`).join("; ");
/** Common subjects have more than one photo (files "<key>-2.jpg", "<key>-3.jpg") so neighbouring stories differ. */
const SCENE_VARIANTS: Record<string, number> = { criminal: 3, "land-acquisition": 3, "prison-bail": 3, business: 2, police: 2, "government-office": 2, "road-accident": 2, property: 2 };
const pickScene = (v: unknown, seed: string | number = 0): string | null => {
  if (typeof v !== "string" || !SCENE_KEYS.includes(v.trim())) return null;
  const key = v.trim();
  const n = SCENE_VARIANTS[key] ?? 1;
  const h = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % n;
  return h === 0 ? key : `${key}-${h + 1}`;
};

/** Stories written per day across all courts. */
const DAILY_CAP = Number(process.env.NEWS_DAILY_CAP ?? 60);
/** Judgments shorter than this are usually one-line orders with nothing to report. */
const MIN_TEXT = 2500;

export function courtByKey(key: string): NewsCourt | null {
  return key === SUPREME_COURT.key ? SUPREME_COURT : NEWS_HIGH_COURTS.find((c) => c.key === key) ?? null;
}

function slugify(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/g, "");
}

function excerpt(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 16000) return clean;
  return `${clean.slice(0, 9000)}\n...\n${clean.slice(-7000)}`;
}

type Written = {
  skip?: boolean;
  skipReason?: string;
  headline?: string;
  standfirst?: string;
  paragraphs?: string[];
  outcome?: string | null;
  law?: string | null;
  topic?: string;
  bench?: string | null;
  photo?: string;
};

const SYSTEM = `You are a legal reporter for Janata Kanoon News, a public Indian legal news site. You write a short, accurate news report about ONE court judgment, using ONLY facts stated in the judgment text you are given.

Return ONLY valid JSON with these keys:
- "skip": true if the text is a bare procedural order (adjournment, listing, notice issued, tagged with another matter, withdrawn without reasons) or too thin to report; otherwise false.
- "skipReason": short reason when skip is true, else null.
- "headline": a clear news headline, max 110 characters, stating what the court held. Sentence case. No party names of private individuals; State, Union of India, companies and public bodies may be named.
- "standfirst": one or two sentences, max 220 characters, summarising the ruling and why it matters.
- "paragraphs": 4 to 6 paragraphs of plain news prose (each 40 to 110 words): what the case was about, the arguments, what the court decided and its main reasons, and the final order. Quote the judgment only with short exact phrases in double quotes, never invented quotes.
- "outcome": 2 to 4 words for the final order (e.g. "Bail Granted", "Appeal Dismissed", "Petition Allowed", "FIR Quashed", "Matter Remanded", "Conviction Upheld"), or null if unclear.
- "law": the central provision, max 28 characters (e.g. "S. 482 CrPC", "S. 138 NI Act", "Art. 226"), or null.
- "topic": exactly one of ${NEWS_TOPICS.join(", ")}.
- "bench": the judge or judges' names as written in the judgment (e.g. "Justice A and Justice B"), or null if not stated.
- "photo": the ONE photo key that best matches the subject of the case, from: ${SCENE_LIST}.

Rules:
- Never invent facts, dates, names, sections, quotes or outcomes. If something is not in the text, leave it out.
- Refer to private individuals by role (the petitioner, the accused, the wife, the employee), not by name.
- Neutral, respectful tone towards courts and parties. No opinions, no predictions, no advice.
- No markdown, no headings, no bullet points inside paragraphs.`;

const BRIEF_SYSTEM = `You prepare point-wise reading views of ONE Indian court judgment for a legal news site. Busy readers scan, so every point is one short sentence (max 30 words), plain and specific. Use ONLY facts stated in the judgment text. If something is not in the text, return an empty list or null — never guess.

Return ONLY valid JSON:
{
 "keyPoints": 3 or 4 one-line takeaways a reader needs first (who, what the court decided, why, effect),
 "catchwords": 3 to 6 short subject words in headnote style, broad to narrow (e.g. "Service law", "Regularisation", "Daily-wage employees"),
 "caseNumber": the case number(s) as printed (e.g. "Civil Appeal No. 1234 of 2024"), or null,
 "plain": {
   "whatHappened": 2 to 4 points on the background, in everyday words with no Latin or jargon,
   "whatCourtSaid": 2 to 4 points on the decision in everyday words,
   "whatItMeans": 1 to 3 points on what this means for ordinary people in a similar situation, stated cautiously ("people in a similar position may..."), no advice
 },
 "lawyer": {
   "issues": the questions of law framed by or decided by the court, each as a question,
   "held": the holdings, each a crisp proposition,
   "reasoning": 2 to 5 key steps of the court's reasoning, with paragraph numbers if printed (e.g. "(para 14)"),
   "argumentsFor": main submissions of the appellant/petitioner,
   "argumentsAgainst": main submissions of the respondent/State,
   "precedents": judgments the court relied on or distinguished, ONLY if named in the text, as {"name": exact case name as written, "point": what it was used for in one line}
 },
 "provisions": statutes, sections, articles, rules or government orders the court applied or interpreted, as {"provision": e.g. "Section 482", "act": e.g. "Code of Criminal Procedure, 1973", "how": one line on how it applied},
 "finalOrder": 1 to 3 points stating exactly what was ordered (allowed/dismissed, directions, time limits, costs)
}

Rules: refer to private individuals by role, never by name. Respectful, neutral tone. No markdown.`;

const list = (v: unknown, max = 8): string[] =>
  (Array.isArray(v) ? v : []).map((x) => (typeof x === "string" ? x.trim() : "")).filter((x) => x && x.toLowerCase() !== "null").slice(0, max).map((x) => x.slice(0, 400));
const normText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Writes the point-wise views for one stored story from its (already stored, free) judgment text. */
export async function writeBrief(storyId: number): Promise<boolean> {
  const [s] = await db.select().from(newsStoriesTable).where(eq(newsStoriesTable.id, storyId));
  if (!s) return false;
  const { doc } = await getKanoonDocument(s.tid);
  type Raw = Record<string, unknown> & { plain?: Record<string, unknown>; lawyer?: Record<string, unknown> };
  const [out, counsel] = await Promise.all([
    completeJson<Raw>(BRIEF_SYSTEM, `Court: ${s.court}\nCase title: ${s.judgmentTitle}\nDate: ${s.judgmentDate ?? "not stated"}\n\nJudgment text:\n${excerpt(doc.text)}`),
    extractCounsel(doc.text).catch((e) => { logger.warn({ err: e, id: s.id }, "News desk could not read a story's counsel"); return undefined; }),
  ]);
  const plain = out.plain ?? {};
  const lawyer = out.lawyer ?? {};
  const text = normText(doc.text);
  // A precedent is kept only if its name really appears in the judgment (first words of each side).
  const precedents = (Array.isArray(lawyer.precedents) ? lawyer.precedents : [])
    .map((p) => p as { name?: unknown; point?: unknown })
    .filter((p) => typeof p.name === "string" && typeof p.point === "string")
    .map((p) => ({ name: String(p.name).trim().slice(0, 200), point: String(p.point).trim().slice(0, 300) }))
    .filter((p) => {
      const sides = p.name.split(/\s+v(?:s)?\.?\s+|\s+versus\s+/i).map((x) => normText(x).split(" ").slice(0, 3).join(" ")).filter((x) => x.length >= 3);
      return sides.length > 0 && sides.every((x) => text.includes(x));
    })
    .slice(0, 8);
  const provisions = (Array.isArray(out.provisions) ? out.provisions : [])
    .map((p) => p as { provision?: unknown; act?: unknown; how?: unknown })
    .filter((p) => typeof p.provision === "string" && String(p.provision).trim())
    .map((p) => ({ provision: String(p.provision).trim().slice(0, 80), act: typeof p.act === "string" ? p.act.trim().slice(0, 120) : "", how: typeof p.how === "string" ? p.how.trim().slice(0, 300) : "" }))
    .slice(0, 10);
  const brief: NewsBrief = {
    keyPoints: list(out.keyPoints, 4),
    catchwords: list(out.catchwords, 6).map((x) => x.slice(0, 40)),
    caseNumber: typeof out.caseNumber === "string" && out.caseNumber.trim() && out.caseNumber.trim().toLowerCase() !== "null" ? out.caseNumber.trim().slice(0, 200) : null,
    plain: { whatHappened: list(plain.whatHappened, 4), whatCourtSaid: list(plain.whatCourtSaid, 4), whatItMeans: list(plain.whatItMeans, 3) },
    lawyer: {
      issues: list(lawyer.issues, 6), held: list(lawyer.held, 6), reasoning: list(lawyer.reasoning, 6),
      argumentsFor: list(lawyer.argumentsFor, 5), argumentsAgainst: list(lawyer.argumentsAgainst, 5), precedents,
    },
    provisions,
    finalOrder: list(out.finalOrder, 3),
    ...(counsel ? { counsel } : {}),
  };
  if (!brief.keyPoints.length) return false;
  await db.update(newsStoriesTable).set({ brief }).where(eq(newsStoriesTable.id, s.id));
  return true;
}

/** Re-picks the photo for stories from their headline and summary (no judgment fetch, so no Indian Kanoon cost). */
export async function repickPhotos(ids?: number[]): Promise<number> {
  const rows = (await db.select({ id: newsStoriesTable.id, headline: newsStoriesTable.headline, standfirst: newsStoriesTable.standfirst }).from(newsStoriesTable))
    .filter((r) => !ids || ids.includes(r.id));
  let n = 0;
  for (let i = 0; i < rows.length; i += 20) {
    const batch = rows.slice(i, i + 20);
    const out = await completeJson<{ photos?: { id?: number; photo?: string }[] }>(
      `For each Indian legal news story, choose the ONE photo key that best matches its subject, from: ${SCENE_LIST}. Return ONLY JSON: {"photos":[{"id":number,"photo":key}]}.`,
      batch.map((r) => `${r.id}: ${r.headline} — ${r.standfirst}`).join("\n"),
    );
    for (const p of out.photos ?? []) {
      const key = pickScene(p.photo, Number(p.id));
      if (key && batch.some((b) => b.id === p.id)) {
        await db.update(newsStoriesTable).set({ imageKey: key }).where(eq(newsStoriesTable.id, Number(p.id)));
        n++;
      }
    }
  }
  return n;
}

/** Stories written before the point-wise views existed (or whose views failed) get them now. */
export async function backfillBriefs(limit = 40): Promise<number> {
  const rows = await db.select({ id: newsStoriesTable.id }).from(newsStoriesTable).where(isNull(newsStoriesTable.brief)).limit(limit);
  let n = 0;
  for (let i = 0; i < rows.length; i += 4) {
    const done = await Promise.allSettled(rows.slice(i, i + 4).map((r) => writeBrief(r.id)));
    for (const d of done) {
      if (d.status === "fulfilled" && d.value) n++;
      else if (d.status === "rejected") logger.warn({ err: d.reason }, "News desk could not write a story's point-wise views");
    }
  }
  return n;
}

const STOP = new Set(["the", "a", "an", "of", "in", "on", "for", "to", "and", "over", "under", "by", "with", "as", "high", "court", "supreme", "s", "section"]);
const words = (h: string) => new Set(h.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w)));
/** Two headlines from the same court that share most of their words describe the same ruling. */
export function sameStory(a: string, b: string): boolean {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both) >= 0.5;
}

/** Writes one story; returns "written", "skipped" or "exists". */
async function writeStory(court: NewsCourt, r: { tid: string; title: string; date: string | null; url: string; court: string | null }): Promise<"written" | "skipped" | "exists"> {
  const [existing] = await db.select({ id: newsStoriesTable.id }).from(newsStoriesTable).where(eq(newsStoriesTable.tid, r.tid));
  if (existing) return "exists";
  const { doc } = await getKanoonDocument(r.tid);
  if (doc.text.replace(/\s+/g, " ").length < MIN_TEXT) {
    await db.insert(newsSkippedTable).values({ tid: r.tid, reason: "too short" }).onConflictDoNothing();
    return "skipped";
  }
  const out = await completeJson<Written>(SYSTEM, `Court: ${court.name}\nCase title: ${r.title}\nDate of judgment: ${r.date ?? doc.date ?? "not stated"}\n\nJudgment text:\n${excerpt(doc.text)}`);
  const paragraphs = (Array.isArray(out.paragraphs) ? out.paragraphs : []).map((p) => String(p ?? "").trim()).filter(Boolean);
  if (out.skip || !out.headline?.trim() || !out.standfirst?.trim() || paragraphs.length < 2) {
    await db.insert(newsSkippedTable).values({ tid: r.tid, reason: (out.skipReason ?? "not reportable").slice(0, 200) }).onConflictDoNothing();
    return "skipped";
  }
  // Companion matters (several petitions decided the same way) read as the same story twice: keep only the first.
  const recent = await db.select({ id: newsStoriesTable.id, headline: newsStoriesTable.headline }).from(newsStoriesTable)
    .where(eq(newsStoriesTable.courtKey, court.key)).orderBy(desc(newsStoriesTable.id)).limit(60);
  const twin = recent.find((x) => sameStory(x.headline, out.headline!));
  if (twin) {
    await db.insert(newsSkippedTable).values({ tid: r.tid, reason: `same ruling as story ${twin.id}` }).onConflictDoNothing();
    return "skipped";
  }
  const topic: Topic = (NEWS_TOPICS as readonly string[]).includes(String(out.topic)) ? (out.topic as Topic) : "Other";
  const headline = out.headline.trim().slice(0, 140);
  const trim = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim().slice(0, max) : null);
  await db.insert(newsStoriesTable).values({
    slug: `${slugify(headline) || "judgment"}-${r.tid}`,
    tid: r.tid,
    courtType: court.key === SUPREME_COURT.key ? "sc" : "hc",
    courtKey: court.key,
    court: court.name,
    headline,
    standfirst: out.standfirst.trim().slice(0, 300),
    body: paragraphs.join("\n\n"),
    outcome: trim(out.outcome, 40),
    law: trim(out.law, 40),
    topic,
    bench: trim(out.bench, 200),
    judgmentTitle: r.title,
    judgmentDate: r.date ?? doc.date ?? null,
    judgmentUrl: r.url,
    imageKey: pickScene(out.photo, r.tid) ?? TOPIC_IMAGE[topic] ?? (court.key === SUPREME_COURT.key ? "supreme-court" : "high-court"),
  }).onConflictDoNothing();
  return "written";
}

async function writtenToday(): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ n: count() }).from(newsStoriesTable).where(gte(newsStoriesTable.createdAt, start));
  return Number(r?.n ?? 0);
}

let running: Promise<NewsDeskResult> | null = null;
export type NewsDeskResult = { written: number; skipped: number; failed: number; capReached: boolean; message: string };

/** One run of the desk. Concurrent calls share the same run. */
export function runNewsDesk(): Promise<NewsDeskResult> {
  if (!running) running = doRun().finally(() => { running = null; });
  return running;
}

async function doRun(): Promise<NewsDeskResult> {
  const result: NewsDeskResult = { written: 0, skipped: 0, failed: 0, capReached: false, message: "" };
  if (!kanoonConfigured() || !aiConfigured()) {
    result.message = "Indian Kanoon or the AI service is not configured, so no stories were written.";
    return result;
  }
  let budget = DAILY_CAP - (await writtenToday());
  if (budget <= 0) {
    result.capReached = true;
    await backfillBriefs().catch((e) => logger.warn({ err: e }, "Point-wise views backfill failed"));
    await backfillCounsel().catch((e) => logger.warn({ err: e }, "Counsel backfill failed"));
    await backfillAudio().catch((e) => logger.warn({ err: e }, "Story audio backfill failed"));
    result.message = "Today's limit of new stories is already reached.";
    return result;
  }
  // Two passes so every court gets its first stories before the daily limit runs out
  // (the second search of a court is served from the 24-hour cache, so it costs nothing).
  const perCourt = new Map<string, number>();
  for (const pass of [2, Infinity]) for (const court of [SUPREME_COURT, ...NEWS_HIGH_COURTS]) {
    if (budget <= 0) { result.capReached = true; break; }
    const limit = Math.min(pass, court.perRun);
    if ((perCourt.get(court.key) ?? 0) >= limit) continue;
    try {
      const r = await searchKanoon("judgment", { filters: { doctypes: court.doctypes, sortBy: "mostrecent" } });
      // Supreme Court daily orders are procedural; leave them out.
      const candidates = r.results.filter((x) => !/daily orders/i.test(x.court ?? "")).slice(0, 10);
      const tids = candidates.map((c) => c.tid);
      const done = new Set<string>();
      if (tids.length) {
        for (const s of await db.select({ tid: newsStoriesTable.tid }).from(newsStoriesTable).where(inArray(newsStoriesTable.tid, tids))) done.add(s.tid);
        for (const s of await db.select({ tid: newsSkippedTable.tid }).from(newsSkippedTable).where(inArray(newsSkippedTable.tid, tids))) done.add(s.tid);
      }
      let forCourt = perCourt.get(court.key) ?? 0;
      for (const c of candidates) {
        if (forCourt >= limit || budget <= 0) break;
        if (done.has(c.tid)) continue;
        try {
          const s = await writeStory(court, c);
          if (s === "written") { result.written++; forCourt++; budget--; perCourt.set(court.key, forCourt); }
          else if (s === "skipped") result.skipped++;
        } catch (e) {
          result.failed++;
          logger.warn({ err: e, tid: c.tid, court: court.key }, "News desk could not write a story");
        }
      }
    } catch (e) {
      result.failed++;
      logger.warn({ err: e, court: court.key }, "News desk could not search a court");
    }
  }
  try {
    await backfillBriefs();
  } catch (e) {
    logger.warn({ err: e }, "Point-wise views backfill failed");
  }
  await backfillCounsel().catch((e) => logger.warn({ err: e }, "Counsel backfill failed"));
  await backfillAudio().catch((e) => logger.warn({ err: e }, "Story audio backfill failed"));
  result.message = `${result.written} new ${result.written === 1 ? "story" : "stories"} written${result.skipped ? `, ${result.skipped} judgments skipped as not reportable` : ""}${result.failed ? `, ${result.failed} could not be fetched` : ""}.`;
  logger.info(result, "News desk run finished");
  return result;
}

import { Router, type IRouter, type Request, type Response } from "express";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, caseHearingsTable, caseLimitationsTable, casePrepTable, type CasePrep } from "@workspace/db";
import { currentUser, intParam, loadCase } from "../lib/access";
import { audit } from "../lib/audit";
import { aiConfigured, completeJson } from "../lib/ai";
import { caseContext } from "../lib/caseBrief";
import { languageName, LANGUAGE_NAMES } from "../lib/languages";
import { kanoonConfigured, searchKanoon } from "../lib/indianKanoon";

/**
 * Practice tools for a matter: hearing & order diary, limitation dates, AI hearing brief with likely
 * questions from the bench, mock-court practice, plain-language client updates, and bench analytics.
 */
const router: IRouter = Router();

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max = 2000): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const isoOrNull = (v: unknown): string | null | "bad" => (v == null || v === "" ? null : typeof v === "string" && ISO.test(v) ? v : "bad");
const bad = (res: Response, msg: string) => { res.status(400).json({ error: msg }); };

// ── Hearings & orders diary ────────────────────────────────────

function hearingFields(b: Record<string, unknown>, res: Response) {
  const hearingDate = isoOrNull(b.hearingDate);
  const nextDate = isoOrNull(b.nextDate);
  if (!hearingDate || hearingDate === "bad") { bad(res, "Hearing date is required (YYYY-MM-DD)."); return null; }
  if (nextDate === "bad") { bad(res, "Next date must be a date."); return null; }
  if (nextDate && nextDate < hearingDate) { bad(res, "Next date cannot be before the hearing date."); return null; }
  return { hearingDate, nextDate, court: str(b.court, 200), bench: str(b.bench, 200), stage: str(b.stage, 300), outcome: str(b.outcome, 4000), nextPurpose: str(b.nextPurpose, 300) };
}

router.get("/cases/:caseId/hearings", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  res.json(await db.select().from(caseHearingsTable).where(eq(caseHearingsTable.caseId, ctx.c.id)).orderBy(desc(caseHearingsTable.hearingDate), desc(caseHearingsTable.id)));
});

router.post("/cases/:caseId/hearings", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx) return;
  const f = hearingFields(req.body ?? {}, res);
  if (!f) return;
  const [row] = await db.insert(caseHearingsTable).values({ ...f, caseId: ctx.c.id, createdBy: ctx.user.id }).returning();
  await audit(req, { action: "hearing.added", entityType: "hearing", entityId: row!.id, caseId: ctx.c.id, caseTitle: ctx.c.title, summary: `Added hearing of ${f.hearingDate}${f.nextDate ? `, next ${f.nextDate}` : ""}` });
  res.status(201).json(row);
});

async function loadOwned<T extends { caseId: number }>(req: Request, res: Response, rows: T[], need: "read" | "edit") {
  const row = rows[0];
  if (!row) { res.status(404).json({ error: "Not found" }); return null; }
  const ctx = await loadCase(req, res, row.caseId, need);
  return ctx ? { row, ctx } : null;
}

router.patch("/hearings/:id", async (req, res): Promise<void> => {
  const got = await loadOwned(req, res, await db.select().from(caseHearingsTable).where(eq(caseHearingsTable.id, intParam(req, "id"))), "edit");
  if (!got) return;
  const f = hearingFields({ ...got.row, ...(req.body ?? {}) }, res);
  if (!f) return;
  const [row] = await db.update(caseHearingsTable).set(f).where(eq(caseHearingsTable.id, got.row.id)).returning();
  await audit(req, { action: "hearing.updated", entityType: "hearing", entityId: got.row.id, caseId: got.ctx.c.id, caseTitle: got.ctx.c.title, summary: `Updated hearing of ${f.hearingDate}` });
  res.json(row);
});

router.delete("/hearings/:id", async (req, res): Promise<void> => {
  const got = await loadOwned(req, res, await db.select().from(caseHearingsTable).where(eq(caseHearingsTable.id, intParam(req, "id"))), "edit");
  if (!got) return;
  await db.delete(caseHearingsTable).where(eq(caseHearingsTable.id, got.row.id));
  await audit(req, { action: "hearing.deleted", entityType: "hearing", entityId: got.row.id, caseId: got.ctx.c.id, caseTitle: got.ctx.c.title, summary: `Deleted hearing of ${got.row.hearingDate}` });
  res.status(204).end();
});

// ── Limitation dates ───────────────────────────────────────────

router.get("/cases/:caseId/limitations", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  res.json(await db.select().from(caseLimitationsTable).where(eq(caseLimitationsTable.caseId, ctx.c.id)).orderBy(asc(caseLimitationsTable.deadline)));
});

router.post("/cases/:caseId/limitations", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const startDate = isoOrNull(b.startDate), deadline = isoOrNull(b.deadline);
  const label = str(b.label, 300), ruleKey = str(b.ruleKey, 80) ?? "custom";
  const excludedDays = Number.isInteger(b.excludedDays) && (b.excludedDays as number) >= 0 ? (b.excludedDays as number) : 0;
  if (!label) { bad(res, "Say what the deadline is for."); return; }
  if (!startDate || startDate === "bad" || !deadline || deadline === "bad") { bad(res, "Start date and last date are required."); return; }
  const [row] = await db.insert(caseLimitationsTable).values({ caseId: ctx.c.id, ruleKey, label, provision: str(b.provision, 300), startDate, excludedDays, deadline, note: str(b.note, 1000), createdBy: ctx.user.id }).returning();
  await audit(req, { action: "limitation.added", entityType: "limitation", entityId: row!.id, caseId: ctx.c.id, caseTitle: ctx.c.title, summary: `Limitation "${label}" — last date ${deadline}` });
  res.status(201).json(row);
});

router.patch("/limitations/:id", async (req, res): Promise<void> => {
  const got = await loadOwned(req, res, await db.select().from(caseLimitationsTable).where(eq(caseLimitationsTable.id, intParam(req, "id"))), "edit");
  if (!got) return;
  const status = str((req.body ?? {}).status, 20);
  if (!status || !["open", "filed", "dropped"].includes(status)) { bad(res, "Status must be open, filed or dropped."); return; }
  const [row] = await db.update(caseLimitationsTable).set({ status }).where(eq(caseLimitationsTable.id, got.row.id)).returning();
  await audit(req, { action: "limitation.updated", entityType: "limitation", entityId: got.row.id, caseId: got.ctx.c.id, caseTitle: got.ctx.c.title, summary: `Limitation "${got.row.label}" marked ${status}` });
  res.json(row);
});

router.delete("/limitations/:id", async (req, res): Promise<void> => {
  const got = await loadOwned(req, res, await db.select().from(caseLimitationsTable).where(eq(caseLimitationsTable.id, intParam(req, "id"))), "edit");
  if (!got) return;
  await db.delete(caseLimitationsTable).where(eq(caseLimitationsTable.id, got.row.id));
  await audit(req, { action: "limitation.deleted", entityType: "limitation", entityId: got.row.id, caseId: got.ctx.c.id, caseTitle: got.ctx.c.title, summary: `Deleted limitation "${got.row.label}"` });
  res.status(204).end();
});

// ── AI hearing preparation ─────────────────────────────────────

const PREP_RULES = `You are an experienced Indian litigation associate preparing an advocate for a hearing.
Use ONLY the case material given. Cite document passages as [document name, p. N]. Never invent facts, dates, case names or citations.
If an authority would help but is not in the material, describe the legal point and write "(find authority in Legal Intelligence)" instead of naming a case.
Authorities marked [unverified] must be flagged "verify before citing". This is preparation material for the advocate, not advice to a client.`;

function noAi(res: Response): boolean {
  if (aiConfigured()) return false;
  res.status(503).json({ error: "The AI service is not available right now." });
  return true;
}

router.get("/cases/:caseId/prep", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const kind = str(req.query.kind, 20);
  const where = kind ? and(eq(casePrepTable.caseId, ctx.c.id), eq(casePrepTable.kind, kind)) : eq(casePrepTable.caseId, ctx.c.id);
  res.json(await db.select().from(casePrepTable).where(where).orderBy(desc(casePrepTable.updatedAt)).limit(30));
});

router.post("/cases/:caseId/prep/brief", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx || noAi(res)) return;
  const focus = str(req.body?.focus, 600) ?? "next hearing";
  const { text, docCount } = await caseContext(ctx.c, `${focus} facts issues arguments order`);
  try {
    const out = await completeJson<{ title: string; markdown: string }>(
      `${PREP_RULES}
Write a HEARING BRIEF as JSON {"title": short title, "markdown": the brief}. The markdown has these sections, each concise:
## Matter at a glance (court, stage, next date and purpose, relief sought)
## Facts in order (dated chronology from the record)
## Issues for this hearing
## Our arguments (numbered, each with record support)
## Other side's likely arguments and our reply
## Likely questions from the Bench (8–12 sharp questions a judge may ask at this stage, each followed by a 1–2 line suggested answer from the record)
## Weak points and gaps (contradictions, missing documents, limitation or maintainability risks)
## Documents to carry (with page references)
## Authorities (only those in the material; otherwise describe the point)`,
      `Focus for this hearing: ${focus}\n\n${text}`, 12000);
    const [row] = await db.insert(casePrepTable).values({ caseId: ctx.c.id, kind: "brief", title: str(out.title, 200) ?? `Hearing brief — ${focus}`, data: { markdown: out.markdown, focus, docCount }, createdBy: ctx.user.id }).returning();
    await audit(req, { action: "prep.brief", entityType: "case_prep", entityId: row!.id, caseId: ctx.c.id, caseTitle: ctx.c.title, summary: "Prepared an AI hearing brief" });
    res.status(201).json(row);
  } catch (e) {
    req.log?.error({ err: e }, "Hearing brief failed");
    res.status(502).json({ error: "The hearing brief could not be prepared right now. Please try again." });
  }
});

type Turn = { role: "judge" | "advocate"; text: string };
type MockData = { turns: Turn[]; side: string; stage: string; feedback?: string; ended?: boolean };

/** Mock court: the AI is the judge. Start with {side, stage}; continue with {prepId, answer}; finish with {prepId, end:true}. */
router.post("/cases/:caseId/prep/mock", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx || noAi(res)) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  let row: CasePrep | undefined;
  let data: MockData;
  if (b.prepId) {
    [row] = await db.select().from(casePrepTable).where(and(eq(casePrepTable.id, Number(b.prepId)), eq(casePrepTable.caseId, ctx.c.id), eq(casePrepTable.kind, "mock")));
    if (!row) { res.status(404).json({ error: "Session not found" }); return; }
    data = row.data as MockData;
    if (data.ended) { res.status(409).json({ error: "This session has ended. Start a new one." }); return; }
    const answer = str(b.answer, 4000);
    if (answer) data.turns.push({ role: "advocate", text: answer });
    else if (!b.end) { bad(res, "Type your answer to the Bench."); return; }
  } else {
    data = { turns: [], side: str(b.side, 100) ?? "petitioner / applicant", stage: str(b.stage, 300) ?? "arguments" };
  }
  const end = b.end === true || data.turns.filter((t) => t.role === "judge").length >= 12;
  const { text } = await caseContext(ctx.c, `${data.stage} arguments ${data.turns.slice(-2).map((t) => t.text).join(" ")}`);
  const transcript = data.turns.map((t) => `${t.role === "judge" ? "BENCH" : "ADVOCATE"}: ${t.text}`).join("\n");
  try {
    if (end) {
      const out = await completeJson<{ feedback: string }>(
        `${PREP_RULES}\nYou were the presiding judge in a mock hearing. Give the advocate frank, constructive feedback as JSON {"feedback": markdown}: ## Overall (2–3 lines) ## What worked ## What to improve (specific answers that were weak, with a better answer from the record) ## Points to prepare before the real hearing. Be fair and specific; do not predict the outcome of the real case.`,
        `Advocate appears for: ${data.side}. Stage: ${data.stage}.\n\nTRANSCRIPT:\n${transcript || "(no answers given)"}\n\nCASE MATERIAL:\n${text}`, 6000);
      data.feedback = out.feedback; data.ended = true;
    } else {
      const out = await completeJson<{ question: string }>(
        `${PREP_RULES}\nRole-play: you are the presiding judge of the court hearing this matter (an Indian court, courteous but searching). The user is the advocate for ${data.side}, at the stage: ${data.stage}.
Ask ONE question or observation at a time, as a judge would from the Bench — on maintainability, facts, delay, evidence, contradictions, law and relief. React briefly to the advocate's last answer when there is one (press on weak answers, move on from good ones). Address the advocate as "Counsel". Return JSON {"question": text, 1–3 sentences}.`,
        `CASE MATERIAL:\n${text}\n\nTRANSCRIPT SO FAR:\n${transcript || "(the hearing is just starting — open with the Bench's first question)"}`, 2000);
      data.turns.push({ role: "judge", text: out.question });
    }
    if (row) {
      [row] = await db.update(casePrepTable).set({ data, updatedAt: new Date() }).where(eq(casePrepTable.id, row.id)).returning();
    } else {
      [row] = await db.insert(casePrepTable).values({ caseId: ctx.c.id, kind: "mock", title: `Mock court — ${data.stage}`, data, createdBy: ctx.user.id }).returning();
      await audit(req, { action: "prep.mock", entityType: "case_prep", entityId: row!.id, caseId: ctx.c.id, caseTitle: ctx.c.title, summary: "Started a mock-court session" });
    }
    res.json(row);
  } catch (e) {
    req.log?.error({ err: e }, "Mock court turn failed");
    res.status(502).json({ error: "The Bench could not respond right now. Please try again." });
  }
});

router.post("/cases/:caseId/prep/client-update", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"), "edit");
  if (!ctx || noAi(res)) return;
  const lang = typeof req.body?.language === "string" && req.body.language in LANGUAGE_NAMES ? req.body.language : "en";
  const note = str(req.body?.note, 1000);
  const { text } = await caseContext(ctx.c, "latest hearing order next date status");
  try {
    const out = await completeJson<{ title: string; message: string }>(
      `You write short case-status updates from an advocate's office to the client, in ${languageName(lang)}.
Use simple everyday words a non-lawyer understands; explain any legal term in brackets. Use only the facts given — never invent dates or orders.
Structure: greeting; what happened at the last hearing; what it means; the next date and purpose; what the client needs to do or bring (if anything); closing from the advocate's office.
Do not promise or predict any result. Keep it under 180 words so it fits a WhatsApp message. Return JSON {"title": 4–6 word subject in English, "message": the update in ${languageName(lang)}}.`,
      `${note ? `Advocate's note to include: ${note}\n\n` : ""}${text}`, 3000);
    const [row] = await db.insert(casePrepTable).values({ caseId: ctx.c.id, kind: "client_update", title: str(out.title, 200) ?? "Client update", data: { markdown: out.message, language: lang }, createdBy: ctx.user.id }).returning();
    await audit(req, { action: "prep.client_update", entityType: "case_prep", entityId: row!.id, caseId: ctx.c.id, caseTitle: ctx.c.title, summary: `Prepared a client update in ${languageName(lang)}` });
    res.status(201).json(row);
  } catch (e) {
    req.log?.error({ err: e }, "Client update failed");
    res.status(502).json({ error: "The client update could not be prepared right now. Please try again." });
  }
});

router.delete("/prep/:id", async (req, res): Promise<void> => {
  const got = await loadOwned(req, res, await db.select().from(casePrepTable).where(eq(casePrepTable.id, intParam(req, "id"))), "edit");
  if (!got) return;
  await db.delete(casePrepTable).where(eq(casePrepTable.id, got.row.id));
  res.status(204).end();
});

// ── Bench analytics ─────────────────────────────────────────────

/** Judgments authored by a judge (Indian Kanoon "author:" filter), with year and court breakdown of the listed results. */
router.get("/bench-analytics", async (req, res): Promise<void> => {
  if (!kanoonConfigured()) { res.status(503).json({ error: "Judgment search is not available right now." }); return; }
  const judge = str(req.query.judge, 120);
  if (!judge || judge.length < 3) { bad(res, "Type the judge's name (surname is enough)."); return; }
  const topic = str(req.query.topic, 200) ?? "";
  const doctypes = str(req.query.court, 60) ?? undefined;
  const pages = Math.min(3, Math.max(1, Number(req.query.pages) || 2));
  const user = currentUser(req);
  try {
    const all: Awaited<ReturnType<typeof searchKanoon>>["results"] = [];
    let found = 0;
    for (let p = 0; p < pages; p++) {
      const r = await searchKanoon(topic, { page: p, userId: user.id, filters: { author: judge, doctypes, sortBy: "mostrecent" } });
      if (p === 0) found = r.found;
      all.push(...r.results);
      if (r.results.length < 10) break;
    }
    const byYear: Record<string, number> = {};
    const byCourt: Record<string, number> = {};
    for (const r of all) {
      const y = r.date?.slice(0, 4); if (y) byYear[y] = (byYear[y] ?? 0) + 1;
      const c = r.court ?? "Unknown"; byCourt[c] = (byCourt[c] ?? 0) + 1;
    }
    res.json({ judge, topic, found, sampled: all.length, byYear, byCourt, results: all });
  } catch (e) {
    req.log?.error({ err: e }, "Bench analytics failed");
    res.status(502).json({ error: "Judgments could not be fetched right now. Please try again." });
  }
});

export default router;

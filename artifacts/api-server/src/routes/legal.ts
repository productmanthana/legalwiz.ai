import { Router, type IRouter } from "express";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { db, legalReferencesTable, caseLegalLinksTable, investigationQueriesTable } from "@workspace/db";
import {
  CreateLegalReferenceBody,
  UpdateLegalReferenceBody,
  VerifyLegalReferenceBody,
  CreateCaseLegalLinkBody,
  ListLegalReferencesQueryParams,
} from "@workspace/api-zod";
import { currentUser, intParam, loadCase } from "../lib/access";
import { audit, diff } from "../lib/audit";
import { searchJudgmentsOnline, judgmentChat, type ChatTurn, type JudgmentContext } from "../lib/onlineJudgments";
import { openNdjson } from "../lib/stream";
import { buildGeneralLegalDoc } from "../lib/legalDraft";
import { renderLegalDocx, renderLegalPdf } from "../lib/legalRender";
import { answerReport } from "../lib/assistantExport";
import { renderXlsx } from "../lib/reports";
import { cachedAnswer, kanoonConfigured, kanoonFiltersFrom, searchKanoon } from "../lib/indianKanoon";
import { DRAFT_CATEGORIES, DRAFT_TYPES, detectDraftIntent } from "../lib/draftLibrary";

const router: IRouter = Router();

// The papers the assistant can draft, with the mandatory parts of each.
router.get("/draft-library", (_req, res): void => {
  res.json({
    categories: DRAFT_CATEGORIES,
    types: DRAFT_TYPES.map(({ keywords: _keywords, ...t }) => t),
  });
});

router.get("/legal-references", async (req, res): Promise<void> => {
  const q = ListLegalReferencesQueryParams.safeParse(req.query);
  if (!q.success) {
    res.status(400).json({ error: q.error.message });
    return;
  }
  const f = q.data;
  const conds: SQL[] = [];
  if (f.sourceType) conds.push(eq(legalReferencesTable.sourceType, f.sourceType));
  if (f.court) conds.push(ilike(legalReferencesTable.court, `%${f.court}%`));
  if (f.verificationStatus) conds.push(eq(legalReferencesTable.verificationStatus, f.verificationStatus));
  if (f.category) conds.push(sql`${legalReferencesTable.categories} @> ${JSON.stringify([f.category])}::jsonb`);
  // Word search: a reference matches when any meaningful word appears in it; best matches first.
  const words = searchWords(f.search);
  const fields = [
    legalReferencesTable.title,
    legalReferencesTable.provision,
    legalReferencesTable.citation,
    legalReferencesTable.court,
    legalReferencesTable.legalIssue,
    legalReferencesTable.summary,
    legalReferencesTable.principle,
  ];
  if (words.length) {
    conds.push(or(...words.flatMap((w) => [...fields.map((c) => ilike(c, `%${w}%`)), sql`${legalReferencesTable.categories}::text ilike ${`%${w}%`}`]))!);
  }
  const rows = await db.select().from(legalReferencesTable).where(conds.length ? and(...conds) : undefined).orderBy(legalReferencesTable.sourceType, legalReferencesTable.title);
  if (words.length) {
    const score = (r: (typeof rows)[number]) => {
      const text = [r.title, r.provision, r.citation, r.court, r.legalIssue, r.summary, r.principle, JSON.stringify(r.categories)].join(" ").toLowerCase();
      return words.filter((w) => text.includes(w)).length;
    };
    rows.sort((a, b) => score(b) - score(a));
  }
  res.json(rows);
});

// Live web search for judgments (newest first). Results are unverified research leads.
router.get("/legal-online-search", async (req, res): Promise<void> => {
  const q = String(req.query["q"] ?? "").trim();
  if (q.length < 3) {
    res.status(400).json({ error: "Enter at least 3 characters" });
    return;
  }
  // Indian Kanoon is the primary source: cheap per call and cached for 24 hours.
  if (kanoonConfigured()) {
    try {
      const r = await searchKanoon(q, { userId: currentUser(req).id, filters: kanoonFiltersFrom(req.query as Record<string, unknown>) });
      res.json({ results: r.results, cached: r.cached, source: "indiankanoon" });
      return;
    } catch (e) {
      req.log?.warn({ err: e }, "Indian Kanoon search failed; falling back to web search");
    }
  }
  try {
    res.json({ results: await searchJudgmentsOnline(q), cached: false, source: "web" });
  } catch (e) {
    req.log?.error({ err: e }, "Online judgment search failed");
    res.status(502).json({ error: "Online search is unavailable right now. Try again shortly." });
  }
});

function chatInput(body: unknown) {
  const { messages, judgment, language } = (body ?? {}) as { messages?: unknown; judgment?: { title?: unknown }; language?: unknown };
  const turns: ChatTurn[] = Array.isArray(messages)
    ? messages.filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim()).map((m) => ({ role: m.role, content: String(m.content).slice(0, 20000) }))
    : [];
  const j = judgment && typeof judgment.title === "string" ? (judgment as JudgmentContext) : undefined;
  const lang = typeof language === "string" && language.trim() ? language.trim().slice(0, 40) : undefined;
  return { turns, j, lang, ok: turns.length > 0 && turns[turns.length - 1]!.role === "user" };
}

// Multi-turn judgment Q&A with live web search (optionally about one judgment).
router.post("/legal-chat", async (req, res): Promise<void> => {
  const { turns, j, lang, ok } = chatInput(req.body);
  if (!ok) {
    res.status(400).json({ error: "Ask a question" });
    return;
  }
  try {
    // An identical question within 24 hours is answered from the database at no cost.
    res.json(await cachedAnswer(JSON.stringify({ v: 13, j: j ?? null, lang: lang ?? "en", turns }), "judgment_chat", () => judgmentChat(turns, j, lang, { userId: currentUser(req).id })));
  } catch (e) {
    req.log?.error({ err: e }, "Judgment chat failed");
    res.status(502).json({ error: "The AI could not answer right now. Try again shortly." });
  }
});

// The same chat, streamed: the answer appears word by word as the model writes it.
router.post("/legal-chat/stream", async (req, res): Promise<void> => {
  const { turns, j, lang, ok } = chatInput(req.body);
  if (!ok) {
    res.status(400).json({ error: "Ask a question" });
    return;
  }
  const send = openNdjson(res);
  send({ type: "status", text: j ? "Searching Janata Kanoon for this judgment" : "Searching Janata Kanoon for judgments" });
  try {
    const out = await cachedAnswer(JSON.stringify({ v: 13, j: j ?? null, lang: lang ?? "en", turns }), "judgment_chat", () =>
      judgmentChat(turns, j, lang, { onText: (text) => send({ type: "delta", text }), onStatus: (text) => send({ type: "status", text }), onReset: () => send({ type: "reset" }), userId: currentUser(req).id }),
    );
    send({ type: "done", ...out });
  } catch (e) {
    req.log?.error({ err: e }, "Judgment chat failed");
    send({ type: "error", error: "The AI could not answer right now. Try again shortly." });
  }
  res.end();
});

const GENERAL_EXPORT_MIME: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

/** A general-mode answer is not stored, so the browser sends the question and answer to lay out. */
function generalAnswer(body: unknown) {
  const { question, answer, createdAt } = (body ?? {}) as { question?: unknown; answer?: unknown; createdAt?: unknown };
  if (typeof answer !== "string" || !answer.trim()) return null;
  const at = typeof createdAt === "string" && !Number.isNaN(Date.parse(createdAt)) ? new Date(createdAt) : new Date();
  return { question: typeof question === "string" ? question.slice(0, 4000) : "", answer: answer.slice(0, 200000), at };
}

// The standard-format document behind a general-mode PDF/Word export, for the on-screen document view.
router.post("/legal-chat/document", (req, res): void => {
  const g = generalAnswer(req.body);
  if (!g) {
    res.status(400).json({ error: "answer is required" });
    return;
  }
  const document = buildGeneralLegalDoc(g.question, g.answer, g.at, currentUser(req).displayName);
  const drafting = document.forum.length > 0 || detectDraftIntent(g.question).drafting;
  res.json({ document, drafting });
});

// Downloads a general-mode answer as Excel, Word or PDF (same layout as case answers).
router.post("/legal-chat/export", async (req, res): Promise<void> => {
  const g = generalAnswer(req.body);
  const format = String((req.body ?? {}).format ?? "");
  if (!g || !GENERAL_EXPORT_MIME[format]) {
    res.status(400).json({ error: "answer and format (xlsx, docx or pdf) are required" });
    return;
  }
  const author = currentUser(req).displayName;
  const buf =
    format === "xlsx"
      ? await renderXlsx(answerReport("General legal research", g.question, { id: 0, content: g.answer, createdAt: g.at, citations: [] }, author))
      : format === "pdf"
        ? await renderLegalPdf(buildGeneralLegalDoc(g.question, g.answer, g.at, author))
        : await renderLegalDocx(buildGeneralLegalDoc(g.question, g.answer, g.at, author));
  const doc = buildGeneralLegalDoc(g.question, g.answer, g.at, author);
  const name = (doc.title || "legal-answer").replace(/[^A-Za-z0-9-_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "legal-answer";
  res.setHeader("Content-Type", GENERAL_EXPORT_MIME[format]!);
  res.setHeader("Content-Disposition", `attachment; filename="${name}.${format}"`);
  res.send(buf);
});

const STOP_WORDS = new Set(["case", "cases", "the", "and", "for", "with", "law", "judgment", "judgments", "vs", "versus"]);

function searchWords(search?: string): string[] {
  if (!search) return [];
  return [...new Set(search.toLowerCase().split(/[^\p{L}\p{N}()]+/u))].filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

router.post("/legal-references", async (req, res): Promise<void> => {
  const parsed = CreateLegalReferenceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  // New references always start unverified, regardless of who adds them.
  const [r] = await db.insert(legalReferencesTable).values({ ...parsed.data, verificationStatus: "unverified" }).returning();
  await audit(req, { action: "legal_reference.created", entityType: "legal_reference", entityId: r!.id, summary: `Added "${r!.title}" to the legal library (unverified)`, next: parsed.data });
  res.status(201).json(r);
});

async function loadRef(id: number) {
  const [r] = await db.select().from(legalReferencesTable).where(eq(legalReferencesTable.id, id));
  return r;
}

router.get("/legal-references/:referenceId", async (req, res): Promise<void> => {
  const r = await loadRef(intParam(req, "referenceId"));
  if (!r) {
    res.status(404).json({ error: "Reference not found" });
    return;
  }
  res.json(r);
});

router.patch("/legal-references/:referenceId", async (req, res): Promise<void> => {
  const r = await loadRef(intParam(req, "referenceId"));
  if (!r) {
    res.status(404).json({ error: "Reference not found" });
    return;
  }
  const parsed = UpdateLegalReferenceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const d = diff(r as unknown as Record<string, unknown>, parsed.data);
  const substantive = ["citation", "decisionDate", "caseNumber", "court", "relevantParagraphs", "principle", "provision", "title"].some((k) => k in d.next);
  // Changing the substance of a verified reference resets it to unverified.
  const patch = substantive && r.verificationStatus === "verified" ? { ...parsed.data, verificationStatus: "unverified", verifiedBy: null, verifiedAt: null, verificationNote: "Reset to unverified after substantive edit" } : parsed.data;
  const [u] = await db.update(legalReferencesTable).set(patch).where(eq(legalReferencesTable.id, r.id)).returning();
  await audit(req, { action: "legal_reference.updated", entityType: "legal_reference", entityId: r.id, summary: `Edited "${r.title}"${patch !== parsed.data ? " — verification reset" : ""}`, previous: d.previous, next: d.next });
  res.json(u);
});

router.post("/legal-references/:referenceId/verify", async (req, res): Promise<void> => {
  const r = await loadRef(intParam(req, "referenceId"));
  if (!r) {
    res.status(404).json({ error: "Reference not found" });
    return;
  }
  const parsed = VerifyLegalReferenceBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = currentUser(req);
  const isVerified = parsed.data.verificationStatus === "verified";
  const [u] = await db
    .update(legalReferencesTable)
    .set({
      verificationStatus: parsed.data.verificationStatus,
      verificationNote: parsed.data.note,
      verifiedBy: isVerified ? user.displayName : null,
      verifiedAt: isVerified ? new Date() : null,
    })
    .where(eq(legalReferencesTable.id, r.id))
    .returning();
  await audit(req, { action: `legal_reference.${parsed.data.verificationStatus}`, entityType: "legal_reference", entityId: r.id, summary: `Marked "${r.title}" as ${parsed.data.verificationStatus}: ${parsed.data.note}`, previous: { verificationStatus: r.verificationStatus }, next: { verificationStatus: parsed.data.verificationStatus } });
  res.json(u);
});

router.get("/cases/:caseId/legal-links", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const rows = await db
    .select({ link: caseLegalLinksTable, reference: legalReferencesTable })
    .from(caseLegalLinksTable)
    .innerJoin(legalReferencesTable, eq(legalReferencesTable.id, caseLegalLinksTable.legalReferenceId))
    .where(eq(caseLegalLinksTable.caseId, ctx.c.id))
    .orderBy(desc(caseLegalLinksTable.createdAt));
  res.json(rows.map((r) => ({ ...r.link, reference: r.reference })));
});

router.post("/cases/:caseId/legal-links", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  if (ctx.role === "reviewer") {
    res.status(403).json({ error: "Reviewers cannot link legal references" });
    return;
  }
  const parsed = CreateCaseLegalLinkBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const ref = await loadRef(parsed.data.legalReferenceId);
  if (!ref) {
    res.status(400).json({ error: "Legal reference not found" });
    return;
  }
  if (parsed.data.queryId) {
    const [q] = await db.select().from(investigationQueriesTable).where(eq(investigationQueriesTable.id, parsed.data.queryId));
    if (!q || q.caseId !== ctx.c.id) {
      res.status(400).json({ error: "Query not found in this case" });
      return;
    }
  }
  const [l] = await db.insert(caseLegalLinksTable).values({ ...parsed.data, caseId: ctx.c.id }).returning();
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "legal_link.created", entityType: "legal_link", entityId: l!.id, summary: `Linked "${ref.title}" (${ref.verificationStatus}) to the case`, next: parsed.data });
  res.status(201).json({ ...l, reference: ref });
});

router.delete("/legal-links/:linkId", async (req, res): Promise<void> => {
  const [l] = await db.select().from(caseLegalLinksTable).where(eq(caseLegalLinksTable.id, intParam(req, "linkId")));
  if (!l) {
    res.status(404).json({ error: "Link not found" });
    return;
  }
  const ctx = await loadCase(req, res, l.caseId);
  if (!ctx) return;
  if (ctx.role === "reviewer") {
    res.status(403).json({ error: "Reviewers cannot remove legal links" });
    return;
  }
  await db.delete(caseLegalLinksTable).where(eq(caseLegalLinksTable.id, l.id));
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "legal_link.deleted", entityType: "legal_link", entityId: l.id, summary: "Removed a legal reference link", previous: l });
  res.sendStatus(204);
});

export default router;

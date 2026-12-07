import { Router, type IRouter } from "express";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  db,
  assistantMessagesTable,
  transactionsTable,
  assetsTable,
  documentsTable,
  ledgerEntriesTable,
  legalReferencesTable,
  caseLegalLinksTable,
  familyMembersTable,
  liabilitiesTable,
} from "@workspace/db";
import { AskAssistantBody } from "@workspace/api-zod";
import { intParam, loadCase } from "../lib/access";
import { audit } from "../lib/audit";
import { aiConfigured, completeJson, completeJsonWithTools, GUARDRAILS } from "../lib/ai";
import { assistantTools } from "../lib/assistantTools";
import { expandStatementMarkers } from "../lib/statementTables";
import { blindSpots, daCalculation } from "../lib/schedules";
import { weaviateConfigured } from "../lib/weaviate";
import { kanoonConfigured, newKanoonBudget } from "../lib/indianKanoon";
import { documentPassages } from "../lib/assistantContext";
import { answerReport } from "../lib/assistantExport";
import { buildLegalDoc } from "../lib/legalDraft";
import { draftPromptBlock } from "../lib/draftLibrary";
import { renderLegalDocx, renderLegalPdf } from "../lib/legalRender";
import { addJudgmentLinks } from "../lib/judgmentLinks";
import { LANGUAGE_NAMES } from "../lib/languages";
import { renderXlsx } from "../lib/reports";

const router: IRouter = Router();

type Citation = { kind: "transaction" | "document" | "asset" | "legal_reference" | "ledger_entry"; id: number; label: string; page?: number };

router.get("/cases/:caseId/assistant/messages", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const rows = await db
    .select()
    .from(assistantMessagesTable)
    .where(and(eq(assistantMessagesTable.caseId, ctx.c.id), eq(assistantMessagesTable.userId, ctx.user.id)))
    .orderBy(asc(assistantMessagesTable.id));
  res.json(rows.map(({ userId: _u, ...m }) => m));
});

/** The user's own correction of an answer. The question, citations and answer position stay as they are. */
router.patch("/cases/:caseId/assistant/messages/:messageId", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const content = String(req.body?.content ?? "").trim();
  if (!content) {
    res.status(400).json({ error: "content must not be empty" });
    return;
  }
  const [m] = await db
    .select()
    .from(assistantMessagesTable)
    .where(and(eq(assistantMessagesTable.id, intParam(req, "messageId")), eq(assistantMessagesTable.caseId, ctx.c.id), eq(assistantMessagesTable.userId, ctx.user.id), eq(assistantMessagesTable.role, "assistant")));
  if (!m) {
    res.status(404).json({ error: "Answer not found" });
    return;
  }
  const [u] = await db.update(assistantMessagesTable).set({ content }).where(eq(assistantMessagesTable.id, m.id)).returning();
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "assistant.edited", entityType: "assistant_message", entityId: m.id, summary: "Edited an AI assistant answer", previous: { content: m.content.slice(0, 2000) }, next: { content: content.slice(0, 2000) } });
  const { userId: _u, ...rest } = u!;
  res.json(rest);
});

/** Rewrites an existing answer in another language, keeping its structure, figures and links. */
router.post("/cases/:caseId/assistant/messages/:messageId/convert", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const code = String(req.body?.language ?? "en");
  const target = LANGUAGE_NAMES[code];
  if (!target) {
    res.status(400).json({ error: "Unsupported language" });
    return;
  }
  const [m] = await db
    .select()
    .from(assistantMessagesTable)
    .where(and(eq(assistantMessagesTable.id, intParam(req, "messageId")), eq(assistantMessagesTable.caseId, ctx.c.id), eq(assistantMessagesTable.userId, ctx.user.id), eq(assistantMessagesTable.role, "assistant")));
  if (!m) {
    res.status(404).json({ error: "Answer not found" });
    return;
  }
  if (!aiConfigured()) {
    res.status(503).json({ error: "The AI service is not configured." });
    return;
  }
  try {
    const out = await completeJson<{ answer?: string }>(
      `You convert an existing legal-research answer, written for an Indian case file, into another language. Rules:
- Translate the whole answer faithfully into ${target}. Do not add, remove, summarise or explain anything.
- Keep the Markdown structure exactly as it is: the same headings (translated), the same tables with the same rows, columns and order, the same bullet and numbered lists, and the same bold labels.
- Keep names of people, case names, courts, documents, dates, times, amounts, section numbers, exhibit numbers and reference numbers exactly as written.
- Keep every link and URL unchanged, including "[Judgment copy (PDF)](...)" links and Indian Kanoon links.
- Keep the opening "In short" summary first and translate it too.
Return JSON: {"answer": string}`,
      `Convert this answer into ${target}.

ANSWER:\n${m.content}`,
    );
    const content = out.answer?.trim();
    if (!content) throw new Error("The model returned no answer.");
    const [u] = await db.update(assistantMessagesTable).set({ content }).where(eq(assistantMessagesTable.id, m.id)).returning();
    await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "assistant.converted", entityType: "assistant_message", entityId: m.id, summary: `Converted an AI assistant answer to ${target}` });
    const { userId: _u, ...rest } = u!;
    res.json(rest);
  } catch (err) {
    req.log.error({ err }, "Answer conversion failed");
    res.status(502).json({ error: "The answer could not be converted. Please try again." });
  }
});

router.post("/cases/:caseId/assistant/messages", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const parsed = AskAssistantBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const caseId = ctx.c.id;
  await db.insert(assistantMessagesTable).values({ caseId, userId: ctx.user.id, role: "user", content: parsed.data.message });

  const save = async (content: string, citations: Citation[], available: boolean) => {
    const [m] = await db.insert(assistantMessagesTable).values({ caseId, userId: ctx.user.id, role: "assistant", content, citations, available }).returning();
    const { userId: _u, ...rest } = m!;
    return rest;
  };

  if (!aiConfigured()) {
    res.json(await save("The AI assistant is not configured for this workspace, so no answer can be generated. All schedules and calculations remain available.", [], false));
    return;
  }

  const [txns, assets, docs, entries, family, liabilities, links, judgments] = await Promise.all([
    db.select().from(transactionsTable).where(eq(transactionsTable.caseId, caseId)),
    db.select().from(assetsTable).where(eq(assetsTable.caseId, caseId)),
    db.select().from(documentsTable).where(and(eq(documentsTable.caseId, caseId), eq(documentsTable.isArchived, false))),
    db.select().from(ledgerEntriesTable).where(eq(ledgerEntriesTable.caseId, caseId)),
    db.select().from(familyMembersTable).where(eq(familyMembersTable.caseId, caseId)),
    db.select().from(liabilitiesTable).where(eq(liabilitiesTable.caseId, caseId)),
    db
      .select({ ref: legalReferencesTable })
      .from(caseLegalLinksTable)
      .innerJoin(legalReferencesTable, eq(legalReferencesTable.id, caseLegalLinksTable.legalReferenceId))
      .where(eq(caseLegalLinksTable.caseId, caseId)),
    // Shared library judgments on disproportionate assets, most recent first.
    db
      .select()
      .from(legalReferencesTable)
      .where(and(eq(legalReferencesTable.sourceType, "judgment"), sql`${legalReferencesTable.categories} @> '["disproportionate_assets"]'::jsonb`))
      .orderBy(sql`${legalReferencesTable.decisionDate} desc nulls last`, desc(legalReferencesTable.id))
      .limit(40),
  ]);
  const [da, spots] = await Promise.all([daCalculation(ctx.c, false), blindSpots(caseId)]);
  // Relevant passages from this case's indexed documents (Weaviate tenant = this case only).
  const liveDocIds = new Set(docs.map((d) => d.id));
  const docText = weaviateConfigured()
    ? await documentPassages(caseId, parsed.data.message, liveDocIds).catch((err) => {
        req.log.error({ err }, "Document search failed");
        return { complete: false, pages: [], allPages: [] };
      })
    : { complete: false, pages: [], allPages: [] };
  const passages = docText.pages;
  const history = await db
    .select()
    .from(assistantMessagesTable)
    .where(and(eq(assistantMessagesTable.caseId, caseId), eq(assistantMessagesTable.userId, ctx.user.id)))
    .orderBy(asc(assistantMessagesTable.id));

  // Keep the prompt bounded: largest transactions plus a sample of the rest.
  const txnSample = [...txns].sort((a, b) => Math.max(b.credit, b.debit) - Math.max(a.credit, a.debit)).slice(0, 250);
  // DA-specific precedents only when the question or the case's data is about assets/income; otherwise search by the legal issue.
  const precedentMode: "da" | "topic" =
    /disproportionate|\bDA\b|known source|income[- ]tax|assessment|scrutiny|pension|salary|assets? and liabilit/i.test(parsed.data.message) ||
    (ctx.c.caseType !== "custom" && (txns.length > 0 || assets.length > 0))
      ? "da"
      : "topic";
  const context = {
    case: { title: ctx.c.title, type: ctx.c.caseType, subject: ctx.c.subjectName, periodStart: ctx.c.periodStart, periodEnd: ctx.c.periodEnd, isDemo: ctx.c.isDemo },
    totals: { transactions: txns.length, shownTransactions: txnSample.length },
    transactions: txnSample.map((t) => ({ id: t.id, date: t.txnDate, desc: t.description.slice(0, 90), dr: t.debit, cr: t.credit, category: t.category, suggested: t.suggestedCategory, explanation: t.explanation, docs: t.documentIds, edited: t.isEdited })),
    assets: assets.map((a) => ({ id: a.id, description: a.description, type: a.assetType, acquired: a.acquisitionDate, cost: a.purchasePrice, ownership: a.ownership, sourceOfFunds: a.sourceOfFunds })),
    liabilities: liabilities.map((l) => ({ lender: l.lender, type: l.liabilityType, principal: l.principalAmount, sanctioned: l.sanctionDate })),
    family: family.map((f) => ({ name: f.name, relationship: f.relationship, independentIncome: f.hasIndependentIncome, occupation: f.occupation })),
    ledgerEntries: entries.map((e) => ({ id: e.id, type: e.entryType, category: e.category, amount: e.amount, date: e.entryDate, status: e.verificationStatus })),
    documents: docs.map((d) => ({ id: d.id, name: d.name, category: d.category, fy: d.financialYear, pageCount: new Set(docText.allPages.filter((p) => p.documentId === d.id).map((p) => p.pageNumber)).size || d.indexedPages })),
    precedentMode,
    documentTextIsComplete: docText.complete,
    documentPassages: passages.map((p) => ({ documentId: p.documentId, document: p.documentName, page: p.pageNumber, readBy: p.method === "text" ? "text extraction" : "vision model", text: p.content })),
    daWorking: { components: da.components.map((c) => ({ code: c.code, amount: c.amount })), disproportion: da.disproportion, percent: da.disproportionPercent, missing: da.missingInformation },
    blindSpots: spots.map((s) => ({ title: s.title, severity: s.severity, status: s.reviewStatus })),
    legalReferences: links.map((l) => ({ id: l.ref.id, title: l.ref.title, citation: l.ref.citation, verificationStatus: l.ref.verificationStatus, principle: l.ref.principle })),
    daJudgments: (precedentMode === "da" ? judgments : []).map((j) => ({ id: j.id, title: j.title, court: j.court, decided: j.decisionDate, citation: j.citation, issue: j.legalIssue, principle: j.principle, verificationStatus: j.verificationStatus })),
  };
  // At most 5 paid Indian Kanoon searches per answer; repeats inside a day are cached and free.
  const kanoonBudget = kanoonConfigured() ? newKanoonBudget(ctx.user.id, 5) : undefined;
  const { tools, tables, judgments: onlineJudgments } = assistantTools(docText.allPages, txns, kanoonBudget);
  const draftBlock = draftPromptBlock(parsed.data.message);
  const language = parsed.data.language ?? "en";
  const languageName = LANGUAGE_NAMES[language] ?? "English";
  const languageRule =
    language === "en"
      ? 'LANGUAGE: Write the answer in English. Many case documents are in Kannada: whenever you use, quote or summarise a Kannada passage, give it in English (use the passage\'s "English translation" section when present, otherwise translate it yourself faithfully). When the user asks to translate or convert a document into English, give the complete English translation of every page of that document, all of its text including handwritten entries, form fields, stamps and seals, in the original order, keeping names, numbers, amounts and dates exactly as written, and mark unreadable parts [illegible]; in that case still end with the judicial precedents section.\n'
      : `LANGUAGE: Write the whole answer (headings, paragraphs, table headers and remarks) in ${languageName}. Keep case names, court names, document names, dates, amounts and reference numbers in English exactly as they appear, and keep the [[S..]] markers unchanged. Many case documents are in Kannada or English: quote and summarise them in ${languageName}, and when the user asks for a translation give the complete translation of every page, marking unreadable parts [illegible]. When the user explicitly asks for a translation into another named language, give that translation in that language.\n`;
  const convo = history.slice(-10).map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n");

  try {
    const out = await completeJsonWithTools<{ answer?: string; citations?: { kind?: string; id?: number; page?: number }[] }>(
      `${GUARDRAILS}
You answer questions about one case using the JSON case data supplied. Format the answer as concise, report-ready Markdown. Do NOT prefix points with labels such as "Verified fact", "User-provided", "AI suggestion" or "Missing information", and do NOT add a "Missing information" section; this overrides the labelling rule above.
ANSWER FIRST, IN PLAIN WORDS (today is ${new Date().toISOString().slice(0, 10)}): the people reading this — the person under enquiry, their family, a clerk or an officer — are not technical and will not read a long answer. Start every answer with "## In short" and 3 to 5 short sentences (or a few bullets) that answer the question directly: what the position is, the few figures that matter, and what the reader should do or check next. Use ordinary words, no legal jargon, no tables and no citation links in this opening. Then give the detailed working, tables and citations for anyone who wants to verify it. Exception: when the user asks for a document to be drafted, prepared or filed, do not write an "In short" summary at all — write the document itself, beginning with the forum heading, and put any short note for the client after the document, not before it.
STANDARD INDIAN LEGAL FORM — answers are exported to PDF/Word and filed, so when the user asks for a note, draft, letter, reply, objection, submission, opinion or representation, write it the way a Supreme Court or High Court chamber drafts:
- First line: one heading naming the forum in capitals, taken from the case's authority and place, e.g. "## BEFORE THE HON'BLE KARNATAKA LOKAYUKTA, BENGALURU" or "## BEFORE THE ASSISTANT COMMISSIONER OF INCOME TAX, BENGALURU". Second line: "## Subject: <what the document is>, <the notice/section and its date>".
- Then numbered paragraphs "1.", "2.", "3." — one point each, in date order, each naming the document and page it comes from. Never use bullet lists in a filed document; sub-points are (a), (b), (c).
- A letter or notice also states the addressee's designation and address in one line, the demand, the time allowed (15 or 30 days) and the consequence of default.
- A pleading ends with "## Prayer" (the exact relief sought); an affidavit adds its verification; an internal note ends with the conclusion.
- Do NOT write the cause title, "Yours faithfully", the signature block, "Place:", "Date:", a verification or page furniture yourself — the export inserts them from the case record.
- A brief note or opinion: subject, facts in date order, analysis under headings, conclusion — no court heading.
${draftBlock}
JUDGMENT COPIES: when the user asks for a judgment copy, the case name, or "the above judgment", name the case (court and date) in one line and say the copy downloads as a PDF from the link below. The server automatically appends a direct "Judgment copy (PDF)" download link to every case bullet in the final precedents section, so never tell the reader to open another screen, use the browser's Print → Save as PDF, or copy the full judgment text into the answer. Only say a copy is unavailable when no judgment was found.
LATEST LAW, UP TO TODAY: never rely only on old judgments. Whenever the answer uses case law, call search_judgments with sortBy "mostrecent" and fromDate set to one year before today (YYYY-MM-DD) so this year's and last year's decisions are included, then list the judgments newest first with their decision dates. If the newest judgment is older than that, say so in one line ("No decision after <year> was found on this point") instead of presenting only old cases.
documentPassages hold text of the case's uploaded documents, one entry per page. When documentTextIsComplete is true they are the COMPLETE text of every page of every document: answer from all of them, and for totals or lists go through every page and every matching entry. When it is false they are only the best-matching excerpts: say so in one short sentence.
When the question asks for data, totals, lists or schedules, present the itemised entries as a Markdown table (with date, document, page, description and amount columns where available) followed by the total row.
ALWAYS end every answer with a final section of judicial precedents, most recent first. The heading and the search topic depend on the question, never on a fixed template: context.precedentMode tells you which. 
- precedentMode "da" (the question or the case concerns disproportionate assets, known sources of income, income-tax scrutiny or asset/income computations): heading "## Relevance to DA cases – judicial precedents"; explain why the figures or facts in THIS answer matter in the computation (pension, salary, agricultural or family income as a known source of income, burden of proof, the check period, the permissible margin). Prefer judgments in daJudgments and legalReferences (cite by id under legal_reference and mention their verification status when "unverified").
- precedentMode "topic" (anything else — criminal trial, bail, evidence, property, family, service, civil or other matters): NEVER mention disproportionate assets, DA or income computation, and never use daJudgments. Heading "## Relevant judicial precedents". First work out the legal issues the answer actually turns on (for an alibi or location question: alibi and the burden under the Bharatiya Sakshya Adhiniyam / Evidence Act, CDR and cell-tower location evidence and its limits, certificates for electronic records, conduct of a related eyewitness, last-seen evidence, delay in FIR, and so on) and call search_judgments once per issue with a query on that issue and the case's own subject and forum (e.g. "alibi call detail records tower location murder"), sortBy "mostrecent". Each bullet: "**<Case name>** (<Court>, <year>) – <the principle laid down> – <why it helps or hurts on THIS record>".
In both modes: give 2 to 5 court judgments, each as a bullet "**<Case name>** (<Court>, <year>) – ...". You may add other well-established, recent Supreme Court or High Court judgments that you are certain exist; give only the case name, court and year, never an invented citation, SCC reference or paragraph number, and end those bullets with "(verify citation before reliance)". When the search_judgments tool is available, call it (at most 5 times, each query on one legal issue) so the precedents are real judgments from Indian Kanoon, and give each such bullet its Indian Kanoon link. If a returned judgment does not actually address the issue, leave it out rather than listing it as "not applicable". Your inability to state guilt or liability still applies: explain relevance, not conclusions.
TIMELINES AND INFERENCES: after any timeline, chronology or "was X at the scene / was X present" analysis, add a section "## Inference for the defence / for the prosecution" with two short sub-parts. Draw the inference from the record — do not stop at listing events. Look for: (1) conduct inconsistent with the alleged story (e.g. one person phoning another at a time when they are said to have been together, which suggests they were apart — and say if the investigating officer or a witness admitted this in cross-examination, quoting the paragraph number); (2) a device, record or witness placing someone elsewhere, set against the times of the alleged act (shouting, last phone activity, watch stopped); (3) what the other side can say in reply (phone left with someone, unchecked toll/FASTag records, clock error, approximate timings); (4) the records that would settle the point. When the case file is the defence file (the documents carry defence notes, the exhibits are marked D-, or the user is the accused's advocate), put the defence view first and state it firmly where the record supports it (e.g. "the phone was about 16 km away during 22:42–22:52, the watch stopped at 22:52 and the shouting was heard at 22:45–22:50: on this record that is a strong alibi"), while still giving the prosecution reply fairly. State what the record supports in plain words; never state guilt or innocence as a finding.
SOURCE LABELS MUST BE EXACT: each timeline row's source must be the document where that fact is actually written. Where a fact comes from a witness statement but was admitted or recorded in another document (for example a first responder's statement admitted in the IO's cross-examination), name both ("CW-13 statement, as admitted in PW-12 cross-examination para 6"), and never attribute it to the station diary or another record that does not say it. Re-read the page before labelling it.
TRANSACTIONS WITH A PERSON, PARTY OR ON A DAY: when the user asks about transactions with someone (e.g. "Jayappa"), on a particular date, or overall, call search_transactions with the name's spelling variants (and onDate or a date range only when the user gives one). Report EVERY matching debit and credit across all years, because money may go out in one year (e.g. a 2022 debit) and come back in another (e.g. a 2025 credit): a Markdown table in date order with Date, Document, Page, Particulars, Debit, Credit columns, then a year-wise summary (debit, credit per year) and overall total debit, total credit and net, all from the tool. Point out debits and later credits that appear to be repayments of each other. If nothing matches, say so and list the spellings searched. Scanned narrations are often misread or cut short (e.g. "SREE KALAVATHI BHADRE" for Sri Kalaveerabhadreshwara): include such rows when the tool returns them and show the narration exactly as printed. When the tool returns possiblyRelatedUnnamed rows (cheque clearing, IMPS or UPI credits with no name, near the named entries and of similar size), list them in a separate table "Entries without a name that may be from the same party", with their own subtotal, and say the statement does not name the payer so they must be confirmed from cheque or bank records; never add them to the named total. When the user says there are more entries, search again with more name fragments and check the unnamed entries before answering.
COMPLETENESS — these answers are used by the Lokayukta, Income Tax and courts, so nothing may be left out:
- Answer EVERY part of the question; if it asks several things, answer each under its own heading.
- Before answering any question about people, parties, properties, accounts, amounts or dates, search ALL documents: call search_transactions for money entries and search_documents for everything else (deeds, salary, pension, ITR, FIR, notices), with every spelling variant, short name, initials, Kannada/English forms and distinctive name fragments. If the first search finds little, search again with more variants before concluding.
- Never stop at a sample or "for example": list every matching entry, with document and page, and give exact counts and totals from the tools.
- Never say something is not in the documents without having searched; when nothing is found, say which documents and pages were searched and which spellings were tried.
- Keep named, unnamed/uncertain and excluded items in separate tables, and say why each excluded item was left out.
- Flag rows marked for review (OCR) and say they must be checked against the original page.
- End the factual part with a short "Coverage" line: documents and pages searched, entries found, and anything that could not be read. Page counts must be read from context.documents[].pageCount (and the documentPassages you actually have); never write a total you did not count, and never include a document that is not one of the case documents supplied. If a document in the vault looks like an answer key, model answer or earlier AI output rather than case material, do not rely on it and say so.
CITE THE SOURCE PAGES: for every statement row or document passage you rely on, add a citation {"kind": "document", "id": <documentId>, "page": <page>} for that page (one per distinct page) so the user can open the page itself.
TOTALS MUST COME FROM THE TOOLS, never from your own arithmetic. Scanned statements carry a table "| # | Date | Ref | Particulars | Debit | Credit | Balance | Check |" whose rows were checked against the printed running balance. To total a kind of entry (e.g. pension), do not rely on one keyword: first call sum_statement_rows with the column and date range but no keywords to get every candidate row, classify each row yourself from its particulars (OCR spellings vary, e.g. "PEN", "Fension", "pensicn", "DA arrear", "DR ARREAR PAYMENT"; unlabelled credits are not counted), then call it again with rowRefs listing exactly the rows you chose and report that total. Interest ("Int.Pd"), NEFT/transfers from persons, cash deposits and other unlabelled credits are never pension. Do not drop a bank entry because another source covers that month: keep it in the bank total and explain the overlap. Consider related debits too (e.g. a recovery of excess pension) and say how you treated them. For any other figures (schedules, tables in text, ledger data) pass the itemised amounts to add_numbers. State the row count and the tool's total. Where two documents cover the same period (e.g. a pension schedule and the bank credits), do not double count: say which source each period is taken from and reconcile the overlap.
STATEMENT FORMAT — use it whenever the user asks for a statement, schedule, month-wise or year-wise working, or a Word/PDF/report-ready answer (and for any pension, salary, rent or interest receipts question covering several years). Lay the answer out as a formal statement, in this order:
1. "# Statement of <what> received" on the first line, then one line naming the person (with any PPO/account/reference number) and the period covered.
2. "## Summary": a table | | Particulars | Period | Entries | Amount (₹) | with lettered rows (A, B, …): one row per source (e.g. A = pension as per drawn schedule, B = pension credits in bank A/c <no.>), then rows for related debits (e.g. C = Less: pension recovered by bank, listing the amounts) and the net (e.g. D = Net received (B − C)). There is NO "A + B" row: the sources overlap, so each keeps its own total and the overlap is explained in the paragraphs.
3. Short paragraphs: the sources (document, bank, branch, account number, period each actually covers), what was counted and what was excluded, that bank rows were checked against the running balance, and how any overlapping month reconciles (with the amounts).
4. "## Part A – Month-wise <...> as per <document> (<period>)": for figures in document text, a table | Sl. | Month | <component columns, e.g. Basic (₹), DA (₹)> | Total (₹) | Remarks | with every month, a bold "Total <year>" row after each year and a bold grand total; get every total from add_numbers.
5. "## Part B – Month-wise <...> credited in bank (<period>)": call build_statement_tables with EVERY matching credit row from the first one in the statement (including credits for a month also shown in Part A) and the related debit rows, and place its [[Sx:monthly]] marker. Explain that months with no entry were paid in another month where that is so.
6. "## Part C – List of all <...> entries in the bank statement": place the [[Sx:entries]] marker.
7. The judicial precedents section (see above for its heading).
Number Parts only for the sources that exist. Write Indian digit grouping without "Rs." inside tables whose header says (₹).
Quote them with the document name and page (e.g. "Sale deed, p. 4"). Passages "read by vision model" were transcribed from scanned pages or images and must be checked against the original.
${languageRule}Return JSON: {"answer": string, "citations": [{"kind": "transaction"|"document"|"asset"|"legal_reference"|"ledger_entry", "id": number, "page"?: number}]} citing the records you relied on by id (for a document passage use its documentId and page).`,
      `CASE DATA:\n${JSON.stringify(context)}\n\nCONVERSATION:\n${convo}`,
      tools,
      14,
    );
    // Validate every citation against the case; drop anything the model invented.
    const lookups: Record<Citation["kind"], Map<number, string>> = {
      transaction: new Map(txns.map((t) => [t.id, `${t.txnDate} ${t.description.slice(0, 50)} (${t.credit > 0 ? "Cr " + t.credit : "Dr " + t.debit})`])),
      document: new Map(docs.map((d) => [d.id, d.name])),
      asset: new Map(assets.map((a) => [a.id, a.description])),
      legal_reference: new Map([...judgments.map((j) => [j.id, `${j.title} [${j.verificationStatus}]`] as const), ...links.map((l) => [l.ref.id, `${l.ref.title} [${l.ref.verificationStatus}]`] as const)]),
      ledger_entry: new Map(entries.map((e) => [e.id, `${e.category} ${e.amount} (${e.entryDate})`])),
    };
    const citations: Citation[] = [];
    let dropped = 0;
    for (const c of out.citations ?? []) {
      const kind = c.kind as Citation["kind"];
      const base = lookups[kind]?.get(Number(c.id));
      const page = kind === "document" && docText.allPages.some((p) => p.documentId === Number(c.id) && p.pageNumber === Number(c.page)) ? Number(c.page) : null;
      const label = base && page ? `${base}, p. ${page}` : base;
      if (label && !citations.some((x) => x.kind === kind && x.id === Number(c.id) && x.label === label)) citations.push({ kind, id: Number(c.id), label, ...(page ? { page } : {}) });
      else if (!label) dropped++;
    }
    let answer = expandStatementMarkers(out.answer?.trim() || "No answer was produced.", tables).replace(/\n{3,}/g, "\n\n");
    answer = addJudgmentLinks(
      answer,
      judgments,
      parsed.data.language === "kn" ? "ತೀರ್ಪಿನ ಪ್ರತಿ" : "Judgment copy",
      [...onlineJudgments].map(([tid, title]) => ({ tid, title })),
    );
    if (dropped > 0) answer += `\n\n_${dropped} citation(s) were removed because they did not match records in this case._`;
    const msg = await save(answer, citations, true);
    await audit(req, { caseId, caseTitle: ctx.c.title, action: "assistant.asked", entityType: "assistant_message", entityId: msg.id, summary: `Asked the AI assistant: ${parsed.data.message.slice(0, 120)}` });
    res.json(msg);
  } catch (err) {
    req.log.error({ err }, "AI assistant failed");
    res.json(await save("The AI assistant did not respond. No answer was generated; please try again later.", [], false));
  }
});

const EXPORT_MIME: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

/** Downloads one assistant answer as Excel, Word or PDF. */
router.get("/cases/:caseId/assistant/messages/:messageId/export", async (req, res): Promise<void> => {
  const ctx = await loadCase(req, res, intParam(req, "caseId"));
  if (!ctx) return;
  const format = String(req.query.format ?? "");
  if (!EXPORT_MIME[format]) {
    res.status(400).json({ error: "format must be xlsx, docx or pdf" });
    return;
  }
  const rows = await db
    .select()
    .from(assistantMessagesTable)
    .where(and(eq(assistantMessagesTable.caseId, ctx.c.id), eq(assistantMessagesTable.userId, ctx.user.id)))
    .orderBy(asc(assistantMessagesTable.id));
  const idx = rows.findIndex((m) => m.id === intParam(req, "messageId") && m.role === "assistant");
  if (idx < 0) {
    res.status(404).json({ error: "Answer not found" });
    return;
  }
  const question = rows.slice(0, idx).reverse().find((m) => m.role === "user")?.content ?? "";
  // Excel stays a data sheet; PDF and Word follow the standard legal document layout.
  const buf =
    format === "xlsx"
      ? await renderXlsx(answerReport(ctx.c.title, question, rows[idx]!, ctx.user.displayName))
      : format === "pdf"
        ? await renderLegalPdf(buildLegalDoc(ctx.c, question, rows[idx]!, ctx.user.displayName))
        : await renderLegalDocx(buildLegalDoc(ctx.c, question, rows[idx]!, ctx.user.displayName));
  await audit(req, { caseId: ctx.c.id, caseTitle: ctx.c.title, action: "assistant.exported", entityType: "assistant_message", entityId: rows[idx]!.id, summary: `Exported an AI assistant answer as ${format.toUpperCase()}` });
  res.setHeader("Content-Type", EXPORT_MIME[format]!);
  res.setHeader("Content-Disposition", `attachment; filename="${`${ctx.c.title}-assistant-${rows[idx]!.id}`.replace(/[^A-Za-z0-9-_]+/g, "_").slice(0, 80)}.${format}"`);
  res.send(buf);
});

export default router;

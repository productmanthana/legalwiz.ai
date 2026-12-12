import { detectDraftIntent, draftPromptBlock } from "./draftLibrary";
import { getClient } from "./vision";
import { outputText, INDIAN_ENGLISH, type AiTool } from "./ai";
import { kanoonTools } from "./assistantTools";
import { kanoonConfigured, newKanoonBudget } from "./indianKanoon";
import { checkJudgmentsOnKanoon } from "./judgmentCheck";
import { addJudgmentLinks } from "./judgmentLinks";
import { addJudgmentSummaries } from "./judgmentSummaries";

type AiResponse = import("openai/resources/responses/responses").Response;

export type OnlineJudgment = { title: string; court: string | null; date: string | null; url: string; summary: string | null };

const SEARCH_MODEL = process.env.WEB_SEARCH_MODEL || "gpt-5.6-terra";

/**
 * Searches the web for judgments matching the query, newest first (including the last few days).
 * Results are research leads only; links come from the search tool, never invented.
 */
// Web searches are slow (~40s); identical queries reuse results for 15 minutes.
const cache = new Map<string, { at: number; results: Promise<OnlineJudgment[]> }>();
const CACHE_MS = 15 * 60 * 1000;

export function searchJudgmentsOnline(query: string): Promise<OnlineJudgment[]> {
  const key = query.toLowerCase().replace(/\s+/g, " ").trim();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.results;
  const results = runSearch(query);
  cache.set(key, { at: Date.now(), results });
  results.catch(() => cache.delete(key));
  return results;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type JudgmentContext = { title: string; court?: string | null; date?: string | null; url?: string | null; summary?: string | null };

/**
 * Multi-turn chat about court judgments with live web search.
 * When a judgment is given, the conversation is about that judgment.
 */
export type ChatStreamHooks = { onText?: (delta: string) => void; onStatus?: (text: string) => void; onReset?: () => void; userId?: number };

const KANOON_FIRST =
  "\n\nSOURCES — Indian Kanoon first. For any question about what the courts have held, call search_judgments first (pass fromDate one year back for recent or latest law) and read_judgment to confirm the holding; Indian Kanoon holds the real judgment texts. " +
  "Use web search only (a) when the user asks for recent or latest orders (this week, this month, the last 30 days): then ALWAYS also search the web after Indian Kanoon, because Indian Kanoon adds new orders days or weeks late; or (b) for statutes, amendments, circulars, notifications or news that are not judgments. " +
  "Websites, news reports and blogs often misreport case names, dates, benches, case numbers and holdings, and some cases quoted online do not exist: anything taken only from a website must be written as \"reported by <site>\", never as confirmed. " +
  "State a holding only from Indian Kanoon text or an official court site. " +
  "When web search finds recent orders that are not yet on Indian Kanoon, still report the relevant ones (as \"reported by <site>\", with the site link) and list them in the final section too: the app marks them as unconfirmed, so the reader sees both. " +
  "Write the answer about the law, not about your research: do not describe your searches or sources (no \"Indian Kanoon returned\", \"I could not confirm from Indian Kanoon\", \"What is confirmed from Indian Kanoon\", \"the search showed\"); do not list judgments that are not on the point asked. " +
  "END the answer with a section headed \"## Judgments referred to\" listing every judgment named in the answer, one bullet each, exactly: \"- **<Case name as Indian Kanoon gives it, without the date>** (<Court>, <date>) – <one line on its point>\". Put no links in that section: the app checks each judgment on Indian Kanoon and adds the links, the PDF copy and a summary itself.";

/** Answer layout for general questions: the readers are not lawyers and must take it in at one glance. */
const SIMPLE_STYLE =
  "THE READERS ARE NOT LAWYERS (accused persons, families, officers). Keep the answer short and simple — about 120 to 220 words before the final list. " +
  "Start with \"**In short:**\" and 3 to 5 plain sentences that answer the question in everyday words: what the courts are saying and what it means for a person in that situation. " +
  "Then, only if useful, up to 4 short bullet points of practical takeaways (one sentence each). " +
  "Do NOT write a separate section or heading for each judgment, no \"Relevance\" / \"Facts\" / \"Holding\" headings, no case numbers, bench names or long facts. " +
  "Avoid legal jargon; when a legal term is needed, explain it in brackets, e.g. \"anticipatory bail (protection from arrest before it happens)\". " +
  "In the final judgments list, each bullet's one line must say in simple words what the court decided and why, e.g. \"Bail given because the person had been in jail over 6 years and the trial was not finishing.\" The app adds a short summary box under each judgment. ";

const RECENT = /\b(latest|recent|recently|new|this (?:week|month|year)|today|yesterday|last (?:week|few days|month))\b/i;

const KANOON_STATUS: Record<string, string> = {
  search_judgments: "Searching Janata Kanoon for judgments",
  read_judgment: "Reading the judgment",
};

export async function judgmentChat(messages: ChatTurn[], judgment?: JudgmentContext, language?: string, hooks?: ChatStreamHooks): Promise<{ answer: string; sources: { title: string; url: string }[] }> {
  const openai = getClient();
  if (!openai) throw new Error("AI is not configured");
  const today = new Date().toISOString().slice(0, 10);
  const focus = judgment
    ? `\n\nThe user is asking about this judgment:\nTitle: ${judgment.title}\nCourt: ${judgment.court ?? "unknown"}\nDate: ${judgment.date ?? "unknown"}\nLink: ${judgment.url ?? "none"}\nSummary: ${judgment.summary ?? "none"}\nSearch the web (open the link when available) to read it before answering.`
    : "";
  const langRule = language && language !== "en"
    ? ` Write your answer in ${language}, keeping case names, court names, citations and dates in English.`
    : "";
  // A drafting request gets the document library's spec for that paper, and the document itself instead of a research answer.
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const drafting = !judgment && detectDraftIntent(lastUser).drafting;
  const draftRule = drafting
    ? "\n\nTHIS IS A DRAFTING REQUEST. Do not begin with a plain-language answer and do not end with a verification reminder before the document. Write the document itself, ready to file, in standard Indian court form, beginning with the forum heading; put any short note for the client after the document. You may use web search only to cite real, current precedents inside the document.\n" + draftPromptBlock(lastUser)
    : "";
  // General questions (not about one given judgment): Indian Kanoon first, the web only for the latest orders.
  const kanoonFirst = !judgment && kanoonConfigured();
  if (kanoonFirst) return kanoonFirstChat(messages, { langRule, draftRule, drafting, today, userId: hooks?.userId }, hooks);
  const params = {
    model: SEARCH_MODEL,
    tools: [{ type: "web_search" as const }],
    instructions:
      `You are a legal research assistant for Indian law (Supreme Court, High Courts, tribunals, Prevention of Corruption Act, Karnataka Lokayukta, disproportionate assets, Income-tax, criminal and civil matters). Today is ${today}. ` +
      "Use web search for every question so answers reflect current judgments, including the latest decisions up to today. " +
      "Many readers are not lawyers: begin with a 2 to 3 sentence plain-language answer to the question before any detail, then give the facts, issues, holding, reasoning and relevance as applicable. " +
      "Name cases with court and date and link to the source pages you found. Never invent cases, citations, paragraphs or links; say so when something could not be confirmed. " +
      "End with a one-line reminder to verify against the official judgment before relying on it." + langRule + focus + draftRule + INDIAN_ENGLISH,
    input: messages.slice(-20).map((m) => ({ role: m.role, content: m.content })),
    max_output_tokens: drafting ? 16000 : 8000,
  };
  let resp: AiResponse;
  if (hooks?.onText) {
    let final: AiResponse | null = null;
    const stream = await openai.responses.create({ ...params, stream: true });
    for await (const ev of stream) {
      if (ev.type === "response.output_text.delta") hooks.onText(ev.delta);
      else if (ev.type === "response.web_search_call.searching") hooks.onStatus?.("Searching Janata Kanoon for current judgments");
      else if (ev.type === "response.web_search_call.completed") hooks.onStatus?.("Reading the judgments found on Janata Kanoon");
      else if (ev.type === "response.completed" || ev.type === "response.incomplete") final = ev.response;
      else if (ev.type === "response.failed") throw new Error(ev.response.error?.message ?? "The model failed");
    }
    if (!final) throw new Error("The model stream ended early.");
    resp = final;
  } else {
    resp = await openai.responses.create(params);
  }
  const sources = new Map<string, string>();
  for (const item of resp.output) {
    if (item.type !== "message") continue;
    for (const c of item.content) {
      if (c.type !== "output_text") continue;
      for (const a of c.annotations ?? []) if (a.type === "url_citation") sources.set(a.url, a.title || a.url);
    }
  }
  return { answer: outputText(resp), sources: [...sources].map(([url, title]) => ({ url, title })) };
}

type ChatParts = { langRule: string; draftRule: string; drafting: boolean; today: string; userId?: number };

/**
 * A general legal question answered from Indian Kanoon first (search and read judgments as tools),
 * with web search kept for the latest orders and non-judgment material. Afterwards every judgment
 * named in the answer is checked on Indian Kanoon in code: found ones get their link, PDF copy and
 * summary; the rest are marked as taken from a website only.
 */
async function kanoonFirstChat(messages: ChatTurn[], parts: ChatParts, hooks?: ChatStreamHooks): Promise<{ answer: string; sources: { title: string; url: string }[] }> {
  const openai = getClient();
  if (!openai) throw new Error("AI is not configured");
  const found = new Map<string, string>();
  const tools: AiTool[] = kanoonTools(newKanoonBudget(parts.userId, 5), found);
  const fnTools = tools.map((t) => ({ type: "function" as const, name: t.name, description: t.description, parameters: t.parameters, strict: false }));
  const instructions =
    `You are a legal research assistant for Indian law (Supreme Court, High Courts, tribunals, Prevention of Corruption Act, Karnataka Lokayukta, disproportionate assets, Income-tax, criminal and civil matters). Today is ${parts.today}. ` +
    (parts.drafting
      ? "Many readers are not lawyers: begin with a 2 to 3 sentence plain-language answer to the question before any detail, then give the facts, issues, holding, reasoning and relevance as applicable. "
      : SIMPLE_STYLE) +
    "Name cases with court and date. Never invent cases, citations, paragraphs or links; say so when something could not be confirmed. " +
    "End the body with a one-line reminder to verify against the official judgment before relying on it." +
    parts.langRule + KANOON_FIRST + parts.draftRule + INDIAN_ENGLISH +
    (RECENT.test(messages[messages.length - 1]?.content ?? "")
      ? "\n\nTHIS QUESTION ASKS FOR RECENT ORDERS. After searching Indian Kanoon you MUST also run web search for orders of the period asked (Indian Kanoon adds new orders late), and report the relevant ones found there, marked as reported by the site."
      : "");
  const sources = new Map<string, string>();
  let input: import("openai/resources/responses/responses").ResponseInput = messages.slice(-20).map((m) => ({ role: m.role, content: m.content }));
  let previous: string | undefined;
  let resp: AiResponse | null = null;
  const maxRounds = 8;
  for (let round = 0; round < maxRounds; round++) {
    const params = {
      model: SEARCH_MODEL,
      instructions,
      input,
      previous_response_id: previous,
      tools: [...fnTools, { type: "web_search" as const }],
      tool_choice: round === maxRounds - 1 ? ("none" as const) : ("auto" as const),
      max_output_tokens: parts.drafting ? 16000 : 8000,
    };
    if (hooks?.onText) {
      if (round > 0) hooks.onReset?.();
      let final: AiResponse | null = null;
      const stream = await openai.responses.create({ ...params, stream: true });
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") hooks.onText(ev.delta);
        else if (ev.type === "response.output_item.added" && ev.item.type === "function_call") hooks.onStatus?.(KANOON_STATUS[ev.item.name] ?? "Working");
        else if (ev.type === "response.web_search_call.searching") hooks.onStatus?.("Searching Janata Kanoon for the latest orders");
        else if (ev.type === "response.completed" || ev.type === "response.incomplete") final = ev.response;
        else if (ev.type === "response.failed") throw new Error(ev.response.error?.message ?? "The model failed");
      }
      if (!final) throw new Error("The model stream ended early.");
      resp = final;
    } else {
      resp = await openai.responses.create(params);
    }
    for (const item of resp.output) {
      if (item.type !== "message") continue;
      for (const c of item.content) {
        if (c.type !== "output_text") continue;
        for (const a of c.annotations ?? []) if (a.type === "url_citation") sources.set(a.url, a.title || a.url);
      }
    }
    const calls = resp.output.filter((o) => o.type === "function_call");
    if (calls.length === 0) break;
    const outputs: import("openai/resources/responses/responses").ResponseInput = [];
    for (const c of calls) {
      const tool = tools.find((t) => t.name === c.name);
      let result: unknown;
      try {
        result = tool ? await tool.run(JSON.parse(c.arguments || "{}")) : { error: `Unknown tool ${c.name}` };
      } catch (err) {
        result = { error: err instanceof Error ? err.message : String(err) };
      }
      outputs.push({ type: "function_call_output", call_id: c.call_id, output: JSON.stringify(result) });
    }
    previous = resp.id;
    input = outputs;
  }
  let answer = resp ? outputText(resp).trim() : "";
  if (!answer) throw new Error("The model did not finish its answer.");
  if (!parts.drafting) {
    hooks?.onStatus?.("Verifying each judgment");
    const checked = await checkJudgmentsOnKanoon(answer, found, parts.userId);
    answer = checked.answer;
    const online = [...found].map(([tid, title]) => ({ tid, title }));
    answer = addJudgmentLinks(answer, [], "Judgment copy", online, checked.unverified);
    hooks?.onStatus?.("Summarising the judgments");
    answer = await addJudgmentSummaries(answer, [], online);
  }
  return { answer, sources: [...sources].map(([url, title]) => ({ url, title })) };
}

async function runSearch(query: string): Promise<OnlineJudgment[]> {
  const openai = getClient();
  if (!openai) throw new Error("AI is not configured");
  const today = new Date().toISOString().slice(0, 10);
  const resp = await openai.responses.create({
    model: SEARCH_MODEL,
    tools: [{ type: "web_search" }],
    instructions:
      "You are a legal research assistant for Indian law. Use web search to find court judgments and orders that match the user's query. " +
      `Today is ${today}. Include the most recent decisions (this week and this month) as well as older leading judgments. ` +
      "Prefer indiankanoon.org, karnatakajudiciary.kar.nic.in, sci.gov.in, livelaw.in, barandbench.com and scobserver.in. " +
      "Only include results you actually found, each with the real page URL from your search. Never invent cases, dates or links. " +
      'Reply with JSON only: {"results":[{"title":"Case name","court":"Court","date":"YYYY-MM-DD or null","url":"https://...","summary":"one or two sentences"}]}, up to 20 results, newest first.',
    input: `Find judgments for: ${query}`,
    max_output_tokens: 8000,
  });
  const text = resp.output_text ?? "";
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  const parsed = JSON.parse(json || "{}") as { results?: Partial<OnlineJudgment>[] };
  return (parsed.results ?? [])
    .filter((r) => r.title && typeof r.url === "string" && /^https?:\/\//.test(r.url))
    .map((r) => ({
      title: String(r.title),
      court: r.court ? String(r.court) : null,
      date: r.date && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date)) ? String(r.date) : null,
      url: String(r.url),
      summary: r.summary ? String(r.summary) : null,
    }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

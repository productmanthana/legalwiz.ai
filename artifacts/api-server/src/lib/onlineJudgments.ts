import { detectDraftIntent, draftPromptBlock } from "./draftLibrary";
import { getClient } from "./vision";
import { outputText, INDIAN_ENGLISH, type AiTool } from "./ai";
import { kanoonTools } from "./assistantTools";
import { getKanoonDocument, kanoonConfigured, newKanoonBudget } from "./indianKanoon";
import { checkJudgmentsOnKanoon } from "./judgmentCheck";
import { addJudgmentLinks, sameCase } from "./judgmentLinks";
import { addJudgmentSummaries } from "./judgmentSummaries";
import { caseNumbersIn, findCaseInQuestion, partyGroupsIn, type FoundCase } from "./caseLookup";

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

/**
 * Answer layout when the question is about one named case. The reader is a lawyer (or an advocate's
 * clerk) who has to work with that judgment, so the whole judgment is digested point by point —
 * never the few lines the general layout would give.
 */
const DIGEST_STYLE =
  "THIS QUESTION IS ABOUT ONE JUDGMENT. Its complete text is given to you below: read all of it and digest the whole judgment. A lawyer will rely on this, so nothing may be left out. " +
  "Give these as markdown headings (\"## 1. The case\") in this order, each in numbered points (1., 2., 3.), not prose paragraphs: " +
  "**1. The case** — parties, court, bench, date of judgment, and every case number this judgment covers (batch or connected appeals are decided together: list them all). " +
  "**2. The facts** — in date order, with the acquisition/notification/having numbers and amounts as written. " +
  "**3. The issues** — the questions the court framed or answered. " +
  "**4. The case of each side** — the arguments of the appellants/petitioners and of the respondents/State, naming the advocates exactly as the judgment records them. " +
  "**5. The evidence and the findings** — what the court accepted or rejected, and why. " +
  "**6. The provisions and precedents considered** — sections of the Act, rules and the judgments relied on. " +
  "**7. What the court held on each issue** — the decision and the reasons for it. " +
  "**8. The final order** — the exact relief, the amounts, the interest, the costs and every direction. " +
  "**9. The principle** — the ratio to carry to another matter. " +
  "**10. Related judgments** — the cases this one relies on, one line each on the point it decided. " +
  "If the user asked for something particular in the judgment (a party's name, the advocates, the case numbers, an amount, a survey number), answer THAT first, completely and exactly as written in the text, and then give the digest. " +
  "Length follows the judgment: a long judgment gets a full 1,500 to 2,500 word digest. Never compress the whole judgment into a few lines, and never say a detail is unavailable when it is in the text. " +
  "Do not open with an \"In short\" summary unless the user asked for a short answer. " +
  "CLOSE with the \"## Judgments referred to\" section. Its FIRST bullet is the case itself, written as \"- **<party A> vs <party B>** (<Court>, <date>) – what it decided\", and after it one bullet for every judgment the text relies on, each written with the PARTY NAMES exactly as the judgment prints them (\"- **<party A> vs <party B>** (<Court>, <year>) – the point it decided\"), never as a bare case number: the app looks each party name up on Indian Kanoon to attach its copy and summary. Only when the text gives no party names for a connected matter write its number instead, on a separate line below the bullets. ";

const RECENT = /\b(latest|recent|recently|new|this (?:week|month|year)|today|yesterday|last (?:week|few days|month))\b/i;

const KANOON_STATUS: Record<string, string> = {
  search_judgments: "Searching Janata Kanoon for judgments",
  read_judgment: "Reading the judgment",
};

export async function judgmentChat(messages: ChatTurn[], judgment?: JudgmentContext, language?: string, hooks?: ChatStreamHooks): Promise<{ answer: string; sources: { title: string; url: string }[] }> {
  const openai = getClient();
  if (!openai) throw new Error("AI is not configured");
  const today = new Date().toISOString().slice(0, 10);
  // The judgment's own text, when the link is an Indian Kanoon one: the whole of it, so a summary
  // covers the entire judgment instead of what a web search happens to report about it.
  const tid = judgment?.url?.match(/indiankanoon\.org\/doc\/(\d+)/)?.[1];
  const fullText = tid ? await getKanoonDocument(tid, hooks?.userId, { withCites: false }).then((r) => r.doc.text).catch(() => null) : null;
  const focus = judgment
    ? `\n\nThe user is asking about this judgment:\nTitle: ${judgment.title}\nCourt: ${judgment.court ?? "unknown"}\nDate: ${judgment.date ?? "unknown"}\nLink: ${judgment.url ?? "none"}\nSummary: ${judgment.summary ?? "none"}\n` +
      (fullText
        ? `Its COMPLETE text from Indian Kanoon is below — answer from this text and quote it; use web search only to find later judgments that cite it or to check whether it is still good law. When asked to summarise it, give a complete point-wise digest of the whole judgment (the case and every case number it covers, the facts, the issues, the arguments of each side, the evidence and findings, the provisions and precedents, what was held on each issue, the final order with its amounts, and the principle), never a few lines.\n\nJUDGMENT TEXT (complete):\n${fullText.slice(0, 100000)}`
        : "Search the web (open the link when available) to read it before answering.")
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
  if (kanoonFirst) {
    // The case the question is about, found from its number or party name before the model starts.
    // A follow-up ("summarise the whole judgment", "and the survey number?") inherits the case
    // named in the question just before it.
    const earlier = messages.filter((m) => m.role === "user").slice(-2, -1)[0]?.content ?? "";
    const named = drafting ? null : await findCaseInQuestion(`${earlier}\n${lastUser}`, hooks?.userId).catch(() => null);
    // The long point-wise digest is for a question that names or summarises the case; a short
    // follow-up is answered briefly from the same judgment text.
    const digest = caseNumbersIn(lastUser).length > 0 || partyGroupsIn(lastUser).length > 0 || /summar|digest|entire|whole|full|point.?wise|in detail/i.test(lastUser);
    return kanoonFirstChat(messages, { langRule, draftRule, drafting, today, userId: hooks?.userId, named, digest }, hooks);
  }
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

type ChatParts = { langRule: string; draftRule: string; drafting: boolean; today: string; userId?: number; named?: FoundCase | null; digest?: boolean };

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
  // The case named in the question, already found and read: its text goes into the prompt whole,
  // so the digest covers the entire judgment instead of the opening paragraphs.
  const named = parts.named ?? null;
  if (named) found.set(named.tid, named.title);
  const namedBlock = named
    ? `\n\nTHE QUESTION IS ABOUT THIS CASE. It is on Indian Kanoon and its complete text is given below. Answer from this text, quote it, and never say the case could not be found or that a detail is unavailable while it is written here.\nCase: ${named.title}\nCourt: ${named.court ?? "not stated"}\nDate: ${named.date ?? "not stated"}\nIndian Kanoon id: ${named.tid}\n\nJUDGMENT TEXT (complete):\n${named.text.slice(0, 100000)}`
    : "";
  const instructions =
    `You are a legal research assistant for Indian law (Supreme Court, High Courts, tribunals, Prevention of Corruption Act, Karnataka Lokayukta, disproportionate assets, Income-tax, criminal and civil matters). Today is ${parts.today}. ` +
    (parts.drafting
      ? "Many readers are not lawyers: begin with a 2 to 3 sentence plain-language answer to the question before any detail, then give the facts, issues, holding, reasoning and relevance as applicable. "
      : named && parts.digest !== false
        ? DIGEST_STYLE
        : SIMPLE_STYLE) +
    "Name cases with court and date. Never invent cases, citations, paragraphs or links; say so when something could not be confirmed. " +
    "End the body with a one-line reminder to verify against the official judgment before relying on it." +
    parts.langRule + KANOON_FIRST + namedBlock + parts.draftRule + INDIAN_ENGLISH +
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
    // The case found from the question is already read: its copy and summary must not be dropped
    // because the name check on Indian Kanoon could not match it.
    if (named) for (const n of [...checked.unverified]) if (sameCase(named.title, n)) checked.unverified.delete(n);
    const online = [...found].map(([tid, title]) => ({ tid, title }));
    answer = addJudgmentLinks(answer, [], "Judgment copy", online, checked.unverified);
    hooks?.onStatus?.("Summarising the judgments");
    answer = await addJudgmentSummaries(answer, [], online);
    // The judgment the question is about always keeps a copy of its own, even when the model
    // listed it in a way the name check could not place.
    if (named && !answer.includes(`/doc/${named.tid}/pdf`)) {
      answer += `\n\n## Judgment copy\n[${named.title} — judgment copy (PDF)](/api/legal-kanoon/doc/${encodeURIComponent(named.tid)}/pdf)`;
    }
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

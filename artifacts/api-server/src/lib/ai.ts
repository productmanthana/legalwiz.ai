import type { Response as AiResponse, ResponseInput } from "openai/resources/responses/responses";

type OpenAI = typeof import("@workspace/integrations-openai-ai-server").openai;

export function aiConfigured(): boolean {
  return !!(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL && process.env.AI_INTEGRATIONS_OPENAI_API_KEY);
}

let client: OpenAI | null = null;
async function getClient(): Promise<OpenAI> {
  if (!client) {
    const mod = await import("@workspace/integrations-openai-ai-server");
    client = mod.openai;
  }
  return client;
}

export const AI_MODEL = "gpt-5.6-terra";

/** Readers are in India: English answers follow Indian usage, not American (user's instruction). */
export const INDIAN_ENGLISH =
  "\n\nLEGAL SAFEGUARDS: never write the name or any identifying detail (address, village, school, relatives) of a victim of rape or another sexual offence, of a child victim (POCSO), or of a child in conflict with law — call them \"the victim\" or \"the child\" even if the source names them (BNS s.72, POCSO s.23, JJ Act s.74). Discuss judges and courts respectfully: criticise reasoning, never attribute motives or bias to a judge, and do not predict or campaign for the outcome of a pending case. Do not recommend or promote any particular advocate or firm." +
  "\n\nLANGUAGE STYLE: whenever you write in English, write Indian English as used in Indian courts and offices — British spelling (honour, favour, offence, defence, licence as a noun, judgement only in non-legal sense but \"judgment\" for a court's decision, analyse, organisation, cheque, programme), Indian terms and numbering (lakh, crore, Rs. / ₹ with Indian digit grouping like ₹12,50,000, FIR, charge sheet, advocate, Hon'ble Court, accused, petitioner, respondent), dates as 9 December 2026 or 09-12-2026, never month-first American dates or American spellings (color, favor, offense, defense, analyze, check for a bank cheque) or American idioms.";

/** Calls the model and parses a JSON object response. Throws on failure; callers surface unavailability explicitly. */
export async function completeJson<T>(system: string, user: string, maxTokens = 8192): Promise<T> {
  const openai = await getClient();
  const resp = await openai.chat.completions.create({
    model: AI_MODEL,
    max_completion_tokens: maxTokens,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system + INDIAN_ENGLISH },
      { role: "user", content: user },
    ],
  });
  const text = resp.choices[0]?.message?.content ?? "";
  return JSON.parse(text) as T;
}

export type AiTool = { name: string; description: string; parameters: Record<string, unknown>; run: (args: Record<string, unknown>) => unknown };

/**
 * Like completeJson, but the model may call tools (e.g. exact totals computed in code)
 * before giving its final JSON answer.
 */
/** The reply text; streamed responses do not carry the SDK's output_text shortcut. */
export function outputText(resp: AiResponse): string {
  if (typeof resp.output_text === "string" && resp.output_text) return resp.output_text;
  return resp.output
    .flatMap((o) => (o.type === "message" ? o.content : []))
    .map((c) => (c.type === "output_text" ? c.text : ""))
    .join("");
}

export type StreamHooks = { onText?: (delta: string) => void; onRoundStart?: () => void; onTool?: (name: string) => void };

export async function completeJsonWithTools<T>(system: string, user: string, tools: AiTool[], maxRounds = 8, hooks?: StreamHooks): Promise<T> {
  const openai = await getClient();
  const fnTools = tools.map((t) => ({ type: "function" as const, name: t.name, description: t.description, parameters: t.parameters, strict: false }));
  let previous: string | undefined;
  // json_object output requires the word "json" in each round's input.
  let input: string | ResponseInput = `${user}\n\nReply with the JSON object described.`;
  for (let round = 0; round < maxRounds; round++) {
    // Responses API: the model keeps its reasoning between tool calls via previous_response_id.
    const params = {
      model: AI_MODEL,
      instructions: system + INDIAN_ENGLISH,
      input,
      previous_response_id: previous,
      tools: fnTools,
      tool_choice: round === maxRounds - 1 ? ("none" as const) : ("auto" as const),
      text: { format: { type: "json_object" as const } },
      max_output_tokens: 32000,
    };
    let resp: AiResponse;
    if (hooks?.onText) {
      // Streamed: raw JSON text is handed over as it is written; the final round carries the answer.
      hooks.onRoundStart?.();
      let final: AiResponse | null = null;
      const stream = await openai.responses.create({ ...params, stream: true });
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") hooks.onText(ev.delta);
        else if (ev.type === "response.output_item.added" && ev.item.type === "function_call") hooks.onTool?.(ev.item.name);
        else if (ev.type === "response.completed" || ev.type === "response.incomplete") final = ev.response;
        else if (ev.type === "response.failed") throw new Error(ev.response.error?.message ?? "The model failed");
      }
      if (!final) throw new Error("The model stream ended early.");
      resp = final;
    } else {
      resp = await openai.responses.create(params);
    }
    const calls = resp.output.filter((o) => o.type === "function_call");
    if (calls.length === 0) return JSON.parse(outputText(resp)) as T;
    const outputs: ResponseInput = [];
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
    outputs.push({ role: "user", content: "Tool results above. Continue; the final reply must be the JSON object." });
    previous = resp.id;
    input = outputs;
  }
  throw new Error("The model did not finish its answer.");
}

export const GUARDRAILS = `You assist advocates, chartered accountants and investigated persons in Indian financial investigations (Karnataka Lokayukta disproportionate-assets cases and Income Tax scrutiny).
Strict rules:
- Never state or imply guilt, innocence, legal liability or the legal validity of any explanation. Say what the records show and what is missing.
- Use only the case data provided. Never invent transactions, amounts, dates, documents or facts.
- Never fabricate legal citations, case names, section numbers or paragraph numbers. You may refer only to legal references supplied in the context, and you must state their verification status. If a reference is "unverified", say it must be verified before reliance.
- Label statements as one of: "Verified fact" (directly from imported records), "User-provided" (manually entered or explanations), "AI suggestion" (your inference), or "Missing information".
- Amounts are Indian Rupees; use Indian digit grouping (e.g. Rs. 1,25,000).`;

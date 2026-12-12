import { useEffect, useRef, useState } from "react";
import { Redirect, useLocation, useParams } from "wouter";
import { ArrowLeft, Bot, Plus, History, ExternalLink, Scale, FolderOpen } from "lucide-react";
import { useListAssistantMessages, useListCases, useGetCase, getGetCaseQueryKey, getListAssistantMessagesQueryKey, type Case } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { LoadingRows, ErrorState, useInvalidate, nativeSelect } from "@/components/common";
import { fdatetime, errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { AssistantAnswer } from "@/components/assistant-answer";
import { StreamingAnswer } from "@/components/streaming-answer";
import { GeneralAnswer } from "@/components/general-answer";
import { postStream, type StreamEvent } from "@/lib/stream";
import { AssistantComposer } from "@/components/assistant-composer";
import { Markdown } from "@/components/markdown";
import { previousVisit } from "@/lib/nav-trail";

const CASE_PROMPTS = [
  "Show every debit and credit with Jayappa across all years.",
  "Which credits above ₹2 lakh are still unclassified?",
  "Summarise cash deposits by financial year.",
  "What explains the largest asset acquired in the check period?",
  "Which family members have no documented income?",
];

const GENERAL_PROMPTS = [
  "What are the latest Supreme Court judgments on bail this month?",
  "Recent Karnataka High Court rulings on Prevention of Corruption Act",
  "Latest Supreme Court law on disproportionate assets and known sources of income",
  "Key Supreme Court rulings on Section 69A / unexplained cash credits in Income Tax",
];

const LANGS: { v: string; label: string }[] = [
  { v: "en", label: "English" },
  { v: "hi", label: "हिन्दी (Hindi)" },
  { v: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { v: "ta", label: "தமிழ் (Tamil)" },
  { v: "te", label: "తెలుగు (Telugu)" },
  { v: "ml", label: "മലയാളം (Malayalam)" },
  { v: "mr", label: "मराठी (Marathi)" },
  { v: "bn", label: "বাংলা (Bengali)" },
  { v: "gu", label: "ગુજરાતી (Gujarati)" },
  { v: "pa", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { v: "or", label: "ଓଡ଼ିଆ (Odia)" },
  { v: "ur", label: "اردو (Urdu)" },
];
const langLabel = (v: string) => LANGS.find((l) => l.v === v)?.label ?? "English";

const GENERIC_CASE_WORDS = new Set([
  "demo", "fictitious", "person", "enquiry", "inquiry", "case", "matter", "income", "tax",
  "scrutiny", "lokayukta", "state", "karnataka", "bengaluru", "bangalore", "india", "union",
  "custom", "general", "file", "client", "petition", "appeal", "criminal", "civil", "court",
  "high", "supreme", "district", "with", "from", "that", "this", "versus", "shri", "smt",
  "mr", "mrs", "ms", "dr", "adv", "advocate",
]);

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function caseNameTokens(c: Case): string[] {
  const raw = `${c.subjectName ?? ""} ${c.title ?? ""}`.toLowerCase();
  const tokens = raw
    .split(/[^a-z0-9\p{L}]+/u)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !GENERIC_CASE_WORDS.has(t));
  return [...new Set(tokens)];
}

function detectMatchingCases(question: string, cases: Case[]): Case[] {
  const q = question.toLowerCase();
  const matched: Case[] = [];
  for (const c of cases) {
    const subject = (c.subjectName ?? "").replace(/\(.*?\)/g, "").trim().toLowerCase();
    if (subject.length >= 4 && q.includes(subject)) {
      matched.push(c);
      continue;
    }
    const tokens = caseNameTokens(c);
    if (tokens.some((t) => new RegExp(`\\b${escapeRegExp(t)}\\b`, "i").test(q))) {
      matched.push(c);
    }
  }
  return matched;
}

function looksLikeCaseRecordQuestion(question: string): boolean {
  return /\b(my case|this case|my documents?|uploaded|bank statement|ledger|cash deposits?|transactions?|unclassified|check period|family members?|da working|reconcil|draft a|statement of)\b/i.test(question);
}

function AssistantToolbar({
  cases,
  caseId,
  onCaseChange,
  lang,
  onLangChange,
  onNew,
}: {
  cases: Case[];
  caseId: number | null;
  onCaseChange: (id: string) => void;
  lang: string;
  onLangChange: (v: string) => void;
  onNew: () => void;
}) {
  const [, nav] = useLocation();
  const goBack = () => {
    const prev = previousVisit(window.location.pathname + window.location.search);
    if (prev) { nav(prev); return; }
    if (window.history.length > 1) { window.history.back(); return; }
    nav("/dashboard");
  };
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b bg-card/60">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2 h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
        onClick={goBack}
        data-testid="button-assistant-back"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </Button>
      <div className="flex items-center gap-2 mr-1">
        <Bot className="h-4 w-4 text-[hsl(var(--teal))] shrink-0" />
        <h1 className="font-display text-base font-semibold tracking-tight whitespace-nowrap">AI Assistant</h1>
      </div>
      <select
        aria-label="Case context"
        className={cn(nativeSelect, "h-8 text-xs max-w-[320px] truncate")}
        value={caseId ? String(caseId) : ""}
        onChange={(e) => onCaseChange(e.target.value)}
        data-testid="select-assistant-case"
      >
        <option value="">Auto (No case · general legal)</option>
        {cases.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}{x.subjectName ? ` — ${x.subjectName}` : ""}
          </option>
        ))}
      </select>
      <div className="flex items-center gap-2 ml-auto">
        <select
          id="answer-language"
          aria-label="Answer language"
          title="Answer language"
          className={cn(nativeSelect, "h-8 text-xs w-36")}
          value={lang}
          onChange={(e) => onLangChange(e.target.value)}
          data-testid="select-answer-language"
        >
          {LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
        </select>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={onNew} data-testid="button-new-chat">
          <Plus className="h-3.5 w-3.5" /> New chat
        </Button>
      </div>
    </div>
  );
}

type LiveAnswer = { text: string; status: string | null };
function liveReducer(l: LiveAnswer, e: StreamEvent): LiveAnswer {
  if (e.type === "status") return { ...l, status: e.text };
  if (e.type === "reset") return { text: "", status: l.status };
  if (e.type === "delta") return { text: l.text + e.text, status: l.text ? l.status : null };
  return l;
}

type GeneralMsg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: { title: string; url: string }[];
  createdAt: string;
  pickCases?: { question: string; options: Case[]; reason: string };
};

function GeneralBody({
  cases,
  onRouteToCase,
}: {
  cases: Case[];
  onRouteToCase: (caseId: number, initialQuestion?: string) => void;
}) {
  const { toast } = useToast();
  const [msgs, setMsgs] = useState<GeneralMsg[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<LiveAnswer>({ text: "", status: null });
  const [lang, setLangState] = useState<string>(() => localStorage.getItem("assistant-lang") || "en");
  const setLang = (v: string) => { setLangState(v); localStorage.setItem("assistant-lang", v); };
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs.length, busy, live.text.length > 0]);

  const askGeneral = async (text: string, priorMsgs: GeneralMsg[]) => {
    const userMsg: GeneralMsg = { id: `u-${Date.now()}`, role: "user", content: text, createdAt: new Date().toISOString() };
    const next = [...priorMsgs, userMsg];
    setMsgs(next);
    setMsg("");
    setBusy(true);
    try {
      const turns = next
        .filter((m) => !m.pickCases)
        .map(({ role, content }) => ({ role, content }));
      setLive({ text: "", status: null });
      const body = (await postStream(
        `${import.meta.env.BASE_URL}api/legal-chat/stream`,
        { messages: turns, language: lang === "en" ? undefined : langLabel(lang) },
        (e) => setLive((l) => liveReducer(l, e)),
      )) as unknown as { answer: string; sources?: { title: string; url: string }[] };
      setMsgs([
        ...next,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: body.answer,
          sources: body.sources,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (e) {
      setMsgs(priorMsgs);
      setMsg(text);
      toast({ title: "Assistant failed", description: errMsg(e), variant: "destructive" });
    } finally {
      setBusy(false);
      setLive({ text: "", status: null });
    }
  };

  const send = async (raw: string) => {
    const text = raw.trim();
    if (!text || busy) return;
    if (cases.length > 0) {
      let matched = detectMatchingCases(text, cases);
      if (matched.length === 0) {
        // Also look for the name among each case's family members, account holders and uploaded
        // file names, allowing for spelling variants (a statement filed as "parvatemma BANK.pdf").
        setBusy(true);
        try {
          const r = await fetch(`${import.meta.env.BASE_URL}api/assistant/case-matches?q=${encodeURIComponent(text)}`, { credentials: "include" });
          if (r.ok) {
            const ids = new Set(((await r.json()) as { matches: { caseId: number }[] }).matches.map((m) => m.caseId));
            matched = cases.filter((c) => ids.has(c.id));
          }
        } catch {
          // Name lookup is a convenience; without it the question is handled as before.
        } finally {
          setBusy(false);
        }
      }
      if (matched.length === 1) {
        toast({ title: `Matched case: ${matched[0].title}`, description: "Opening that client's records to answer your question." });
        setMsg("");
        onRouteToCase(matched[0].id, text);
        return;
      }
      if (matched.length > 1) {
        const now = new Date().toISOString();
        setMsgs((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: "user", content: text, createdAt: now },
          {
            id: `p-${Date.now() + 1}`,
            role: "assistant",
            content: "Multiple cases match that name. Pick which case to open, or search general law instead.",
            createdAt: now,
            pickCases: { question: text, options: matched, reason: "multiple" },
          },
        ]);
        setMsg("");
        return;
      }
      if (looksLikeCaseRecordQuestion(text)) {
        const now = new Date().toISOString();
        setMsgs((prev) => [
          ...prev,
          { id: `u-${Date.now()}`, role: "user", content: text, createdAt: now },
          {
            id: `p-${Date.now() + 1}`,
            role: "assistant",
            content: "This looks like a question about client records. Pick a case below, or answer as general legal research.",
            createdAt: now,
            pickCases: { question: text, options: cases.slice(0, 6), reason: "ambiguous" },
          },
        ]);
        setMsg("");
        return;
      }
    }
    void askGeneral(text, msgs);
  };

  const newChat = () => {
    setMsgs([]);
    setMsg("");
  };

  return (
    <div className="min-w-0 rounded-lg border bg-card shadow-xs flex flex-col h-[calc(100dvh-96px)] md:h-[calc(100dvh-48px)] min-h-[500px]">
      <AssistantToolbar
        cases={cases}
        caseId={null}
        onCaseChange={(id) => { if (id) onRouteToCase(Number(id)); }}
        lang={lang}
        onLangChange={setLang}
        onNew={newChat}
      />
      <div className="thin-scroll flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4">
        {!msgs.length && !busy ? (
          <div className="h-full grid grid-cols-1 place-items-center text-center">
            <div>
              <Scale className="h-8 w-8 mx-auto text-[hsl(var(--teal))]" />
              <div className="font-display text-xl mt-2">Ask about judgments, law, or any client</div>
              <p className="text-sm text-muted-foreground max-w-md mt-1">
                General legal questions search live court rulings with no case attached. Mention a client's name anytime to open their records automatically.
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-4 max-w-xl">
                {GENERAL_PROMPTS.map((p) => (
                  <button key={p} onClick={() => send(p)} className="text-xs rounded-full border px-3 py-1.5 hover:border-primary hover:text-primary" data-testid="button-prompt">
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            {msgs.map((m, i) => (
              <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                {m.role === "assistant" && !m.pickCases ? (
                  <GeneralAnswer
                    question={msgs.slice(0, i).reverse().find((x) => x.role === "user")?.content ?? ""}
                    content={m.content}
                    createdAt={m.createdAt}
                    sources={m.sources}
                    onEdit={(content) => setMsgs((prev) => prev.map((x) => (x.id === m.id ? { ...x, content } : x)))}
                  />
                ) : m.role === "user" ? (
                  <div className="max-w-[85%] min-w-0 rounded-lg px-3.5 py-2.5 bg-primary text-primary-foreground">
                    <div className="text-sm whitespace-pre-wrap">{m.content}</div>
                    <div className="text-[10px] mt-1.5 text-primary-foreground/60">{fdatetime(m.createdAt)}</div>
                  </div>
                ) : (
                  <div className="max-w-[92%] min-w-0 rounded-lg px-4 py-3 bg-muted/50 border space-y-2">
                    <Markdown content={m.content} />
                    {m.pickCases && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {m.pickCases.options.map((c) => (
                          <Button
                            key={c.id}
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => onRouteToCase(c.id, m.pickCases!.question)}
                            data-testid={`button-pick-case-${c.id}`}
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            {c.title}{c.subjectName ? ` — ${c.subjectName}` : ""}
                          </Button>
                        ))}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 text-xs"
                          onClick={() => void askGeneral(m.pickCases!.question, msgs.filter((x) => x.id !== m.id))}
                        >
                          Search general law instead
                        </Button>
                      </div>
                    )}
                    {!!m.sources?.length && (
                      <div className="flex flex-col gap-0.5 pt-2 border-t">
                        <span className="text-[11px] text-muted-foreground">Sources</span>
                        {m.sources.map((s) => (
                          <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1 truncate">
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            {s.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {busy && <div className="flex"><StreamingAnswer text={live.text} status={live.status} /></div>}
          </>
        )}
        <div ref={end} />
      </div>
      <AssistantComposer
        value={msg}
        onChange={setMsg}
        onSend={send}
        busy={busy}
        general
        placeholder="Ask about recent judgments or legal principles — or mention a client's name to search their case"
        lang={lang}
        note="Auto mode · Judgments and latest orders from Janata Kanoon · Mention a client name to switch to their case · For information only, not legal advice — verify with the official judgment."
      />
    </div>
  );
}

function CaseBody({
  c,
  cases,
  onCaseChange,
  initialQuestion,
  onConsumedInitial,
}: {
  c: Case;
  cases: Case[];
  onCaseChange: (id: string) => void;
  initialQuestion?: string | null;
  onConsumedInitial?: () => void;
}) {
  const caseId = c.id;
  const q = useListAssistantMessages(caseId);
  const inv = useInvalidate(); const { toast } = useToast();
  const [msg, setMsg] = useState(""); const [pending, setPending] = useState<string | null>(null);
  const [live, setLive] = useState<LiveAnswer>({ text: "", status: null });
  const [lang, setLangState] = useState<string>(() => localStorage.getItem("assistant-lang") || "en");
  const setLang = (v: string) => { setLangState(v); localStorage.setItem("assistant-lang", v); };
  const resetKey = `assistant-reset-${caseId}`;
  const [resetAt, setResetAt] = useState<number>(() => Number(localStorage.getItem(resetKey) || 0));
  const newChat = () => { const now = Date.now(); setResetAt(now); localStorage.setItem(resetKey, String(now)); setMsg(""); };
  const all = q.data ?? [];
  const shown = resetAt ? all.filter((m) => new Date(m.createdAt).getTime() > resetAt) : all;
  const hidden = all.length - shown.length;
  const end = useRef<HTMLDivElement>(null);
  const sentInitial = useRef<string | null>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [q.data?.length, pending, live.text.length > 0]);
  const send = (text: string) => {
    if (!text.trim() || pending) return;
    setPending(text); setMsg(""); setLive({ text: "", status: null });
    postStream(`${import.meta.env.BASE_URL}api/cases/${caseId}/assistant/messages/stream`, { message: text, language: lang }, (e) => setLive((l) => liveReducer(l, e)))
      .then(() => inv(getListAssistantMessagesQueryKey(caseId)))
      .catch((e) => { setMsg(text); toast({ title: "Assistant failed", description: errMsg(e), variant: "destructive" }); inv(getListAssistantMessagesQueryKey(caseId)); })
      .finally(() => { setPending(null); setLive({ text: "", status: null }); });
  };

  useEffect(() => {
    if (initialQuestion && sentInitial.current !== initialQuestion) {
      sentInitial.current = initialQuestion;
      onConsumedInitial?.();
      send(initialQuestion);
    }
  }, [initialQuestion]);

  return (
    <div className="min-w-0 rounded-lg border bg-card shadow-xs flex flex-col h-[calc(100dvh-96px)] md:h-[calc(100dvh-48px)] min-h-[500px]">
      <AssistantToolbar
        cases={cases}
        caseId={caseId}
        onCaseChange={onCaseChange}
        lang={lang}
        onLangChange={setLang}
        onNew={newChat}
      />
      <div className="thin-scroll flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4">
        {hidden > 0 && (
          <button type="button" onClick={() => { setResetAt(0); localStorage.removeItem(resetKey); }} className="mx-auto flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground" data-testid="button-show-earlier">
            <History className="h-3.5 w-3.5" /> {hidden} earlier message{hidden === 1 ? "" : "s"} in this case
          </button>
        )}
        {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !shown.length && !pending ? (
          <div className="h-full grid grid-cols-1 place-items-center text-center">
            <div><Bot className="h-8 w-8 mx-auto text-[hsl(var(--teal))]" /><div className="font-display text-xl mt-2">Ask about {c.subjectName ?? "this case"}</div><p className="text-sm text-muted-foreground max-w-md mt-1">Answers draw on this case's records and live court precedents. Verify every answer against the source documents.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-4 max-w-lg">{CASE_PROMPTS.map((p) => <button key={p} onClick={() => send(p)} className="text-xs rounded-full border px-3 py-1.5 hover:border-primary hover:text-primary" data-testid="button-prompt">{p}</button>)}</div></div>
          </div>
        ) : (
          <>
            {shown.map((m) => (
              <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")} data-testid={`message-${m.id}`}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] min-w-0 rounded-lg px-3.5 py-2.5 bg-primary text-primary-foreground">
                    <div className="text-sm whitespace-pre-wrap">{m.content}</div>
                    <div className="text-[10px] mt-1.5 text-primary-foreground/60">{fdatetime(m.createdAt)}</div>
                  </div>
                ) : (
                  <AssistantAnswer caseId={caseId} m={m} lang={lang} langLabel={langLabel(lang)} onChanged={() => inv(getListAssistantMessagesQueryKey(caseId))} />
                )}
              </div>
            ))}
            {pending && <>
              <div className="flex justify-end"><div className="max-w-[85%] rounded-lg px-3.5 py-2.5 bg-primary text-primary-foreground text-sm opacity-80">{pending}</div></div>
              <div className="flex"><StreamingAnswer text={live.text} status={live.status} /></div>
            </>}
          </>
        )}
        <div ref={end} />
      </div>
      <AssistantComposer
        value={msg}
        onChange={setMsg}
        onSend={send}
        busy={!!pending}
        general={false}
        placeholder="Ask about transactions, assets, documents or legal references — or draft a paper"
        lang={lang}
        note="Case records only · Live court precedents · Not legal advice."
      />
    </div>
  );
}

/** Old case-tab URL — the assistant now has its own page. */
export function CaseAssistantRedirect() {
  const { caseId } = useParams<{ caseId: string }>();
  return <Redirect to={`/assistant/${caseId}`} replace />;
}

function CaseChat({
  caseId,
  cases,
  onCaseChange,
  initialQuestion,
  onConsumedInitial,
}: {
  caseId: number;
  cases: Case[];
  onCaseChange: (id: string) => void;
  initialQuestion?: string | null;
  onConsumedInitial?: () => void;
}) {
  const q = useGetCase(caseId, { query: { queryKey: getGetCaseQueryKey(caseId) } });
  if (q.isLoading) return <LoadingRows />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <CaseBody key={caseId} c={q.data} cases={cases} onCaseChange={onCaseChange} initialQuestion={initialQuestion} onConsumedInitial={onConsumedInitial} />;
}

export default function Assistant() {
  const params = useParams<{ caseId?: string }>();
  const [, nav] = useLocation();
  const cases = useListCases();
  const parsedCaseId = params.caseId ? Number(params.caseId) : null;
  const caseId = parsedCaseId && Number.isFinite(parsedCaseId) ? parsedCaseId : null;
  const [queuedQuestion, setQueuedQuestion] = useState<string | null>(null);

  const handleCaseChange = (id: string) => {
    setQueuedQuestion(null);
    nav(id ? `/assistant/${id}` : "/assistant");
  };

  const handleRouteToCase = (id: number, initialQuestion?: string) => {
    if (initialQuestion) setQueuedQuestion(initialQuestion);
    nav(`/assistant/${id}`);
  };

  return (
    <div>
      {cases.isLoading ? (
        <LoadingRows />
      ) : cases.isError ? (
        <ErrorState error={cases.error} onRetry={() => cases.refetch()} />
      ) : !caseId ? (
        <GeneralBody cases={cases.data ?? []} onRouteToCase={handleRouteToCase} />
      ) : (
        <CaseChat
          caseId={caseId}
          cases={cases.data ?? []}
          onCaseChange={handleCaseChange}
          initialQuestion={queuedQuestion}
          onConsumedInitial={() => setQueuedQuestion(null)}
        />
      )}
    </div>
  );
}

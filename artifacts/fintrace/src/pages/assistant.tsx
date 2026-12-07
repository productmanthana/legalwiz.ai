import { useEffect, useRef, useState } from "react";
import { Link, Redirect, useLocation, useParams } from "wouter";
import { Send, Bot, Plus, History } from "lucide-react";
import { useListAssistantMessages, useAskAssistant, useListCases, useGetCase, getGetCaseQueryKey, getListAssistantMessagesQueryKey, type Case } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { LoadingRows, ErrorState, EmptyState, useInvalidate, Notice, PageHeader, nativeSelect } from "@/components/common";
import { fdatetime, human, errMsg } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { AssistantAnswer } from "@/components/assistant-answer";
import { LegalAgentStatus } from "@/components/legal-agent-status";
import { DraftPicker } from "@/components/draft-picker";

const PROMPTS = ["Show every debit and credit with Jayappa across all years.", "Which credits above ₹2 lakh are still unclassified?", "Summarise cash deposits by financial year.", "What explains the largest asset acquired in the check period?", "Which family members have no documented income?"];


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

function LanguageToggle({ value, onChange, onNew }: { value: string; onChange: (v: string) => void; onNew: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b">
      <label htmlFor="answer-language" className="text-[11px] text-muted-foreground">Answer language</label>
      <select id="answer-language" className={cn(nativeSelect, "w-52")} value={value} onChange={(e) => onChange(e.target.value)} data-testid="select-answer-language">
        {LANGS.map((l) => <option key={l.v} value={l.v}>{l.label}</option>)}
      </select>
      <span className="text-[11px] text-muted-foreground">New answers are written in this language; use Convert on an older answer to rewrite it.</span>
      <Button variant="outline" size="sm" className="ml-auto" onClick={onNew} data-testid="button-new-chat"><Plus /> New chat</Button>
    </div>
  );
}

function Body({ c }: { c: Case }) {
  const caseId = c.id;
  const q = useListAssistantMessages(caseId);
  const ask = useAskAssistant();
  const inv = useInvalidate(); const { toast } = useToast();
  const [msg, setMsg] = useState(""); const [pending, setPending] = useState<string | null>(null);
  const [lang, setLangState] = useState<string>(() => localStorage.getItem("assistant-lang") || "en");
  const setLang = (v: string) => { setLangState(v); localStorage.setItem("assistant-lang", v); };
  const resetKey = `assistant-reset-${caseId}`;
  const [resetAt, setResetAt] = useState<number>(() => Number(localStorage.getItem(resetKey) || 0));
  const newChat = () => { const now = Date.now(); setResetAt(now); localStorage.setItem(resetKey, String(now)); setMsg(""); };
  const all = q.data ?? [];
  const shown = resetAt ? all.filter((m) => new Date(m.createdAt).getTime() > resetAt) : all;
  const hidden = all.length - shown.length;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [q.data?.length, pending]);
  const send = (text: string) => {
    if (!text.trim()) return;
    setPending(text); setMsg("");
    ask.mutate({ caseId, data: { message: text, language: lang } }, {
      onSuccess: () => inv(getListAssistantMessagesQueryKey(caseId)).then(() => setPending(null)),
      onError: (e) => { setPending(null); setMsg(text); toast({ title: "Assistant failed", description: errMsg(e), variant: "destructive" }); },
    });
  };

  return (
    <div className="grid lg:grid-cols-[1fr_280px] gap-5">
      <div className="min-w-0 rounded-lg border bg-card shadow-xs flex flex-col h-[calc(100dvh-220px)] min-h-[460px]">
        <LanguageToggle value={lang} onChange={setLang} onNew={newChat} />
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {hidden > 0 && (
            <button type="button" onClick={() => { setResetAt(0); localStorage.removeItem(resetKey); }} className="mx-auto flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground" data-testid="button-show-earlier">
              <History className="h-3.5 w-3.5" /> {hidden} earlier message{hidden === 1 ? "" : "s"} in this case
            </button>
          )}
          {q.isLoading ? <LoadingRows /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !shown.length && !pending ? (
            <div className="h-full grid place-items-center text-center">
              <div><Bot className="h-8 w-8 mx-auto text-[hsl(var(--teal))]" /><div className="font-display text-xl mt-2">Ask about {c.subjectName ?? "this case"}</div><p className="text-sm text-muted-foreground max-w-md mt-1">Answers draw only on this case's records and cite them. Verify every answer against the source documents.</p>
                <div className="flex flex-wrap justify-center gap-2 mt-4 max-w-lg">{PROMPTS.map((p) => <button key={p} onClick={() => send(p)} className="text-xs rounded-full border px-3 py-1.5 hover:border-primary hover:text-primary" data-testid="button-prompt">{p}</button>)}</div></div>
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
                <div className="flex"><LegalAgentStatus /></div>
              </>}
            </>
          )}
          <div ref={end} />
        </div>
        <div className="border-t p-3 space-y-2">
          <DraftPicker onPick={setMsg} disabled={ask.isPending} />
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(msg); }}>
            <Textarea rows={2} className="resize-none" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Ask about transactions, assets, documents or legal references — or draft a paper"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(msg); } }} data-testid="input-assistant" />
            <Button type="submit" disabled={!msg.trim() || ask.isPending} className="self-end" data-testid="button-send"><Send /></Button>
          </form>
        </div>
      </div>
      <div className="space-y-3">
        <Notice tone="teal">The assistant only sees this case. It does not give legal advice and cannot decide whether income or assets are lawful.</Notice>
        <Notice>Pages from your documents that an answer relied on are shown below it. Click a page to enlarge it and check the figures.</Notice>
      </div>
    </div>
  );
}

/** Old case-tab URL — the assistant now has its own page. */
export function CaseAssistantRedirect() {
  const { caseId } = useParams<{ caseId: string }>();
  return <Redirect to={`/assistant/${caseId}`} replace />;
}

function CaseChat({ caseId }: { caseId: number }) {
  const q = useGetCase(caseId, { query: { queryKey: getGetCaseQueryKey(caseId) } });
  if (q.isLoading) return <LoadingRows />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return <Body key={caseId} c={q.data} />;
}

export default function Assistant() {
  const params = useParams<{ caseId?: string }>();
  const [, nav] = useLocation();
  const cases = useListCases();
  const caseId = Number(params.caseId) || cases.data?.[0]?.id;

  return (
    <div>
      <PageHeader eyebrow="AI" title="AI Assistant" description="Ask questions in plain language about a case's records. Precedents are searched live on Indian Kanoon."
        actions={!!cases.data?.length && (
          <select className={cn(nativeSelect, "min-w-64")} value={caseId ?? ""} onChange={(e) => nav(`/assistant/${e.target.value}`)} data-testid="select-assistant-case">
            {cases.data.map((x) => <option key={x.id} value={x.id}>{x.title}{x.subjectName ? ` — ${x.subjectName}` : ""}</option>)}
          </select>
        )} />
      {cases.isLoading ? <LoadingRows /> : cases.isError ? <ErrorState error={cases.error} onRetry={() => cases.refetch()} />
        : !caseId ? <EmptyState icon={<Bot className="h-6 w-6" />} title="No cases yet" body={<>Create a case and upload documents, then ask questions here. <Link href="/cases" className="underline">Go to cases</Link></>} />
        : <CaseChat caseId={caseId} />}
    </div>
  );
}

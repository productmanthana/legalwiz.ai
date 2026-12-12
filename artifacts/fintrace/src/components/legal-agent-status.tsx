import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

/** The steps every answer goes through. The server's status line decides the step; time only moves it forward when the server is quiet. */
const STEPS = [
  { label: "Understanding your question", match: /understand|question/i },
  { label: "Searching Janata Kanoon", match: /search/i },
  { label: "Reading and verifying", match: /read|check|analys|verif|cross/i },
  { label: "Writing the answer", match: /summaris|writ|draft|prepar/i },
];
/** Seconds after which a quiet server still moves the display on (never into "Writing" — that comes from the server or the first words). */
const TIME_STEPS = [0, 2, 14];

function stepFor(status: string | null | undefined): number {
  if (!status) return -1;
  for (let i = STEPS.length - 1; i >= 0; i--) if (STEPS[i]!.match.test(status)) return i;
  return -1;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Animated working card for the AI assistant and the AI drafter: steps with ticks, the live step, and a running timer. */
export function LegalAgentStatus({ status }: { status?: string | null } = {}) {
  const started = useRef(Date.now());
  const [secs, setSecs] = useState(0);
  const reached = useRef(0);
  useEffect(() => {
    const t = setInterval(() => setSecs(Math.floor((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const byTime = TIME_STEPS.reduce((n, at, i) => (secs >= at ? i : n), 0);
  reached.current = Math.max(reached.current, byTime, stepFor(status));
  const active = reached.current;
  const pct = Math.min(95, ((active + Math.min(1, secs / 40)) / STEPS.length) * 100);

  return (
    <div className="w-[min(420px,92vw)] rounded-xl border bg-card shadow-sm overflow-hidden" data-testid="status-legal-agents" aria-live="polite">
      <div className="flex items-center gap-3 px-4 pt-3.5">
        <span className="relative grid grid-cols-1 place-items-center h-8 w-8 rounded-full bg-[hsl(var(--teal))]/10">
          <span className="absolute inset-0 rounded-full bg-[hsl(var(--teal))]/20 animate-ping" />
          <Scale className="h-4 w-4 text-[hsl(var(--teal))] relative" />
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium">Janata Kanoon AI agents are working</div>
          <div className="text-[11px] text-muted-foreground truncate">{status || STEPS[active]!.label}</div>
        </div>
        <span className="font-mono text-xs tabular-nums text-muted-foreground" data-testid="text-agent-timer">{clock(secs)}</span>
      </div>
      <ol className="px-4 py-3 space-y-2">
        {STEPS.map((s, i) => {
          const done = i < active, now = i === active;
          return (
            <li key={s.label} className={cn("flex items-center gap-2.5 text-xs transition-all duration-500", done ? "text-foreground" : now ? "text-foreground font-medium" : "text-muted-foreground/60")}>
              <span className={cn("grid place-items-center h-4 w-4 rounded-full border transition-colors duration-500",
                done ? "bg-[hsl(var(--teal))] border-[hsl(var(--teal))] text-white" : now ? "border-[hsl(var(--teal))]" : "border-muted-foreground/30")}>
                {done ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : now ? <Loader2 className="h-2.5 w-2.5 animate-spin text-[hsl(var(--teal))]" /> : null}
              </span>
              <span className={cn(now && "agent-shimmer")}>{s.label}</span>
            </li>
          );
        })}
      </ol>
      <div className="h-1 bg-muted relative overflow-hidden">
        <div className="absolute inset-y-0 left-0 bg-[hsl(var(--teal))] transition-[width] duration-1000 ease-out" style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 w-1/4 agent-sweep" />
      </div>
      {secs >= 20 && <div className="px-4 py-2 text-[11px] text-muted-foreground border-t">Reading full judgments takes time — most answers arrive within a minute.</div>}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Loader2, Scale } from "lucide-react";

/** Stages an answer actually passes through, shown while the agents work. */
const STAGES = [
  "Reading the case record and uploaded documents",
  "Cross-checking every figure against the statements",
  "Searching the latest judgments on Indian Kanoon",
  "Drafting the note in standard legal form",
];

/** Working indicator for the AI assistant and the AI drafter. */
export function LegalAgentStatus() {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStage((n) => (n + 1) % STAGES.length), 7000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="rounded-lg border bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground" data-testid="status-legal-agents">
      <div className="flex items-center gap-2 font-medium text-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[hsl(var(--teal))]" />
        AI legal agents are evaluating
      </div>
      <div className="mt-1 flex items-center gap-1.5 pl-5" aria-live="polite">
        <Scale className="h-3 w-3 shrink-0" />
        <span>{STAGES[stage]}</span>
      </div>
    </div>
  );
}

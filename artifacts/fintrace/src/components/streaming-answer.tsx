import { Loader2 } from "lucide-react";
import { Markdown } from "@/components/markdown";
import { LegalAgentStatus } from "@/components/legal-agent-status";
import { streamingText } from "@/lib/stream";

/** An answer that is still being written: the text so far, with the current step underneath. */
export function StreamingAnswer({ text, status }: { text: string; status: string | null }) {
  if (!text) return <LegalAgentStatus status={status} />;
  return (
    <div className="max-w-[92%] min-w-0 rounded-lg px-4 py-3 bg-muted/50 border" data-testid="streaming-answer" aria-live="polite">
      <Markdown content={streamingText(text) + " ▍"} />
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin text-[hsl(var(--teal))]" />
        {status || "Writing the answer"}
      </div>
    </div>
  );
}

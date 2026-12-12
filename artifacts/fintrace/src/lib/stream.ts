export type StreamEvent =
  | { type: "status"; text: string }
  | { type: "reset" }
  | { type: "delta"; text: string }
  | { type: "done"; [key: string]: unknown }
  | { type: "error"; error: string };

/**
 * POSTs JSON and reads the newline-delimited JSON reply event by event, so the answer can be
 * shown while it is still being written. Resolves with the final "done" event.
 */
export async function postStream(url: string, body: unknown, onEvent: (e: StreamEvent) => void): Promise<Extract<StreamEvent, { type: "done" }>> {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? "The AI could not answer");
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let done: Extract<StreamEvent, { type: "done" }> | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    const e = JSON.parse(line) as StreamEvent;
    if (e.type === "error") throw new Error(e.error);
    if (e.type === "done") done = e;
    onEvent(e);
  };
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
    }
  }
  handle(buf + decoder.decode());
  if (!done) throw new Error("The answer was cut off. Please try again.");
  return done;
}

/** Hides statement-table placeholders that are filled in only when the answer is complete. */
export const streamingText = (t: string) => t.replace(/\[\[S\d+:[a-z]+\]\]/gi, "_(table being prepared…)_");

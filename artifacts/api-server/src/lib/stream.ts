import type { Response } from "express";

export type StreamEvent =
  | { type: "status"; text: string }
  | { type: "reset" }
  | { type: "delta"; text: string }
  | { type: "done"; [key: string]: unknown }
  | { type: "error"; error: string };

/**
 * Opens a newline-delimited JSON stream: one event per line, flushed as soon as it is written,
 * so the browser can show the answer while the model is still writing it.
 */
export function openNdjson(res: Response): (event: StreamEvent) => void {
  res.status(200);
  // Served as an event stream: the hosting proxy in production holds back other content types until
  // the reply is complete, which made the answer appear all at once. The lines are still plain JSON.
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.socket?.setNoDelay(true);
  res.flushHeaders();
  // A blank line of padding pushes past proxy buffer thresholds so the first status shows at once.
  res.write(" ".repeat(2048) + "\n");
  // A small line every 15 s keeps proxies from dropping the connection while the AI works silently.
  const ping = setInterval(() => {
    if (res.writableEnded || res.destroyed) clearInterval(ping);
    else res.write('{"type":"ping"}\n');
  }, 15_000);
  res.on("close", () => clearInterval(ping));
  res.on("finish", () => clearInterval(ping));
  return (event) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(JSON.stringify(event) + "\n");
  };
}

/**
 * Pulls one top-level string field (e.g. "answer") out of a JSON object while it is still being
 * written, and hands back the decoded text as it arrives.
 */
export class JsonFieldStreamer {
  private buf = "";
  private pos = -1; // index of the next unread character inside the string; -1 = not found yet
  private done = false;

  constructor(private readonly field: string, private readonly emit: (text: string) => void) {}

  push(chunk: string): void {
    if (this.done) return;
    this.buf += chunk;
    if (this.pos < 0) {
      const m = new RegExp(`"${this.field}"\\s*:\\s*"`).exec(this.buf);
      if (!m) return;
      this.pos = m.index + m[0].length;
    }
    let out = "";
    while (this.pos < this.buf.length) {
      const ch = this.buf[this.pos]!;
      if (ch === '"') {
        this.done = true;
        break;
      }
      if (ch !== "\\") {
        out += ch;
        this.pos++;
        continue;
      }
      const next = this.buf[this.pos + 1];
      if (next === undefined) break; // wait for the rest of the escape
      if (next === "u") {
        const hex = this.buf.slice(this.pos + 2, this.pos + 6);
        if (hex.length < 4) break;
        out += String.fromCharCode(parseInt(hex, 16));
        this.pos += 6;
        continue;
      }
      out += ({ n: "\n", t: "\t", r: "", b: "", f: "" } as Record<string, string>)[next] ?? next;
      this.pos += 2;
    }
    if (out) this.emit(out);
  }
}

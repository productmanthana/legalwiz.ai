import { useState, type ReactNode } from "react";
import { BookOpen, MessageSquare } from "lucide-react";
import { KanoonDocDialog, type KanoonDocRef } from "@/components/kanoon-doc-dialog";

const chip = "inline-flex items-center gap-1 rounded border bg-card px-1.5 py-0.5 text-[11px] font-medium text-[hsl(var(--teal))] hover:border-primary align-middle";

/**
 * A judgment copy in an answer: the copy itself (full text, court copy and PDF, in a popup) and an
 * Ask AI button that opens the same judgment straight into its chat.
 */
function JudgmentCopyLinks({ tid, label }: { tid: string; label: string }) {
  const [open, setOpen] = useState<{ chat: boolean } | null>(null);
  const doc: KanoonDocRef | null = open ? { tid, title: "Judgment", court: null, date: null, url: `https://indiankanoon.org/doc/${tid}/` } : null;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap align-middle">
      <button type="button" onClick={() => setOpen({ chat: false })} className={chip} data-testid="button-judgment-copy">
        <BookOpen className="h-3 w-3" />{label.replace(/\s*\(PDF\)\s*$/i, "")}
      </button>
      <button type="button" onClick={() => setOpen({ chat: true })} className={chip} data-testid="button-judgment-ask-ai">
        <MessageSquare className="h-3 w-3" />Ask AI
      </button>
      {doc && <KanoonDocDialog doc={doc} initialChat={open!.chat} onClose={() => setOpen(null)} />}
    </span>
  );
}

function inline(text: string): ReactNode[] {
  const parts = text.split(/(\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return parts.map((p, i) => {
    const link = p.match(/^\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]+)\)$/);
    // A judgment's own copy opens in the app, with its PDF and an Ask AI button.
    const judgment = link?.[2].match(/\/api\/legal-kanoon\/doc\/(\d+)\/pdf/);
    if (judgment) return <JudgmentCopyLinks key={i} tid={judgment[1]!} label={link![1]!} />;
    // Root-relative links (e.g. a judgment PDF) download in place instead of opening another screen.
    if (link && link[2].startsWith("/")) return <a key={i} href={link[2]} download className="text-[hsl(var(--teal))] underline underline-offset-2 hover:opacity-80 whitespace-nowrap">{link[1]}</a>;
    if (link) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="text-[hsl(var(--teal))] underline underline-offset-2 hover:opacity-80 whitespace-nowrap">{link[1]}</a>;
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.startsWith("`") && p.endsWith("`")) return <code key={i} className="num text-[12px] bg-muted px-1 rounded">{p.slice(1, -1)}</code>;
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
    return p;
  });
}

const tableCells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

function MdTable({ lines }: { lines: string[] }) {
  const rows = lines.filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l)).map(tableCells);
  const [head, ...body] = rows;
  const isNum = (c: string) => /^(Rs\.?\s*|₹\s*)?-?[\d,]+(\.\d+)?$/.test(c.replace(/\*\*/g, ""));
  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full text-xs">
        <thead className="bg-muted/60"><tr>{head?.map((c, i) => <th key={i} className="px-2 py-1.5 text-left font-semibold whitespace-nowrap">{inline(c)}</th>)}</tr></thead>
        <tbody>{body.map((r, ri) => <tr key={ri} className="border-t">{r.map((c, ci) => <td key={ci} className={isNum(c) ? "px-2 py-1 text-right num whitespace-nowrap" : "px-2 py-1"}>{inline(c)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** A boxed summary under a list item, styled like the judgment summary on the home-page feed. */
function NoteBox({ notes }: { notes: string[] }) {
  return (
    <div className="mt-1.5 mb-1 rounded-lg border border-[hsl(var(--teal)/0.35)] bg-[hsl(var(--teal)/0.06)] px-3 py-2 space-y-1 text-[13px] leading-snug text-foreground" data-testid="judgment-summary">
      {notes.filter((n) => n.trim()).map((n, i) => (
        <p key={i} className="text-foreground">{inline(n)}</p>
      ))}
    </div>
  );
}

export function Markdown({ content }: { content: string }) {
  const lines = content.split("\n");
  const out: ReactNode[] = [];
  let list: { ordered: boolean; items: { text: string; notes: string[] }[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    out.push(
      <Tag key={out.length} className={list.ordered ? "list-decimal pl-5 space-y-1" : "list-disc pl-5 space-y-1"}>
        {list.items.map((t, i) => (
          <li key={i}>
            {inline(t.text)}
            {t.notes.length > 0 && <NoteBox notes={t.notes} />}
          </li>
        ))}
      </Tag>,
    );
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    if (/^\s*\|/.test(line)) {
      flush();
      const block: string[] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) block.push(lines[i++]!);
      i--;
      out.push(<MdTable key={out.length} lines={block} />);
      continue;
    }
    // "  > ..." lines under a list item (e.g. a judgment's outcome, issue and holding) belong to that item.
    const note = line.match(/^\s*>\s?(.*)/);
    if (note) {
      const last = list?.items[list.items.length - 1];
      if (last) last.notes.push(note[1]!);
      else {
        const block: string[] = [];
        while (i < lines.length && /^\s*>/.test(lines[i]!)) block.push(lines[i++]!.replace(/^\s*>\s?/, ""));
        i--;
        out.push(<NoteBox key={out.length} notes={block} />);
      }
      continue;
    }
    const ul = line.match(/^\s*[-*]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (ul || ol) {
      const ordered = !!ol;
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push({ text: (ul ?? ol)![1]!, notes: [] });
      continue;
    }
    flush();
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) out.push(<div key={out.length} className="font-display text-[15px] font-medium mt-2">{inline(h[2])}</div>);
    else if (line.trim()) out.push(<p key={out.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="space-y-2 text-sm leading-relaxed">{out}</div>;
}

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Square, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SPEECH_LOCALE } from "@/lib/practice";
import { useToast } from "@/hooks/use-toast";

type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => Recognition) | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const chip = "inline-flex items-center gap-1 rounded-md border bg-card px-2 py-0.5 text-[11px] font-medium hover:border-primary hover:text-primary disabled:opacity-60";

const joinText = (a: string, b: string) => (a && b ? `${a.replace(/\s+$/, "")} ${b.trim()}` : a || b.trim());

/**
 * Speak instead of typing, with live text: words appear in the box while you speak and are
 * corrected as the browser firms them up. Keeps listening (restarting after pauses) until stopped.
 */
export function MicButton({ lang, value, onChange, disabled }: { lang: string; value: string; onChange: (text: string) => void; disabled?: boolean }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const base = useRef("");          // text in the box before this listening run, plus words already confirmed
  const latest = useRef(onChange);
  latest.current = onChange;
  const { toast } = useToast();
  const Ctor = typeof window !== "undefined" ? recognitionCtor() : null;
  useEffect(() => () => { wanted.current = false; rec.current?.abort(); }, []);
  if (!Ctor) return null;

  const listen = () => {
    const r = new Ctor();
    r.lang = SPEECH_LOCALE[lang] ?? "en-IN";
    r.continuous = true; r.interimResults = true;
    let confirmed = "";
    r.onresult = (e) => {
      let interim = "";
      confirmed = "";
      for (let i = 0; i < e.results.length; i++) {
        const t = e.results[i]![0].transcript;
        if (e.results[i]!.isFinal) confirmed = joinText(confirmed, t); else interim = joinText(interim, t);
      }
      latest.current(joinText(joinText(base.current, confirmed), interim));
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      wanted.current = false;
      toast({ title: "Microphone not available", description: e.error === "not-allowed" || e.error === "service-not-allowed" ? "Allow microphone access for this site in your browser settings." : "Speech could not be recognised. Please type instead.", variant: "destructive" });
    };
    r.onend = () => {
      base.current = joinText(base.current, confirmed);
      latest.current(base.current);
      // Browsers stop after a pause; carry on until the user taps stop.
      if (wanted.current) { try { listen(); return; } catch { /* fall through */ } }
      wanted.current = false; setOn(false);
    };
    rec.current = r;
    r.start();
  };

  const toggle = () => {
    if (on) { wanted.current = false; rec.current?.stop(); setOn(false); return; }
    base.current = value;
    wanted.current = true;
    try { listen(); setOn(true); } catch { wanted.current = false; setOn(false); }
  };
  return (
    <button type="button" onClick={toggle} disabled={disabled} title={on ? "Stop listening" : "Speak your question"} aria-label={on ? "Stop listening" : "Speak your question"}
      className={cn("inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2 transition-colors disabled:opacity-50", on ? "border-destructive bg-destructive/10 text-destructive" : "w-8 bg-card text-muted-foreground hover:text-foreground")}
      data-testid="button-voice-input">
      {on ? <><span className="h-2 w-2 rounded-full bg-destructive animate-pulse" /><span className="text-[11px] font-medium">Listening… tap to stop</span><MicOff className="h-4 w-4" /></> : <Mic className="h-4 w-4" />}
    </button>
  );
}

/** Plain text for reading aloud: drops markdown marks, links and tables. */
function speakable(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\|.*\|$/gm, "")
    .replace(/[#*_`>|]/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Reads an answer aloud with the browser's voice for the language (Indian voice when the device has one). */
export function ListenButton({ text, lang }: { text: string; lang: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => () => { if (on) window.speechSynthesis?.cancel(); }, [on]);
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const toggle = () => {
    const s = window.speechSynthesis;
    if (on) { s.cancel(); setOn(false); return; }
    s.cancel();
    // An answer still in English is read with an Indian English voice whatever language is selected.
    const indicScript = /[\u0900-\u0DFF\u0600-\u06FF]/.test(text);
    const locale = indicScript ? SPEECH_LOCALE[lang] ?? "en-IN" : "en-IN";
    const voice = s.getVoices().find((v) => v.lang === locale) ?? s.getVoices().find((v) => v.lang.startsWith(locale.slice(0, 2)));
    // Long answers are read in pieces: some browsers stop a single utterance after ~15 seconds.
    const parts = speakable(text).split(/(?<=[.!?।])\s+|\n/).reduce<string[]>((acc, p) => {
      const last = acc[acc.length - 1];
      if (last && last.length + p.length < 220) acc[acc.length - 1] = `${last} ${p}`; else if (p.trim()) acc.push(p);
      return acc;
    }, []);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = locale; if (voice) u.voice = voice;
      if (i === parts.length - 1) { u.onend = () => setOn(false); u.onerror = () => setOn(false); }
      s.speak(u);
    });
    setOn(true);
  };
  return (
    <button type="button" onClick={toggle} className={chip} data-testid="button-listen">
      {on ? <Square className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}{on ? "Stop" : "Listen"}
    </button>
  );
}

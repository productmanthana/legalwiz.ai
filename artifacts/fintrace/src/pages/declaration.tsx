import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileSignature, Loader2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/shell";
import { ErrorState, LoadingRows } from "@/components/common";
import { DECLARATION_KEY, declarationPdfUrl, getJson, useDeclaration } from "@/lib/declaration";
import { cn } from "@/lib/utils";

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " IST";

/** One-page declaration every user signs (tick + typed name) before using the workspace. */
export default function DeclarationPage() {
  const { data, isLoading, error, refetch } = useDeclaration();
  const qc = useQueryClient();
  const [, nav] = useLocation();
  const [agree, setAgree] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (data && !name) setName(data.name); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!data) return;
    setBusy(true); setErr(null);
    try {
      await getJson("declaration", { method: "POST", body: JSON.stringify({ agree, signedName: name, version: data.version }) });
      await qc.invalidateQueries({ queryKey: DECLARATION_KEY });
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  const signOut = async () => {
    await fetch(`${import.meta.env.BASE_URL}api/auth/sign-out`, { method: "POST", credentials: "include" }).catch(() => undefined);
    qc.clear();
    window.location.href = import.meta.env.BASE_URL;
  };

  const signed = data?.signed;
  // The intro on screen names whoever is typing, the way the signed copy will.
  const intro = data && !signed && name.trim() ? data.body.intro.replace(data.name, name.trim()) : data?.body.intro;

  return (
    <div className="min-h-[100dvh] bg-muted/40 grain">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between">
          <Logo />
          {!signed && <button onClick={signOut} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" data-testid="button-declaration-signout"><LogOut className="h-3.5 w-3.5" />Sign out</button>}
        </div>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold">{signed ? "Signed" : "One step before you begin"}</div>
            <h1 className="text-3xl font-medium mt-1">{signed ? "Your signed declaration" : "Read and sign the declaration"}</h1>
            {!signed && <p className="text-sm text-muted-foreground mt-1">Every user signs this once. A signed PDF copy is kept on record.</p>}
          </div>
          <a href={declarationPdfUrl(true)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3.5 py-2 text-sm hover:bg-muted" data-testid="link-declaration-pdf">
            <Download className="h-4 w-4" />{signed ? "Download signed PDF" : "Download PDF"}
          </a>
        </div>

        {isLoading && <div className="mt-6"><LoadingRows rows={10} /></div>}
        {error && <div className="mt-6"><ErrorState error={error} onRetry={() => refetch()} /></div>}

        {data && (
          <>
            {/* The A4 sheet */}
            <article className="mt-6 mx-auto bg-white text-neutral-900 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.35)] ring-1 ring-black/5 px-6 sm:px-14 py-10 font-serif" data-testid="sheet-declaration">
              <div className="font-sans text-[10px] font-bold tracking-[0.2em] text-[hsl(var(--teal))]">JanataKanoon.ai</div>
              <h2 className="text-center text-2xl font-bold mt-1">{data.body.title}</h2>
              <p className="mt-5 text-[15px] leading-relaxed text-justify">{intro}</p>
              <ol className="mt-3 space-y-2.5 text-[14.5px] leading-relaxed text-justify">
                {data.body.points.map((p, i) => <li key={p.head}><b>{i + 1}. {p.head}.</b> {p.text}</li>)}
              </ol>
              <p className="mt-4 italic text-[14.5px] leading-relaxed text-justify">{data.body.closing}</p>

              <div className="mt-6 border border-neutral-300 rounded p-4 font-sans">
                {signed ? (
                  <div data-testid="text-declaration-signed">
                    <div className="font-serif italic text-2xl text-[#13235a]">{signed.signedName}</div>
                    <div className="mt-2 text-sm text-neutral-600 space-y-0.5">
                      <div>Signed electronically on {fmt(signed.acceptedAt)}</div>
                      <div>Reference VG-DECL-{String(signed.id).padStart(6, "0")} · version {signed.version}</div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <label className={cn("flex items-start gap-3 rounded-md p-3 cursor-pointer border", agree ? "border-[hsl(var(--teal))] bg-[hsl(var(--teal)/0.06)]" : "border-neutral-200")}>
                      <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 h-4 w-4 accent-[hsl(var(--teal))]" data-testid="checkbox-declaration-agree" />
                      <span className="text-sm">I have read this declaration in full. I understand it, and I agree to be bound by it.</span>
                    </label>
                    <div>
                      <label htmlFor="sig" className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Type your full name as your signature</label>
                      <Input id="sig" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="mt-1.5 bg-white font-serif italic text-lg h-11" data-testid="input-declaration-name" />
                      <div className="text-[11px] text-neutral-500 mt-1">Signing as {data.email}. The date, time and your IP address are recorded on the signed copy.</div>
                    </div>
                    {err && <p className="text-sm text-destructive" data-testid="text-declaration-error">{err}</p>}
                    <Button onClick={submit} disabled={!agree || name.trim().length < 3 || busy} className="w-full h-11" data-testid="button-declaration-submit">
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}Sign and submit
                    </Button>
                  </div>
                )}
              </div>
            </article>

            {signed && (
              <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-lg border bg-card p-4">
                <div className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-5 w-5 text-[hsl(var(--teal))]" />Thank you. Your signed copy is saved.</div>
                <Button onClick={() => nav("/dashboard")} data-testid="button-declaration-continue">Continue to workspace</Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

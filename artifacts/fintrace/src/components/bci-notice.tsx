import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { Scale } from "lucide-react";

const KEY = "vg_bci_notice_v1";

/**
 * First-visit notice for public pages, as Indian legal websites show under Bar Council of India Rule 36:
 * the site informs, it does not advertise or solicit. Shown once per browser; never blocks search engines
 * (the page content is already rendered underneath).
 */
export function BciNotice() {
  const [open, setOpen] = useState(false);
  const [loc] = useLocation();
  useEffect(() => {
    try { if (!localStorage.getItem(KEY)) setOpen(true); } catch { /* storage blocked: skip */ }
  }, []);
  if (!open || loc.startsWith("/terms")) return null; // the full notice page itself is never covered
  const agree = () => { try { localStorage.setItem(KEY, new Date().toISOString()); } catch { /* ignore */ } setOpen(false); };
  return (
    <div className="fixed inset-0 z-50 grid grid-cols-1 place-items-center bg-black/50 backdrop-blur-sm p-4" role="dialog" aria-modal="true" aria-labelledby="bci-title" data-testid="dialog-bci-notice">
      <div className="w-full max-w-lg rounded-2xl bg-card shadow-2xl border overflow-hidden">
        <div className="bg-sidebar text-sidebar-foreground px-6 py-4 flex items-center gap-3">
          <Scale className="h-5 w-5 text-sidebar-primary" />
          <h2 id="bci-title" className="font-display text-xl text-white">Before you continue</h2>
        </div>
        <div className="px-6 py-5 text-sm leading-relaxed space-y-2.5 text-foreground/85 max-h-[60vh] overflow-y-auto">
          <p>The Bar Council of India does not permit advocates to solicit work or advertise. By clicking <strong>“I agree”</strong>, you confirm that:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>you are visiting janatakanoon.ai of your own accord to get information, and no one has solicited you;</li>
            <li>the content, AI answers, judgment summaries and podcasts here are for <strong>general information only</strong> and are not legal advice;</li>
            <li>using this website does not create an advocate–client relationship;</li>
            <li>AI output can be wrong — always verify with the official judgment or an advocate before acting.</li>
          </ul>
          <p className="text-muted-foreground text-xs">Read the full <Link href="/terms" onClick={agree} className="underline">disclaimer, terms and privacy notice</Link>.</p>
        </div>
        <div className="px-6 pb-5 flex justify-end">
          <button onClick={agree} className="rounded-md bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold" data-testid="button-bci-agree" autoFocus>I agree</button>
        </div>
      </div>
    </div>
  );
}

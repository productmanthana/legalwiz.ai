import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/shell";
import { BciNotice } from "@/components/bci-notice";

/** Header and footer shared by the public pages (home, podcasts, security). */
export function PublicHeader({ children }: { children?: ReactNode }) {
  const [loc] = useLocation();
  // No re-ask on mount: the page above already asked; a second ask after a 401 flips the page back to "loading" and loops.
  const { data: me } = useGetMe({ query: { retry: false, retryOnMount: false, refetchOnMount: false } });
  const nav = (href: string, label: string, id: string) => (
    <Link href={href} className={cn("hidden sm:inline px-3 py-1.5 rounded-md hover:text-foreground", loc.startsWith(href) ? "text-foreground font-medium" : "text-muted-foreground")} data-testid={`link-${id}`}>{label}</Link>
  );
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur border-b">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-2">
        <Link href="/" aria-label="JanataKanoon.ai home"><Logo /></Link>
        <div className="flex items-center gap-1 text-[13px] sm:text-sm whitespace-nowrap">
          {children}
          <Link href="/" className="hidden sm:inline px-3 py-1.5 rounded-md text-muted-foreground hover:text-foreground" data-testid="link-nav-news">News</Link>
          {nav("/about", "Features", "nav-features")}
          <Link href="/podcasts" className={cn("hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:text-foreground podcast-pulse", loc.startsWith("/podcasts") ? "text-foreground font-medium" : "text-muted-foreground")} data-testid="link-nav-podcasts">
            Podcasts<span className="rounded-full bg-[hsl(var(--teal))] px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-white">New</span>
          </Link>
          {nav("/security", "Security", "nav-security")}
          {me ? (
            <Link href="/dashboard" className="px-3.5 py-1.5 rounded-md bg-primary text-primary-foreground" data-testid="link-dashboard">Open my workspace</Link>
          ) : (
            <>
              <Link href="/sign-in" className="px-2 sm:px-3 py-1.5 rounded-md hover:bg-muted" data-testid="link-signin">Sign in</Link>
              <Link href="/sign-up" className="px-2.5 sm:px-3.5 py-1.5 rounded-md bg-primary text-primary-foreground" data-testid="link-signup"><span className="hidden min-[360px]:inline">Create account</span><span className="min-[360px]:hidden">Sign up</span></Link>
            </>
          )}
        </div>
      </div>
      {/* Phones: the header links above are hidden, so the main public pages get their own row. */}
      <nav className="sm:hidden border-t px-4 h-10 flex items-center gap-4 text-[13px] overflow-x-auto whitespace-nowrap" aria-label="Main">
        <Link href="/" className={loc === "/" ? "text-foreground font-medium" : "text-muted-foreground"}>News</Link>
        <Link href="/about" className={loc.startsWith("/about") ? "text-foreground font-medium" : "text-muted-foreground"}>Features</Link>
        <Link href="/podcasts" className={cn("inline-flex items-center gap-1.5", loc.startsWith("/podcasts") ? "text-foreground font-medium" : "text-muted-foreground")} data-testid="link-mnav-podcasts">
          Podcasts<span className="rounded-full bg-[hsl(var(--teal))] px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-white">New</span>
        </Link>
        <Link href="/security" className={loc.startsWith("/security") ? "text-foreground font-medium" : "text-muted-foreground"}>Security</Link>
        <Link href="/terms" className={loc.startsWith("/terms") ? "text-foreground font-medium" : "text-muted-foreground"}>Disclaimer</Link>
      </nav>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t">
      <BciNotice />
      <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col md:flex-row gap-3 justify-between text-xs text-muted-foreground">
        <Logo />
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/" className="hover:text-foreground">Janata Kanoon News</Link>
          <Link href="/about" className="hover:text-foreground">Features</Link>
          <Link href="/podcasts" className="hover:text-foreground">Podcasts</Link>
          <Link href="/security" className="hover:text-foreground" data-testid="link-footer-security">How we protect your data</Link>
          <a href={`${import.meta.env.BASE_URL}terms#disclaimer`} className="hover:text-foreground" data-testid="link-footer-disclaimer">Disclaimer</a>
          <a href={`${import.meta.env.BASE_URL}terms#terms`} className="hover:text-foreground">Terms</a>
          <a href={`${import.meta.env.BASE_URL}terms#privacy`} className="hover:text-foreground">Privacy</a>
          <a href={`${import.meta.env.BASE_URL}terms#grievance`} className="hover:text-foreground" data-testid="link-footer-grievance">Grievance Officer</a>
        </div>
        <span className="md:max-w-md">For information only — not legal advice, and not an advertisement or solicitation under Bar Council of India rules. Reports generated here are working papers, not official court filings.</span>
      </div>
    </footer>
  );
}

export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-background grain text-foreground flex flex-col">
      <PublicHeader />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

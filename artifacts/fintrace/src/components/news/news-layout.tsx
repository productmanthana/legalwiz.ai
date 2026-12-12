import "@workspace/vakilgenius-news/scoped.css";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowUpRight, Search } from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";
import { Button } from "@workspace/vakilgenius-news/components/ui/button";
import { Input } from "@workspace/vakilgenius-news/components/ui/input";
import { Separator } from "@workspace/vakilgenius-news/components/ui/separator";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@workspace/vakilgenius-news/components/ui/dialog";
import { cn } from "@workspace/vakilgenius-news/lib/utils";
import { BciNotice } from "@/components/bci-notice";

export const NEWS_NAV: { label: string; href: string }[] = [
  { label: "Top Stories", href: "/" },
  { label: "Supreme Court", href: "/news/court/supreme-court" },
  { label: "High Courts", href: "/news/court/high-courts" },
  { label: "Criminal", href: "/news/topic/Criminal" },
  { label: "Tax", href: "/news/topic/Tax" },
  { label: "Property", href: "/news/topic/Property" },
  { label: "Family", href: "/news/topic/Family" },
  { label: "Service", href: "/news/topic/Service" },
  { label: "Consumer", href: "/news/topic/Consumer" },
  { label: "Law Firms", href: "/news/law-firms" },
];

/** The rest of the site, so visitors on the news pages can still reach it. */
const SITE_LINKS: { label: string; href: string }[] = [
  { label: "Features", href: "/about" },
  { label: "Podcasts", href: "/podcasts" },
  { label: "Security", href: "/security" },
];

/** Public pages must not re-ask /me on mount, or signed-out visitors loop on the 401. */
export function useNewsMe() {
  const { data } = useGetMe({ query: { retry: false, retryOnMount: false, refetchOnMount: false } });
  return data ?? null;
}

export function useNewsTitle(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) {
      let m = document.querySelector('meta[name="description"]');
      if (!m) {
        m = document.createElement("meta");
        m.setAttribute("name", "description");
        document.head.appendChild(m);
      }
      m.setAttribute("content", description);
    }
  }, [title, description]);
}

export function NewsMark() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
      <svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M5 7h15M5 12h10M5 17h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="18" cy="18" r="5" stroke="currentColor" strokeWidth="2" /><path d="m22 22 3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
    </span>
  );
}

function Wordmark({ small = false }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <NewsMark />
      <span className={cn("font-semibold tracking-tight", small ? "text-xl" : "text-xl sm:text-2xl")}>
        Janata Kanoon <span className={cn("font-serif font-normal text-primary", small ? "text-2xl" : "text-2xl sm:text-3xl")}>News</span>
      </span>
    </span>
  );
}

export const today = () => new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function NewsLayout({ children }: { children: ReactNode }) {
  const [loc, navigate] = useLocation();
  const me = useNewsMe();
  const [searchOpen, setSearchOpen] = useState(false);
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setSearchOpen(false);
    navigate(`/news/search?q=${encodeURIComponent(q.trim())}`);
  };
  const active = (href: string) => (href === "/" ? loc === "/" || loc === "/news" : loc.startsWith(href));

  return (
    <div className="vg-news min-h-dvh">
      <div className="border-b bg-muted/40 px-4 sm:px-5 md:px-12">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 py-2 text-xs text-muted-foreground">
          <span>{today()}</span>
          <span className="hidden md:block">Indian law. Clearly reported.</span>
          <Link href="/about" className="text-primary">JanataKanoon.ai features <span aria-hidden="true">↗</span></Link>
        </div>
      </div>
      <header className="px-4 sm:px-5 md:px-12">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 py-3 md:py-4">
          <Link href="/" aria-label="Janata Kanoon News home" data-testid="link-news-home"><Wordmark /></Link>
          <div className="flex items-center gap-1 sm:gap-2 md:gap-4">
            <nav aria-label="Janata Kanoon" className="hidden items-center gap-1 xl:flex">
              {SITE_LINKS.map((l) => (
                <Button key={l.href} asChild variant="ghost" className="text-muted-foreground"><Link href={l.href} data-testid={`link-site-${l.label.toLowerCase()}`}>{l.label}</Link></Button>
              ))}
            </nav>
            <Separator orientation="vertical" className="hidden h-6 xl:block" />
            <Button variant="ghost" size="icon" aria-label="Search news" onClick={() => setSearchOpen(true)} data-testid="button-news-search"><Search /></Button>
            <Separator orientation="vertical" className="hidden h-6 md:block" />
            {me ? (
              <Button asChild><Link href="/dashboard">Open my workspace <ArrowUpRight /></Link></Button>
            ) : (
              <>
                <Button asChild variant="ghost" className="hidden sm:inline-flex"><Link href="/sign-in" data-testid="link-news-signin">Sign in</Link></Button>
                <Button asChild><Link href="/sign-up" data-testid="link-news-signup"><span className="hidden min-[400px]:inline">Try Janata Kanoon free</span><span className="min-[400px]:hidden">Try free</span> <ArrowUpRight /></Link></Button>
              </>
            )}
          </div>
        </div>
        <nav aria-label="Janata Kanoon" className="mx-auto -mt-2 mb-3 flex max-w-7xl gap-5 overflow-x-auto text-sm xl:hidden">
          {SITE_LINKS.map((l) => <Link key={l.href} href={l.href} className="shrink-0 text-muted-foreground hover:text-primary">{l.label}</Link>)}
        </nav>
        <nav aria-label="News sections" className="mx-auto flex max-w-7xl gap-6 overflow-x-auto border-y py-3 text-sm font-medium lg:justify-center xl:gap-8">
          {NEWS_NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("shrink-0 hover:text-primary", active(n.href) ? "text-primary" : "text-muted-foreground")}>{n.label}</Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-5 md:px-12">{children}</main>

      <footer className="border-t bg-muted/40">
        <BciNotice />
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-5 md:px-12">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <Link href="/"><Wordmark small /></Link>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
              <Link href="/about" className="hover:text-foreground">Features</Link>
              <Link href="/podcasts" className="hover:text-foreground">Podcasts</Link>
              <a href={`${import.meta.env.BASE_URL}terms#disclaimer`} className="hover:text-foreground">Disclaimer</a>
              <a href={`${import.meta.env.BASE_URL}terms#privacy`} className="hover:text-foreground">Privacy</a>
              <a href={`${import.meta.env.BASE_URL}terms#grievance`} className="hover:text-foreground">Grievance Officer</a>
            </div>
          </div>
          <Separator className="my-7" />
          <p className="text-xs leading-relaxed text-muted-foreground">Reports are written from official judgments published on Indian Kanoon, using only what the judgment says. Each report links to the full judgment. For information only, not legal advice.</p>
          <div className="mt-3 flex flex-wrap justify-between gap-3 text-xs text-muted-foreground">
            <span>© {new Date().getFullYear()} Janata Kanoon. All rights reserved.</span>
            <span>Indian law. Clearly reported.</span>
          </div>
        </div>
      </footer>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="vg-news max-w-2xl">
          <DialogHeader>
            <DialogTitle>Search legal news</DialogTitle>
            <DialogDescription>Find reports by court, topic or provision.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex gap-2">
            <Input autoFocus aria-label="Search judgments, courts and sections" placeholder="e.g. bail, S. 138 NI Act, Karnataka…" value={q} onChange={(e) => setQ(e.target.value)} data-testid="input-news-search" />
            <Button type="submit">Search</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

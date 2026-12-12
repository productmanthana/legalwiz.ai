import { useEffect } from "react";
import { Link } from "wouter";
import { useListPodcasts } from "@workspace/api-client-react";
import { Cover, Counts } from "@/pages/podcasts";
import {
  ArrowRight, Scale, Sparkles, FileText, Search, Gavel, Landmark, MapPin,
  ShieldCheck, Fingerprint, CalendarClock, Users, Library, PenLine, BadgeCheck,
  Layers, Building2, BrainCircuit, ChevronRight, Database, Mic, Play,
} from "lucide-react";
import { CountUp } from "@/components/animated-stat";
import { LatestFeed } from "@/components/latest-feed";
import { PublicHeader, PublicFooter } from "@/components/public-layout";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const stats = [
  { value: 1.8, decimals: 1, suffix: " Bn+", icon: Database, l: "case records, orders & hearings" },
  { value: 5.2, decimals: 1, suffix: " Cr+", icon: FileText, l: "live matters indexed" },
  { value: 25, decimals: 0, suffix: "", icon: Landmark, l: "High Courts · 1 Supreme Court" },
  { value: 700, decimals: 0, suffix: "+", icon: Building2, l: "district & taluka court complexes" },
];

const agents = [
  { icon: Search, t: "Research Agent", d: "Reads Indian Kanoon, statutes and reported judgments, then returns the exact passage, court, year and citation — never a paraphrase dressed up as authority." },
  { icon: PenLine, t: "Drafting Agent", d: "Builds petitions, notices, replies and statements in standard Indian chamber format — numbered paragraphs, prayer, verification, place and date." },
  { icon: BrainCircuit, t: "Case Analyst", d: "Reads the file end to end, reconstructs the timeline, surfaces contradictions and names what is missing before the other side does." },
  { icon: BadgeCheck, t: "Citation Verifier", d: "Checks every authority against the source. Verified, Unverified or Disputed — an unverified cite is never shown as settled law." },
  { icon: CalendarClock, t: "Deadline Agent", d: "Tracks listings, limitation dates and compliance clocks across matters, and raises the flag while there is still time to act." },
];

const modules = [
  { icon: Search, t: "Unified case search", d: "One query across every court and tribunal, newest first." },
  { icon: MapPin, t: "Court coverage map", d: "From the Supreme Court to taluka courts and specialised tribunals." },
  { icon: Library, t: "Legal research library", d: "Precedents, statutes and commentary with permanent document storage." },
  { icon: FileText, t: "Document vault & OCR", d: "Upload, index and search scanned filings and evidence bundles." },
  { icon: PenLine, t: "AI drafting studio", d: "Drafts in Indian chamber format, ready for a person to approve." },
  { icon: CalendarClock, t: "Hearing & deadline calendar", d: "Every listing, limitation and filing date in one place." },
  { icon: Layers, t: "Investigation workspace", d: "Ledgers, reconciliation and analysis for financial and vigilance matters." },
  { icon: Users, t: "Teams & audit trail", d: "Roles, sharing and an append-only history of every change." },
];

const courts = [
  { icon: Landmark, t: "Supreme Court of India", d: "Constitution Bench to miscellaneous matters" },
  { icon: Gavel, t: "25 High Courts", d: "Every State and Union Territory" },
  { icon: Building2, t: "District & taluka courts", d: "Civil, criminal, family and commercial" },
  { icon: Scale, t: "Tribunals", d: "NCLT, NCLAT, ITAT, CAT and more" },
  { icon: ShieldCheck, t: "Lokayukta & vigilance", d: "DA enquiries and anti-corruption matters" },
  { icon: FileText, t: "Income Tax & regulatory", d: "Scrutiny, assessment and appeals" },
];

/** Latest podcast episodes, placed right under the hero so visitors see them first. Hidden until an episode is published. */
function PodcastTeaser() {
  const { data } = useListPodcasts();
  const eps = (data ?? []).slice(0, 3);
  if (!eps.length) return null;
  const [lead, ...rest] = eps;
  return (
    <section className="max-w-6xl mx-auto px-6 pb-14" data-testid="section-podcast-teaser">
      <div className="podcast-breathe rounded-2xl bg-sidebar text-sidebar-foreground p-6 md:p-8 grid grid-cols-1 md:grid-cols-[1.1fr_1fr] gap-6 md:gap-8 items-center">
        <Link href={`/podcasts/${lead!.slug}`} className="block group" data-testid="link-teaser-lead"><Cover e={lead!} className="ring-1 ring-white/10 group-hover:ring-[hsl(var(--teal))] transition" /></Link>
        <div>
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-sidebar-primary"><Mic className="h-3.5 w-3.5" />Janata Kanoon podcast · latest episode</div>
          <Link href={`/podcasts/${lead!.slug}`} className="block font-display text-2xl md:text-3xl text-white mt-2 hover:underline">{lead!.title}</Link>
          {lead!.question && <p className="mt-3 text-sm text-sidebar-foreground/80"><span className="font-semibold text-sidebar-primary">Question of the episode: </span>{lead!.question}</p>}
          <Counts e={lead!} className="mt-3 !text-sidebar-foreground/70" />
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href={`/podcasts/${lead!.slug}`} className="inline-flex items-center gap-2 rounded-md bg-primary-foreground text-primary px-4 py-2 text-sm font-semibold" data-testid="button-teaser-play" style={{ animation: "podcast-pulse 1.8s ease-in-out infinite" }}><Play className="h-4 w-4 fill-current" />Play now</Link>
            <Link href="/podcasts" className="inline-flex items-center gap-1 rounded-md border border-white/20 px-4 py-2 text-sm text-white hover:bg-white/10">All episodes <ChevronRight className="h-4 w-4" /></Link>
          </div>
          {rest.length > 0 && (
            <ul className="mt-5 space-y-1.5 border-t border-white/10 pt-4 text-sm">
              {rest.map((e) => <li key={e.id}><Link href={`/podcasts/${e.slug}`} className="text-sidebar-foreground/85 hover:text-white">▸ {e.title}</Link></li>)}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Landing() {
  // Coming from another page's "Agents / Modules / Coverage" link: scroll to that section once it is drawn.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 50);
  }, []);
  return (
    <div className="min-h-[100dvh] bg-background grain text-foreground">
      <PublicHeader />

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-16 grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-12 items-center">
        <div className="rise">
          <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold bg-card">
            <Sparkles className="h-3.5 w-3.5" /> Live across every Indian court
          </div>
          <h1 className="mt-5 text-[44px] md:text-[62px] leading-[1.02] font-medium tracking-tight">
            Every court.<br />Every case.<br /><span className="italic text-[hsl(var(--teal))]">One intelligence.</span>
          </h1>
          <p className="mt-6 text-[17px] text-muted-foreground max-w-xl leading-relaxed">
            JanataKanoon.ai connects billions of case records across the Supreme Court, 25 High Courts, district and taluka
            courts, tribunals and investigation agencies — with AI agents that research, draft, verify and track, so no
            matter is ever handled blind.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold" data-testid="button-hero-signup">Enter the grid <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/sign-in" className="inline-flex items-center gap-2 rounded-md border bg-card px-5 py-2.5 text-sm" data-testid="button-hero-signin">I already have an account</Link>
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[hsl(var(--teal))]" /> AI assists, people decide</span>
            <span className="inline-flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5 text-[hsl(var(--teal))]" /> Every citation verified</span>
            <span className="inline-flex items-center gap-1.5"><Fingerprint className="h-3.5 w-3.5 text-[hsl(var(--teal))]" /> Sources preserved</span>
          </div>
        </div>

        <LatestFeed />
      </section>

      <PodcastTeaser />

      {/* Stats band */}
      <section className="border-y bg-gradient-to-b from-card to-background">
        <div className="max-w-6xl mx-auto px-6 py-10 grid grid-cols-2 md:grid-cols-4 gap-3">
          {stats.map((s) => (
            <div key={s.l} className="group relative overflow-hidden rounded-xl border bg-card p-5 shadow-xs transition-colors hover:border-[hsl(var(--teal)/0.4)]">
              <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-[hsl(var(--teal)/0.08)] blur-xl transition-colors group-hover:bg-[hsl(var(--teal)/0.16)]" aria-hidden />
              <span className="relative grid grid-cols-1 h-8 w-8 place-items-center rounded-md bg-[hsl(var(--teal)/0.1)] text-[hsl(var(--teal))]">
                <s.icon className="h-4 w-4" />
              </span>
              <div className="relative num mt-3 text-3xl md:text-[34px] leading-none bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--teal))] bg-clip-text text-transparent">
                <CountUp value={s.value} decimals={s.decimals} suffix={s.suffix} />
              </div>
              <div className="relative text-xs text-muted-foreground mt-1.5 leading-snug">{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Agents */}
      <section id="agents" className="max-w-6xl mx-auto px-6 py-20">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold">35+ AI agents</div>
            <h2 className="text-3xl md:text-4xl font-medium mt-2 max-w-2xl">A bench of AI agents working every matter.</h2>
          </div>
          <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">Each agent has one job and shows its working. Output stays an AI suggestion until a person approves it.</p>
        </div>
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-px bg-border rounded-lg overflow-hidden border">
          {agents.map((a) => (
            <div key={a.t} className="bg-card p-6">
              <div className="flex items-center gap-2">
                <span className="grid grid-cols-1 place-items-center h-8 w-8 rounded-md bg-[hsl(var(--teal)/0.1)] text-[hsl(var(--teal))]"><a.icon className="h-4 w-4" /></span>
                <div className="font-semibold">{a.t}</div>
              </div>
              <p className="text-sm text-muted-foreground mt-3 leading-relaxed">{a.d}</p>
            </div>
          ))}
          <div className="bg-sidebar text-sidebar-foreground p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-sidebar-primary" /><div className="font-semibold text-white">Orchestrated</div></div>
              <p className="text-sm mt-3 text-sidebar-foreground/70 leading-relaxed">Agents hand off to one another — research feeds drafting, drafting feeds verification — with one visible progress trail.</p>
            </div>
            <Link href="/sign-up" className="mt-4 inline-flex items-center gap-1.5 text-sm text-sidebar-primary">See it work <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
        </div>
      </section>

      {/* Modules */}
      <section id="modules" className="border-y bg-card">
        <div className="max-w-6xl mx-auto px-6 py-20">
          <div className="text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold">Modules</div>
          <h2 className="text-3xl md:text-4xl font-medium mt-2 max-w-2xl">One platform, the whole practice.</h2>
          <p className="text-sm text-muted-foreground mt-3 max-w-xl leading-relaxed">Search, research, draft, file, track and collaborate — without stitching together a dozen tools.</p>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {modules.map((m) => (
              <div key={m.t} className="rounded-lg border bg-background p-5 shadow-xs">
                <m.icon className="h-5 w-5 text-[hsl(var(--teal))]" />
                <div className="font-semibold mt-3">{m.t}</div>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{m.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Court coverage */}
      <section id="courts" className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr] gap-10">
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold">Coverage</div>
            <h2 className="text-3xl md:text-4xl font-medium mt-2">Every forum that matters in India.</h2>
            <p className="text-sm text-muted-foreground mt-4 leading-relaxed">
              From the Supreme Court to a taluka magistrate's list, from a High Court writ to an ITAT appeal — the grid
              is built to reach every Indian forum, and to grow as records do.
            </p>
            <div className="mt-6 rounded-lg border bg-card p-4">
              <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground font-semibold">Indexed today</div>
              <div className="num text-3xl text-foreground mt-1">1.8 Bn+</div>
              <div className="text-xs text-muted-foreground mt-1">records, orders, hearings and documents</div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {courts.map((c) => (
              <div key={c.t} className="flex gap-3 rounded-lg border bg-card p-4">
                <c.icon className="h-5 w-5 text-[hsl(var(--teal))] shrink-0" />
                <div>
                  <div className="font-semibold text-sm">{c.t}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{c.d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="bg-sidebar text-sidebar-foreground">
        <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { i: Fingerprint, t: "Originals preserved", d: "Imported values stay visible beside every edit. Documents carry a SHA-256 fingerprint." },
            { i: Scale, t: "Law, labelled honestly", d: "Every judgment and provision carries a Verified, Unverified or Disputed badge. Unverified is never presented as authority." },
            { i: Users, t: "People stay in charge", d: "Assistant output is marked AI suggestion until a person approves it. Nothing is filed on its own." },
          ].map((x) => (
            <div key={x.t}>
              <x.i className="h-5 w-5 text-sidebar-primary" />
              <div className="font-display text-xl text-white mt-3">{x.t}</div>
              <p className="text-sm mt-2 text-sidebar-foreground/70 leading-relaxed">{x.d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-6 py-20 text-center">
        <h2 className="text-4xl font-medium">Start with one matter.</h2>
        <p className="text-muted-foreground mt-3">Bring a case, a file or a question. The grid meets you where you are.</p>
        <div className="mt-7 flex justify-center gap-3">
          <Link href="/sign-up" className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold" data-testid="button-cta-signup">Create account <ArrowRight className="h-4 w-4" /></Link>
          <Link href="/sign-in" className="inline-flex items-center gap-2 rounded-md border bg-card px-5 py-2.5 text-sm" data-testid="button-cta-signin">Sign in <ChevronRight className="h-4 w-4" /></Link>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}

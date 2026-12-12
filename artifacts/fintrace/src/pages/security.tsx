import { useState } from "react";
import { Link } from "wouter";
import {
  Lock, KeyRound, Fingerprint, ShieldCheck, Building2, History, FileLock2, Cookie, Gauge, ServerCog, Bot, UserCheck,
  Laptop, LogOut, Loader2, CheckCircle2, XCircle, Globe,
} from "lucide-react";
import {
  useGetMe, useListMySessions, useSignOutOtherSessions, useDeleteMySession, useChangeMyPassword, useListMySignInActivity,
  getListMySessionsQueryKey,
} from "@workspace/api-client-react";
import { PublicPage } from "@/components/public-layout";
import { AppShell } from "@/components/shell";
import { PageHeader, Panel, Field, LoadingRows, ErrorState, ConfirmButton, Tag, useInvalidate } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { errMsg, fdatetime } from "@/lib/format";
import { useSeo } from "@/lib/seo";

const protections = [
  { icon: Lock, t: "Encrypted on the way", d: "Every page and file travels over HTTPS (TLS). Browsers are told to always use the secure connection (HSTS)." },
  { icon: ServerCog, t: "Encrypted where it is kept", d: "Your records sit in a managed PostgreSQL database and your files in Google Cloud storage, both encrypted at rest by the provider." },
  { icon: KeyRound, t: "Passwords are never stored", d: "We keep only a one-way scrypt hash with a unique salt. Nobody — including us — can read your password back." },
  { icon: Cookie, t: "Sign-in cookie that scripts cannot read", d: "Your session cookie is HttpOnly, Secure and SameSite. We store only a SHA-256 fingerprint of it, so a database copy cannot be used to sign in as you." },
  { icon: Gauge, t: "Password-guessing is blocked", d: "After 8 wrong passwords in 15 minutes an account is locked for 15 minutes, and each connection is limited too." },
  { icon: Building2, t: "Every firm is walled off", d: "A case opens only for its owner, people it is shared with by email, and the owner's firm admin. Other firms cannot see it." },
  { icon: FileLock2, t: "Files are private", d: "Uploaded documents are not public links. Each download checks that you have access to that case first." },
  { icon: Fingerprint, t: "Tamper evidence", d: "Every document gets a SHA-256 fingerprint at upload, and imported figures are kept beside any correction." },
  { icon: History, t: "Append-only audit trail", d: "Sign-ins, shares, edits, deletions and admin actions are written to a history log that cannot be edited from the app." },
  { icon: ShieldCheck, t: "Separate search space per case", d: "Document search indexes each case in its own space, so search results never mix one case with another." },
  { icon: Globe, t: "Browser protection headers", d: "Pages are protected against framing (clickjacking), content-type tricks and leaking addresses to other sites." },
  { icon: UserCheck, t: "You control your devices", d: "See every device signed in to your account, sign one out, or sign out everywhere else. Changing your password signs out other devices." },
];

function Explainer() {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {protections.map((p) => (
          <div key={p.t} className="rounded-xl border bg-card p-5" data-testid={`security-item-${p.t.split(" ")[0]!.toLowerCase()}`}>
            <div className="flex items-center gap-2">
              <p.icon className="h-5 w-5 text-sidebar-primary" />
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold"><CheckCircle2 className="h-3 w-3" />Active</span>
            </div>
            <div className="font-medium mt-3">{p.t}</div>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{p.d}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-center gap-2 font-medium"><Bot className="h-5 w-5 text-sidebar-primary" />How AI sees your data</div>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">When you ask the assistant a question or a scanned statement is read, the relevant text or page image is sent to the AI service (OpenAI or Google Gemini, through Replit) to produce the answer. It is used to answer that request. AI output is marked as a suggestion until a person approves it.</p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <div className="flex items-center gap-2 font-medium"><ShieldCheck className="h-5 w-5 text-sidebar-primary" />Good habits on your side</div>
          <ul className="text-sm text-muted-foreground mt-2 space-y-1.5 list-disc pl-5">
            <li>Use a long password you do not use anywhere else.</li>
            <li>Sign out on shared or office computers.</li>
            <li>Share a case only with the exact email of the person who needs it.</li>
            <li>Check your signed-in devices on this page (after signing in) and sign out anything you do not recognise.</li>
          </ul>
        </div>
      </div>
    </>
  );
}

function device(s: { device: string; ipPrefix: string | null }) {
  return `${s.device}${s.ipPrefix ? ` · ${s.ipPrefix}` : ""}`;
}

function MySecurity() {
  const { toast } = useToast(); const inv = useInvalidate();
  const sessions = useListMySessions({ query: { queryKey: getListMySessionsQueryKey() } });
  const activity = useListMySignInActivity();
  const others = useSignOutOtherSessions(); const one = useDeleteMySession(); const pw = useChangeMyPassword();
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const refresh = () => inv(getListMySessionsQueryKey());
  const change = () => {
    if (f.next.length < 8) { toast({ title: "The new password needs at least 8 characters", variant: "destructive" }); return; }
    if (f.next !== f.again) { toast({ title: "The two new passwords do not match", variant: "destructive" }); return; }
    pw.mutate({ data: { currentPassword: f.current, newPassword: f.next } }, {
      onSuccess: () => { setF({ current: "", next: "", again: "" }); refresh(); toast({ title: "Password changed", description: "Your other devices have been signed out." }); },
      onError: (e) => toast({ title: "Password not changed", description: errMsg(e), variant: "destructive" }),
    });
  };
  const otherCount = (sessions.data ?? []).filter((s) => !s.current).length;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-5 mb-8">
      <Panel title="Signed-in devices" description="Every browser or phone where your account is open right now."
        actions={otherCount > 0 && (
          <ConfirmButton trigger={<Button size="sm" variant="outline" data-testid="button-signout-others"><LogOut className="h-4 w-4" />Sign out all others</Button>}
            title="Sign out every other device?" description="This device stays signed in. Everywhere else will need the password again." confirmLabel="Sign out others"
            onConfirm={() => others.mutate(undefined, { onSuccess: (r) => { refresh(); toast({ title: `${r.removed} device${r.removed === 1 ? "" : "s"} signed out` }); }, onError: (e) => toast({ title: "Could not sign out", description: errMsg(e), variant: "destructive" }) })} />
        )}>
        {sessions.isLoading ? <LoadingRows rows={3} /> : sessions.isError ? <ErrorState error={sessions.error} onRetry={() => sessions.refetch()} /> : (
          <ul className="divide-y">
            {sessions.data!.map((s) => (
              <li key={s.id} className="py-2.5 flex items-center gap-3" data-testid={`session-${s.id}`}>
                <Laptop className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{device(s)} {s.current && <Tag tone="teal" className="ml-1">This device</Tag>}</div>
                  <div className="text-[12px] text-muted-foreground">Signed in {fdatetime(s.createdAt)}{s.lastSeenAt ? ` · last active ${fdatetime(s.lastSeenAt)}` : ""}</div>
                </div>
                {!s.current && <Button size="sm" variant="ghost" onClick={() => one.mutate({ sessionId: s.id }, { onSuccess: () => { refresh(); toast({ title: "Device signed out" }); } })}>Sign out</Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="space-y-5">
        <Panel title="Change password" description="Other devices are signed out when you change it.">
          <div className="space-y-3">
            <Field label="Current password"><Input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} data-testid="input-current-password" /></Field>
            <Field label="New password" hint="At least 8 characters."><Input type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} data-testid="input-new-password" /></Field>
            <Field label="New password again"><Input type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} data-testid="input-new-password-again" /></Field>
            <Button onClick={change} disabled={pw.isPending || !f.current || !f.next} data-testid="button-change-password">{pw.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Change password</Button>
          </div>
        </Panel>
        <Panel title="Recent sign-in attempts" description="Wrong-password attempts on your email show here.">
          {activity.isLoading ? <LoadingRows rows={3} /> : !activity.data?.length ? <p className="text-sm text-muted-foreground">No sign-ins recorded yet.</p> : (
            <ul className="space-y-1.5 text-sm">
              {activity.data.slice(0, 8).map((a, i) => (
                <li key={i} className="flex items-center gap-2">
                  {a.success ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <XCircle className="h-4 w-4 text-destructive" />}
                  <span>{a.success ? "Signed in" : "Wrong password"}</span>
                  <span className="text-muted-foreground text-[12px] ml-auto">{fdatetime(a.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default function SecurityPage() {
  // No blank "loading" state here: unmounting the header while /me refetches would loop for signed-out visitors.
  const { data: me } = useGetMe({ query: { retry: false } });
  useSeo({ title: "Security — how we protect your data", description: "How JanataKanoon.ai keeps case files, documents and accounts safe: encryption, hashed passwords, firm isolation, private files, audit trail and lockout." });
  if (me?.onboarded) {
    return (
      <AppShell>
        <PageHeader eyebrow="Account" title="Security" description="Your devices and password, and every protection that keeps your cases safe." />
        <MySecurity />
        <h2 className="text-lg font-medium mb-3">Protections switched on for every account</h2>
        <Explainer />
      </AppShell>
    );
  }
  return (
    <PublicPage>
      <section className="max-w-6xl mx-auto px-6 pt-12 pb-8">
        <div className="text-[11px] font-semibold tracking-[0.18em] text-sidebar-primary uppercase">Security</div>
        <h1 className="text-4xl md:text-5xl font-medium mt-2">Your case files are protected</h1>
        <p className="text-muted-foreground mt-3 max-w-2xl">Lawyers, CAs and their clients trust JanataKanoon.ai with confidential matters. Here is, in plain words, what protects that data — every item below is switched on for every account today.</p>
      </section>
      <section className="max-w-6xl mx-auto px-6 pb-20">
        <Explainer />
        <div className="mt-8 rounded-xl bg-sidebar text-sidebar-foreground p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="font-display text-xl text-white">Already have an account?</div>
            <p className="text-sm text-sidebar-foreground/70 mt-1">Sign in to see your signed-in devices, recent sign-in attempts and change your password.</p>
          </div>
          <Link href="/sign-in" className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">Sign in</Link>
        </div>
      </section>
    </PublicPage>
  );
}

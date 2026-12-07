import { useState, type FormEvent } from "react";
import { Link, Redirect, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, LockKeyhole } from "lucide-react";
import { getGetAuthSessionQueryKey, useGetAuthSession, useRegisterAccount, useSignIn, type UserProfile } from "@workspace/api-client-react";
import { Logo } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errMsg } from "@/lib/format";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function AuthPage({ mode }: { mode: "sign-in" | "sign-up" }) {
  const signingUp = mode === "sign-up";
  const session = useGetAuthSession({ query: { retry: false } });
  const signIn = useSignIn();
  const register = useRegisterAccount();
  const client = useQueryClient();
  const [, navigate] = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const pending = signIn.isPending || register.isPending;

  if (session.data?.user) return <Redirect to={session.data.user.onboarded ? "/dashboard" : "/onboarding"} />;

  async function authenticated(user: UserProfile) {
    setPassword("");
    setConfirmation("");
    await client.cancelQueries();
    client.clear();
    client.setQueryData(getGetAuthSessionQueryKey(), { user });
    navigate(user.onboarded ? "/dashboard" : "/onboarding");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (signingUp && password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    const options = { onSuccess: authenticated, onError: (e: unknown) => setError(errMsg(e)) };
    const data = { username: username.trim(), password };
    if (signingUp) register.mutate({ data }, options);
    else signIn.mutate({ data }, options);
  }

  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-[1.05fr_1fr] bg-background grain">
      <div className="hidden lg:flex relative flex-col justify-between bg-sidebar text-sidebar-foreground p-10 overflow-hidden">
        <img src={`${basePath}/hero-ledger.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25 mix-blend-luminosity" />
        <div className="absolute inset-0 bg-gradient-to-t from-sidebar via-sidebar/70 to-sidebar/30" />
        <Link href="/" className="relative w-fit"><Logo light /></Link>
        <div className="relative max-w-md">
          <div className="text-[11px] uppercase tracking-[0.18em] text-sidebar-primary mb-3">{signingUp ? "Open a register" : "Return to your records"}</div>
          <p className="font-display text-[34px] leading-[1.12] text-white">Every rupee accounted for. Every conclusion left to the people whose job it is.</p>
          <p className="text-sm mt-4 text-sidebar-foreground/70">Shared cases are logged. Investigators see only what has been explicitly shared with them.</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[420px] rounded-xl border bg-card/90 p-7 shadow-lg">
          <Link href="/" className="inline-block mb-8"><Logo /></Link>
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[hsl(var(--teal))] font-semibold"><LockKeyhole className="h-3.5 w-3.5" />Private case workspace</div>
          <h1 className="font-display text-[30px] mt-2">{signingUp ? "Create your account" : "Sign in to FINTRACE"}</h1>
          <p className="text-sm text-muted-foreground mt-1">{signingUp ? "Choose a username and password to open your register." : "Enter your username and password to continue."}</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username">Username</Label>
              <Input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern="[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}" value={username} onChange={(e) => setUsername(e.target.value)} disabled={pending} data-testid="input-username" />
              {signingUp && <p className="text-xs text-muted-foreground">3–32 characters. Letters, numbers, dots, underscores or hyphens. Not case-sensitive.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete={signingUp ? "new-password" : "current-password"} required minLength={signingUp ? 12 : 1} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} disabled={pending} data-testid="input-password" />
              {signingUp && <p className="text-xs text-muted-foreground">Use 12–128 characters. A long, unique passphrase works well.</p>}
            </div>
            {signingUp && <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input id="confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmation} onChange={(e) => setConfirmation(e.target.value)} disabled={pending} data-testid="input-confirm-password" />
            </div>}
            {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={pending} data-testid="button-auth-submit">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}{signingUp ? "Create account" : "Sign in"}
            </Button>
          </form>
          <p className="text-sm text-muted-foreground mt-6 text-center">
            {signingUp ? "Already have an account? " : "New to FINTRACE? "}
            <Link href={signingUp ? "/sign-in" : "/sign-up"} onClick={() => { setError(""); setPassword(""); setConfirmation(""); }} className="font-semibold text-[hsl(var(--teal))] underline-offset-4 hover:underline">
              {signingUp ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

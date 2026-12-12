import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutDashboard, FolderOpen, Scale, History, Settings, LogOut, Menu, X, MessagesSquare, FileSearch, Bot, FileText, Receipt, Newspaper, PanelLeftClose, PanelLeftOpen, Building2, Building, Mic, ShieldCheck, FileSignature, Wrench } from "lucide-react";
import { useGetMe, useSignOut } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { human, initials } from "@/lib/format";
import { recordVisit } from "@/lib/nav-trail";

export function Logo({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 48 48" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="11" fill={light ? "#22386b" : "#172a54"} />
        <path d="M12.5 14.5h23M12.5 24h14M12.5 33.5h8" stroke="#e8eef7" strokeWidth="3.6" strokeLinecap="round" />
        <circle cx="32.5" cy="31.5" r="5.8" stroke="#2bb3a3" strokeWidth="3.4" />
        <path d="M36.8 35.8l4.2 4.2" stroke="#2bb3a3" strokeWidth="3.4" strokeLinecap="round" />
      </svg>
      <span className={cn("font-sans font-bold tracking-[0.14em] text-[12.5px]", light ? "text-white" : "text-primary")}>JanataKanoon.ai</span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useGetMe();
  const queryClient = useQueryClient();
  const [location, setLocation] = useLocation();
  const signOut = useSignOut({ mutation: { onSettled: () => { queryClient.clear(); setLocation("/"); } } });
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => localStorage.getItem("sidebar-collapsed") === "1");
  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  };
  const inv = me?.workspace === "investigation";
  // Keeps the trail the in-app Back buttons walk back through.
  useEffect(() => { recordVisit(location); }, [location]);

  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/cases", label: inv ? "Assigned Investigations" : "My Cases", icon: FolderOpen },
    ...(inv ? [{ href: "/cases?focus=queries", label: "Query Management", icon: MessagesSquare }, { href: "/cases?focus=responses", label: "Response Review", icon: FileSearch }] : []),
    { href: "/documents", label: "Documents", icon: FileText },
    { href: "/assistant", label: "AI Assistant", icon: Bot },
    { href: "/legal", label: inv ? "Legal References" : "Legal Intelligence", icon: Scale },
    ...(inv ? [] : [{ href: "/tools", label: "Law Tools", icon: Wrench }]),
    ...(me?.canViewAudit ? [{ href: "/audit", label: inv ? "Review History" : "Audit History", icon: History }] : []),
    ...(me?.isFirmAdmin && me.firm ? [{ href: `/firms/${me.firm.id}`, label: "My Firm", icon: Building }] : []),
    ...(me?.isSuperAdmin ? [{ href: "/admin/firms", label: "Firms & Users", icon: Building2 }, { href: "/billing", label: "Billing", icon: Receipt }, { href: "/briefs", label: "Home feed", icon: Newspaper }, { href: "/admin/podcasts", label: "Podcasts", icon: Mic }, { href: "/admin/declarations", label: "Declarations", icon: FileSignature }] : [{ href: "/podcasts", label: "Podcasts", icon: Mic }]),
    { href: "/security", label: "Security", icon: ShieldCheck },
    { href: "/settings", label: "Settings", icon: Settings },
  ];
  const isActive = (href: string) => {
    const p = href.split("?")[0];
    if (href.includes("?")) return false;
    return location === p || location.startsWith(p + "/");
  };

  const side = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <Link href="/dashboard" data-testid="link-home"><Logo light /></Link>
        <button className="md:hidden text-sidebar-foreground" onClick={() => setOpen(false)} data-testid="button-close-nav"><X className="h-5 w-5" /></button>
        <button
          type="button"
          title="Hide sidebar"
          aria-label="Hide sidebar"
          onClick={toggleCollapsed}
          className="hidden md:inline-flex p-1.5 rounded-md text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent transition-colors"
          data-testid="button-collapse-sidebar"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>
      <div className="mx-5 mb-4 rounded-md border border-sidebar-border px-3 py-2 flex items-center gap-2.5">
        {me?.firm?.logoUrl && <img src={`${import.meta.env.BASE_URL}api/${me.firm.logoUrl}`} alt="" className="h-9 w-9 shrink-0 rounded bg-white object-contain p-0.5" data-testid="img-firm-logo" />}
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-white truncate" title={me?.firm?.name} data-testid="text-firm-name">{me?.firm?.name ?? "—"}</div>
          <div className="text-[10.5px] text-sidebar-foreground/60 mt-0.5" data-testid="text-workspace">{inv ? "Investigation" : "Client"} workspace</div>
        </div>
      </div>
      <nav className="flex-1 px-3 space-y-0.5">
        {nav.map((item) => {
          const active = isActive(item.href);
          return (
            <Link key={item.label} href={item.href} onClick={() => setOpen(false)} data-testid={`link-nav-${item.label.toLowerCase().replace(/\s+/g, "-")}`}
              className={cn("group relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] transition-colors",
                active ? "bg-sidebar-accent text-white" : "text-sidebar-foreground/75 hover:text-white hover:bg-sidebar-accent/60")}>
              {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-sidebar-primary" />}
              <item.icon className="h-4 w-4 opacity-80" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="px-5 py-3 text-[10.5px] leading-relaxed text-sidebar-foreground/50 border-t border-sidebar-border">
        JanataKanoon.ai organises records and gives legal information, not legal advice. It does not decide guilt, innocence or legal validity. <a href={`${import.meta.env.BASE_URL}terms`} className="underline hover:text-sidebar-foreground">Disclaimer &amp; terms</a> · <Link href="/declaration" className="underline hover:text-sidebar-foreground" data-testid="link-my-declaration">My declaration</Link>
      </div>
      <div className="p-3 border-t border-sidebar-border flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-full bg-sidebar-primary/20 text-sidebar-primary grid grid-cols-1 place-items-center text-xs font-bold">{initials(me?.displayName)}</div>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-white truncate" data-testid="text-username">{me?.displayName ?? "—"}</div>
          <div className="text-[11px] text-sidebar-foreground/55 truncate">{human(me?.role)}</div>
        </div>
        <button title="Sign out" onClick={() => signOut.mutate()} className="p-2 rounded-md text-sidebar-foreground/70 hover:text-white hover:bg-sidebar-accent" data-testid="button-signout">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] bg-background grain">
      <aside className={cn("hidden md:block fixed inset-y-0 left-0 w-[232px] z-30 transition-transform duration-200", collapsed && "-translate-x-full")}>{side}</aside>
      {open && <div className="md:hidden fixed inset-0 z-40 bg-primary/40" onClick={() => setOpen(false)} />}
      <aside className={cn("md:hidden fixed inset-y-0 left-0 w-[260px] z-50 transition-transform", open ? "translate-x-0" : "-translate-x-full")}>{side}</aside>
      <div className={cn("transition-[padding] duration-200", collapsed ? "md:pl-0" : "md:pl-[232px]")}>
        <div className="md:hidden sticky top-0 z-20 flex items-center justify-between border-b bg-card/90 backdrop-blur px-4 h-12">
          <button onClick={() => setOpen(true)} data-testid="button-open-nav"><Menu className="h-5 w-5" /></button>
          <Logo />
          <span className="w-5" />
        </div>
        {collapsed && (
          <button
            type="button"
            title="Show sidebar"
            aria-label="Show sidebar"
            onClick={toggleCollapsed}
            className="hidden md:inline-flex fixed top-3.5 left-3.5 z-30 items-center gap-1.5 rounded-md border bg-card/95 backdrop-blur px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-accent transition-colors"
            data-testid="button-expand-sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
            <span>Menu</span>
          </button>
        )}
        <main className={cn("px-4 md:px-6 py-4 md:py-5 max-w-[1440px] mx-auto", collapsed && "md:pl-24")}>{children}</main>
      </div>
    </div>
  );
}

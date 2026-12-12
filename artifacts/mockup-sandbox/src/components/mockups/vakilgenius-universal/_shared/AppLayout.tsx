import type { ReactNode } from "react";
import {
  LayoutDashboard,
  FolderOpen,
  FileText,
  Bot,
  Scale,
  CalendarClock,
  Settings,
  LogOut,
  PanelLeftClose,
} from "lucide-react";
import "../_group.css";

export function VakilLogo({ light }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 48 48" className="h-7 w-7 shrink-0" fill="none" aria-hidden="true">
        <rect width="48" height="48" rx="11" fill={light ? "#22386b" : "#172a54"} />
        <path d="M12.5 14.5h23M12.5 24h14M12.5 33.5h8" stroke="#e8eef7" strokeWidth="3.6" strokeLinecap="round" />
        <circle cx="32.5" cy="31.5" r="5.8" stroke="#2bb3a3" strokeWidth="3.4" />
        <path d="M36.8 35.8l4.2 4.2" stroke="#2bb3a3" strokeWidth="3.4" strokeLinecap="round" />
      </svg>
      <span className={`font-bold tracking-[0.14em] text-[12.5px] ${light ? "text-white" : "text-[#172a54]"}`}>
        janatakanoon.ai
      </span>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "cases", label: "My Cases", icon: FolderOpen },
  { id: "hearings", label: "Hearings & Diary", icon: CalendarClock },
  { id: "documents", label: "Documents", icon: FileText },
  { id: "assistant", label: "AI Assistant", icon: Bot },
  { id: "legal", label: "Legal Intelligence", icon: Scale },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

export function AppLayout({
  active,
  practiceLabel = "All Practice Areas",
  children,
}: {
  active: (typeof NAV_ITEMS)[number]["id"];
  practiceLabel?: string;
  children: ReactNode;
}) {
  return (
    <div className="vg-root min-h-screen flex">
      <aside className="w-[232px] shrink-0 bg-[#101b36] text-[#cdd7ea] flex flex-col border-r border-[#1e2d52]">
        <div className="px-5 pt-5 pb-4 flex items-center justify-between">
          <VakilLogo light />
          <button
            type="button"
            className="p-1.5 rounded-md text-[#cdd7ea]/70 hover:text-white hover:bg-[#1c2c52] transition-colors"
            aria-label="Hide sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-5 mb-4 rounded-md border border-[#1e2d52] bg-[#142244]/70 px-3 py-2">
          <div className="text-[10px] uppercase tracking-[0.16em] text-[#cdd7ea]/55">Chambers Workspace</div>
          <div className="text-[12.5px] font-semibold text-white mt-0.5 truncate">{practiceLabel}</div>
        </div>

        <nav className="flex-1 px-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === active;
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] cursor-pointer transition-colors ${
                  isActive
                    ? "bg-[#1c2c52] text-white font-medium"
                    : "text-[#cdd7ea]/75 hover:text-white hover:bg-[#1c2c52]/60"
                }`}
              >
                {isActive && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#2bb3a3]" />}
                <Icon className="h-4 w-4 opacity-85 shrink-0" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </nav>

        <div className="px-5 py-3 text-[10.5px] leading-relaxed text-[#cdd7ea]/50 border-t border-[#1e2d52]">
          janatakanoon.ai organises records &amp; drafts. Advocates decide strategy and filings.
        </div>

        <div className="p-3 border-t border-[#1e2d52] flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-full bg-[#2bb3a3]/20 text-[#2bb3a3] grid place-items-center text-xs font-bold shrink-0">
            MR
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-white truncate">Adv. Meera Rao</div>
            <div className="text-[11px] text-[#cdd7ea]/55 truncate">High Court &amp; Trial Advocate</div>
          </div>
          <button
            type="button"
            className="p-2 rounded-md text-[#cdd7ea]/70 hover:text-white hover:bg-[#1c2c52]"
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-6 py-5 overflow-y-auto">
        <div className="max-w-[1160px] mx-auto">{children}</div>
      </main>
    </div>
  );
}

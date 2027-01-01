import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe, LogOut, Moon, Sun } from "lucide-react";
import type { VoiceLang } from "../types/chat";
import type { AuthUser } from "../utils/auth";

interface UserMenuProps {
  user: AuthUser;
  theme: "light" | "dark";
  voiceLang: VoiceLang;
  onToggleTheme: () => void;
  onChangeVoiceLang: (lang: VoiceLang) => void;
  onLogout: () => void;
}

const LANGUAGE_OPTIONS: Array<{ value: VoiceLang; label: string }> = [
  { value: "en-PK", label: "English (PK)" },
  { value: "ur-PK", label: "اردو (Urdu)" },
  { value: "hi-IN", label: "Roman / Hindi" },
];

export function UserMenu({
  user,
  theme,
  voiceLang,
  onToggleTheme,
  onChangeVoiceLang,
  onLogout,
}: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const initial = user.name.trim().charAt(0).toUpperCase() || "U";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={user.name}
        aria-label="Open account menu"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#01411C]/40 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-emerald-500/40 dark:hover:bg-white/10"
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-[11px] font-bold text-white dark:bg-emerald-600">
          {initial}
        </span>
        <span className="hidden max-w-[96px] truncate md:inline">{user.name}</span>
        <ChevronDown
          className={`hidden h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 sm:block ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-11 z-40 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-white/15 dark:bg-[#111C16]"
        >
          {/* User Name & Gmail */}
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-3.5 py-3 dark:border-white/10">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-xs font-bold text-white dark:bg-emerald-600">
              {initial}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                {user.name}
              </div>
              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {user.email}
              </div>
            </div>
          </div>

          <div className="space-y-1 p-2">
            {/* Theme Toggle */}
            <button
              type="button"
              role="menuitem"
              onClick={onToggleTheme}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
            >
              <span className="flex items-center gap-2">
                {theme === "dark" ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-600" />
                )}
                <span>Theme</span>
              </span>
              <span className="text-[11px] font-semibold text-[#01411C] dark:text-emerald-300">
                {theme === "dark" ? "Dark" : "Light"}
              </span>
            </button>

            {/* Language Switcher */}
            <div className="rounded-xl px-2.5 py-2">
              <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                <Globe className="h-4 w-4 text-[#01411C] dark:text-emerald-400" />
                <span>Language</span>
              </div>
              <div className="space-y-1">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = voiceLang === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => onChangeVoiceLang(opt.value)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? "bg-[#01411C]/10 font-semibold text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-200"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5"
                      }`}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Logout */}
          <div className="border-t border-slate-100 p-2 dark:border-white/10">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/15"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Settings } from "lucide-react";
import {
  isProviderReady,
  PROVIDER_DEFINITIONS,
  PROVIDER_ORDER,
  type ProviderId,
  type ProviderSettingsState,
} from "../types/providers";

interface ProviderSwitcherProps {
  settings: ProviderSettingsState;
  onSelectProvider: (id: ProviderId) => void;
  onOpenSettings: (focusProvider?: ProviderId) => void;
}

export function ProviderSwitcher({
  settings,
  onSelectProvider,
  onOpenSettings,
}: ProviderSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeDef = PROVIDER_DEFINITIONS[settings.activeProvider];
  const activeReady = isProviderReady(
    settings.activeProvider,
    settings.providers[settings.activeProvider]
  );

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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Switch AI provider"
        className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] sm:px-3 ${
          activeReady
            ? "border-slate-200 bg-slate-50 text-slate-800 hover:border-[#01411C]/40 hover:bg-emerald-50/50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-emerald-500/40"
            : "border-amber-300 bg-amber-50/80 text-amber-900 hover:border-amber-400 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200"
        }`}
      >
        <span className="max-w-[92px] truncate whitespace-nowrap sm:max-w-none">
          {activeDef.shortLabel}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 opacity-65 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select AI provider"
          className="absolute right-0 top-11 z-40 w-[252px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/15 dark:bg-[#111C16] sm:left-0 sm:right-auto"
        >
          <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
            AI Provider
          </div>
          <div className="max-h-[320px] overflow-y-auto p-1">
            {PROVIDER_ORDER.map((id) => {
              const def = PROVIDER_DEFINITIONS[id];
              const cred = settings.providers[id];
              const ready = isProviderReady(id, cred);
              const isSelected = id === settings.activeProvider;
              const statusLabel =
                id === "gemini"
                  ? cred.apiKey.trim()
                    ? "Custom key"
                    : "Built-in"
                  : id === "pollinations"
                    ? cred.apiKey.trim()
                      ? "Ready"
                      : "Free"
                    : ready
                      ? "Ready"
                      : "Add key";

              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectProvider(id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? "bg-[#01411C]/10 text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-200"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold">
                      {def.shortLabel}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {cred.model || def.defaultModel || "Configure model"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`text-[10px] font-medium whitespace-nowrap ${
                        ready
                          ? "text-[#01411C] dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-400"
                      }`}
                    >
                      {statusLabel}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="border-t border-slate-100 p-1.5 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenSettings(settings.activeProvider);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#01411C] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-emerald-300"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Configure API Keys</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Sparkles } from "lucide-react";
import {
  PROVIDER_ORDER,
  type ProviderId,
  type ProviderSettingsState,
  type RoutingMode,
} from "../types/providers";

const FRIENDLY_MODE_LABELS: Record<ProviderId, string> = {
  gemini: "Gemini",
  groq: "Groq Fast",
  openrouter: "OpenRouter",
  siliconflow: "SiliconFlow",
  anges: "Agnes AI",
  mistral: "Mistral AI",
  surface: "HuggingFace",
  pollinations: "Pollinations",
  replicate: "Replicate",
};

interface ProviderSwitcherProps {
  settings: ProviderSettingsState;
  onSelectMode: (mode: RoutingMode) => void;
}

export function ProviderSwitcher({
  settings,
  onSelectMode,
}: ProviderSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeMode: RoutingMode = settings.routingMode ?? "auto";
  const activeLabel =
    activeMode === "auto"
      ? "PakChat Smart Auto"
      : FRIENDLY_MODE_LABELS[activeMode];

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
        title="Choose AI mode"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#01411C]/40 hover:bg-emerald-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-emerald-500/40 sm:px-3"
      >
        {activeMode === "auto" && (
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#01411C] dark:text-emerald-400" />
        )}
        <span className="max-w-[122px] truncate whitespace-nowrap sm:max-w-none">
          {activeLabel}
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
          aria-label="Select AI mode"
          className="absolute left-0 top-11 z-40 w-[228px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/15 dark:bg-[#111C16]"
        >
          <div className="p-1.5">
            <button
              type="button"
              role="option"
              aria-selected={activeMode === "auto"}
              onClick={() => {
                onSelectMode("auto");
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                activeMode === "auto"
                  ? "bg-[#01411C]/10 font-semibold text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-200"
                  : "font-medium text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-white/5"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#01411C] dark:text-emerald-400" />
                <span className="truncate">PakChat Smart Auto</span>
              </span>
              {activeMode === "auto" && <Check className="h-3.5 w-3.5 shrink-0" />}
            </button>
          </div>

          <div className="border-y border-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-500 dark:border-white/10 dark:text-slate-400">
            Optional Manual Mode
          </div>

          <div className="max-h-[300px] overflow-y-auto p-1">
            {PROVIDER_ORDER.map((id) => {
              const isSelected = activeMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelectMode(id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition-colors ${
                    isSelected
                      ? "bg-[#01411C]/10 font-semibold text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-200"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                  }`}
                >
                  <span className="truncate">{FRIENDLY_MODE_LABELS[id]}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

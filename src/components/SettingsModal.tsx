import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, RotateCcw, X } from "lucide-react";
import {
  isProviderReady,
  PROVIDER_DEFINITIONS,
  PROVIDER_ORDER,
  type ProviderCredential,
  type ProviderId,
  type ProviderSettingsState,
} from "../types/providers";

interface SettingsModalProps {
  isOpen: boolean;
  initialProvider?: ProviderId;
  settings: ProviderSettingsState;
  onClose: () => void;
  onSave: (next: ProviderSettingsState) => void;
}

export function SettingsModal({
  isOpen,
  initialProvider,
  settings,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [selectedTab, setSelectedTab] = useState<ProviderId>(
    initialProvider ?? settings.activeProvider
  );
  const [draft, setDraft] = useState<ProviderSettingsState>(settings);
  const [showKey, setShowKey] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(settings);
      setSelectedTab(initialProvider ?? settings.activeProvider);
      setShowKey(false);
      setSavedToast(false);
    }
  }, [isOpen, initialProvider, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const def = PROVIDER_DEFINITIONS[selectedTab];
  const cred = draft.providers[selectedTab];

  const updateCurrent = (patch: Partial<ProviderCredential>) => {
    setDraft((prev) => ({
      ...prev,
      providers: {
        ...prev.providers,
        [selectedTab]: {
          ...prev.providers[selectedTab],
          ...patch,
        },
      },
    }));
  };

  const handleResetProvider = () => {
    updateCurrent({
      apiKey: "",
      baseUrl: def.defaultBaseUrl,
      model: def.defaultModel,
    });
  };

  const handleSave = () => {
    onSave(draft);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 550);
  };

  const handleSaveAndUse = () => {
    const next: ProviderSettingsState = {
      ...draft,
      activeProvider: selectedTab,
    };
    onSave(next);
    setSavedToast(true);
    setTimeout(() => {
      setSavedToast(false);
      onClose();
    }, 450);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/15 dark:bg-[#0E1813]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-white/10">
          <div>
            <h2
              id="settings-modal-title"
              className="text-base font-bold tracking-tight text-slate-900 dark:text-white"
            >
              AI Provider Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              All providers work automatically via PakChat_PK Server. Personal keys stay only in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body: Left provider list + Right config form */}
        <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
          {/* Provider Navigation */}
          <nav
            aria-label="AI providers"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/80 p-2 sm:w-52 sm:flex-col sm:overflow-y-auto sm:border-b-0 sm:border-r dark:border-white/10 dark:bg-[#0B120E]"
          >
            {PROVIDER_ORDER.map((id) => {
              const pDef = PROVIDER_DEFINITIONS[id];
              const pCred = draft.providers[id];
              const ready = isProviderReady(id, pCred, draft.backendProxyUrl);
              const isSelected = selectedTab === id;
              const isActive = draft.activeProvider === id;
              const badgeText = isActive
                ? "Active"
                : pCred.apiKey.trim()
                  ? "Custom"
                  : draft.backendProxyUrl.trim()
                    ? "Server"
                    : ready
                      ? "Ready"
                      : "—";

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedTab(id);
                    setShowKey(false);
                  }}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors sm:w-full ${
                    isSelected
                      ? "bg-[#01411C] text-white dark:bg-emerald-700"
                      : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                  }`}
                >
                  <span className="truncate whitespace-nowrap">{pDef.shortLabel}</span>
                  <span
                    className={`shrink-0 text-[10px] whitespace-nowrap ${
                      isSelected
                        ? "text-emerald-100"
                        : isActive
                          ? "text-[#01411C] font-semibold dark:text-emerald-400"
                          : ready
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {badgeText}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Provider Config Form */}
          <div className="flex-1 overflow-y-auto p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {def.name}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {def.description}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetProvider}
                title="Reset this provider to defaults"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {/* API Key / Token */}
              <div>
                <label
                  htmlFor={`provider-key-${selectedTab}`}
                  className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <span>{def.keyLabel}</span>
                  {!cred.apiKey.trim() && (
                    <span className="font-normal text-[#01411C] dark:text-emerald-400">
                      Ready (Server)
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    id={`provider-key-${selectedTab}`}
                    type={showKey ? "text" : "password"}
                    value={cred.apiKey}
                    onChange={(e) => updateCurrent({ apiKey: e.target.value })}
                    placeholder={def.keyPlaceholder}
                    autoComplete="off"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#01411C] focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                    className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Base URL (editable for all providers) */}
              {def.baseUrlEditable && (
                <div>
                  <label
                    htmlFor={`provider-url-${selectedTab}`}
                    className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    <span>
                      Base URL{selectedTab === "gemini" ? " (Optional)" : ""}
                    </span>
                    {selectedTab === "pollinations" && (
                      <span className="font-normal text-[#01411C] dark:text-emerald-400">
                        No key required
                      </span>
                    )}
                  </label>
                  <input
                    id={`provider-url-${selectedTab}`}
                    type="url"
                    value={cred.baseUrl}
                    onChange={(e) => updateCurrent({ baseUrl: e.target.value })}
                    placeholder={
                      selectedTab === "gemini"
                        ? "Optional custom proxy URL (leave blank for default)"
                        : def.defaultBaseUrl || "https://api.example.com/v1"
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#01411C] focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500"
                  />
                </div>
              )}

              {/* Model Name + quick preset buttons */}
              <div>
                <label
                  htmlFor={`provider-model-${selectedTab}`}
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Model Name
                </label>
                <input
                  id={`provider-model-${selectedTab}`}
                  type="text"
                  value={cred.model}
                  onChange={(e) => updateCurrent({ model: e.target.value })}
                  placeholder={def.defaultModel || "Enter model identifier"}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-[#01411C] focus:outline-none focus:ring-2 focus:ring-[#01411C]/15 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500"
                />

                {def.suggestedModels.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {def.suggestedModels.map((modelName) => {
                      const isCurrent = cred.model.trim() === modelName;
                      return (
                        <button
                          key={modelName}
                          type="button"
                          onClick={() => updateCurrent({ model: modelName })}
                          className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                            isCurrent
                              ? "border-[#01411C] bg-[#01411C]/10 font-semibold text-[#01411C] dark:border-emerald-500 dark:bg-emerald-500/20 dark:text-emerald-200"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-white/25"
                          }`}
                        >
                          {modelName}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {def.docsHint && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-white/5 dark:text-slate-400">
                  {def.docsHint}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-white/10 dark:bg-[#0B120E]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Active:{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {PROVIDER_DEFINITIONS[draft.activeProvider].name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              Cancel
            </button>

            {draft.activeProvider !== selectedTab && (
              <button
                type="button"
                onClick={handleSaveAndUse}
                className="rounded-xl border border-[#01411C]/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#01411C] transition-colors hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
              >
                Save &amp; Use {def.shortLabel}
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#01411C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#015424] dark:bg-emerald-700 dark:hover:bg-emerald-600"
            >
              {savedToast && <Check className="h-3.5 w-3.5" />}
              <span>{savedToast ? "Saved" : "Save Settings"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

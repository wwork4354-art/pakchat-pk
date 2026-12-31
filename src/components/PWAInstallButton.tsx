import { useEffect, useState } from "react";
import { Download, MoreVertical, Share, Smartphone, X } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { usePWAInstall } from "../hooks/usePWAInstall";

export function PWAInstallButton() {
  const { isInstalled, promptInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGuideOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [guideOpen]);

  // Automatically hide Install button when already running in standalone installed mode
  if (isInstalled) return null;

  const handleClick = async () => {
    const result = await promptInstall();
    if (result === "unavailable") {
      setGuideOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title="Install PakChat_PK App"
        aria-label="Install PakChat_PK App"
        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0f5132] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#01411C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] focus-visible:ring-offset-1 dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:focus-visible:ring-offset-[#0D1712] sm:px-3"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden whitespace-nowrap sm:inline">Install App</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]"
          onClick={() => setGuideOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#101A15] sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <BrandMark size="md" />
                <div>
                  <h2
                    id="install-guide-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    PakChat_PK Install Karein
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Apni Home Screen par aasan app ke tor par add karein
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install guide"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#01411C] dark:text-emerald-300">
                  <Smartphone className="h-4 w-4 shrink-0" />
                  <span>Android (Chrome)</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  Upar 3 dots (<MoreVertical className="inline h-3.5 w-3.5 align-text-bottom" />) dabayein →{" "}
                  <strong>&ldquo;Install app&rdquo;</strong> ya{" "}
                  <strong>&ldquo;Add to Home screen&rdquo;</strong> par click karein.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-white/10 dark:bg-white/[0.04]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#01411C] dark:text-emerald-300">
                  <Share className="h-4 w-4 shrink-0" />
                  <span>iPhone (Safari)</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  Neeche <strong>Share (↑)</strong> button dabayein →{" "}
                  <strong>&ldquo;Add to Home Screen&rdquo;</strong> select karein.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#01411C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f5132] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Theek hai, samajh aa gaya
            </button>
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, Lock, Search, ShieldAlert, X } from "lucide-react";

interface ScamCheckerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAnalyze: (pastedText: string) => void;
}

const SAMPLE_SCAM_SMS =
  "8558 Alert: Mubarak ho! Aapka JazzCash Rs. 25,000 inaam nikla hai. Abhi verify karne ke liye apna OTP aur PIN is number 0300-1234567 par bhejein ya http://bit.ly/jc-claim-pk open karein warna account block ho jayega.";

function hasSensitiveDataPattern(text: string): boolean {
  const cnicRegex = /\b\d{5}[-\s]?\d{7}[-\s]?\d\b/;
  const cardRegex = /\b(?:\d{4}[-\s]?){3}\d{4}\b/;
  return cnicRegex.test(text) || cardRegex.test(text);
}

export function ScamCheckerModal({ isOpen, onClose, onAnalyze }: ScamCheckerModalProps) {
  const [content, setContent] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, onClose]);

  const showSensitiveWarning = useMemo(() => hasSensitiveDataPattern(content), [content]);

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    onAnalyze(trimmed);
    setContent("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scam-checker-title"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#101A15] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="scam-checker-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Anti-Scam &amp; Phishing Checker
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mashkook SMS, sender ID/number ya link paste kar ke foran verify karein
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Anti-Scam Checker"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="scam-checker-textarea"
                className="text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                SMS message, sender number ya website link
              </label>
              <button
                type="button"
                onClick={() => setContent(SAMPLE_SCAM_SMS)}
                className="text-xs font-medium text-[#01411C] underline-offset-2 hover:underline dark:text-emerald-400"
              >
                Example daalein
              </button>
            </div>
            <textarea
              ref={textareaRef}
              id="scam-checker-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={5}
              placeholder="Yahan mashkook SMS, WhatsApp forward, 8558/3737/03XX number ya link paste karein..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#01411C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#01411C]/20 dark:border-white/10 dark:bg-black/25 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-black/35 dark:focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-xs leading-relaxed text-[#01411C] dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Apna OTP, PIN, password ya poora CNIC/card number paste karne se pehle hata dein.
            </span>
          </div>

          <p className="px-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Note: PakChat_PK sirf awami agahi (public awareness) ke liye Pakistan ke sarkari aur
            official helpline numbers dikhata hai. Call user ke apne network se direct mutaliqa
            idaray ko jati hai.
          </p>

          {showSensitiveWarning && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Khabardar! Is text mein CNIC ya card number jaisa sensitive data lag raha hai —
                behtar hai analyze karne se pehle usay XXXX se chhupa dein.
              </span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!content.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#01411C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0f5132] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              <Search className="h-4 w-4" />
              <span>🔍 Check Karein (Analyze)</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

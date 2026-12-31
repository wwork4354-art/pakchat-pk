import { useEffect, useState } from "react";
import { Check, Copy, Share2, X } from "lucide-react";

const SHARE_URL = "https://workers.dev";
const SHARE_BRANDING = `\n\n— Powered by PakChat_PK 🤖🇵🇰\n${SHARE_URL}`;

interface ShareMenuProps {
  text: string;
  onCopy: (text: string) => void;
}

function truncateForSocial(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function ShareMenu({ text, onCopy }: ShareMenuProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nativeNote, setNativeNote] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const trimmed = text.trim();
  const formattedText = `${trimmed}${SHARE_BRANDING}`;
  const shortSnippet = truncateForSocial(trimmed, 190);
  const shortWithBrand = `${shortSnippet}\n\n— Powered by PakChat_PK 🤖🇵🇰`;

  const encUrl = encodeURIComponent(SHARE_URL);
  const encFullText = encodeURIComponent(formattedText);
  const encQuote = encodeURIComponent(shortWithBrand);
  const encTitle = encodeURIComponent(`PakChat_PK: ${truncateForSocial(trimmed, 100)}`);

  const platforms = [
    {
      name: "WhatsApp",
      href: `https://api.whatsapp.com/send?text=${encFullText}`,
      bg: "bg-[#25D366]/12 text-[#128C4B] hover:bg-[#25D366]/20 dark:bg-[#25D366]/15 dark:text-[#4ade80]",
      badge: "WA",
    },
    {
      name: "Facebook",
      href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}&quote=${encQuote}`,
      bg: "bg-[#1877F2]/12 text-[#1877F2] hover:bg-[#1877F2]/20 dark:bg-[#1877F2]/20 dark:text-[#60a5fa]",
      badge: "f",
    },
    {
      name: "X (Twitter)",
      href: `https://twitter.com/intent/tweet?text=${encQuote}&url=${encUrl}`,
      bg: "bg-slate-900/10 text-slate-900 hover:bg-slate-900/15 dark:bg-white/10 dark:text-white",
      badge: "𝕏",
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`,
      bg: "bg-[#0A66C2]/12 text-[#0A66C2] hover:bg-[#0A66C2]/20 dark:bg-[#0A66C2]/20 dark:text-[#60a5fa]",
      badge: "in",
    },
    {
      name: "Reddit",
      href: `https://www.reddit.com/submit?url=${encUrl}&title=${encTitle}`,
      bg: "bg-[#FF4500]/12 text-[#CC3700] hover:bg-[#FF4500]/20 dark:bg-[#FF4500]/18 dark:text-[#fb923c]",
      badge: "r/",
    },
    {
      name: "Pinterest",
      href: `https://www.pinterest.com/pin/create/button/?url=${encUrl}&description=${encQuote}`,
      bg: "bg-[#E60023]/12 text-[#BD001C] hover:bg-[#E60023]/20 dark:bg-[#E60023]/18 dark:text-[#f87171]",
      badge: "P",
    },
  ];

  const handleCopyWithLink = () => {
    onCopy(formattedText);
    setCopied(true);
    setNativeNote(null);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleSystemShare = async () => {
    setNativeNote(null);
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "PakChat_PK",
          text: formattedText,
          url: SHARE_URL,
        });
        setOpen(false);
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }
    onCopy(formattedText);
    setCopied(true);
    setNativeNote("Text & link copy ho gaye — ab Instagram, Snapchat ya kisi bhi app mein paste karein.");
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setNativeNote(null);
          setOpen(true);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-emerald-50 hover:text-[#01411C] dark:text-slate-400 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300"
        title="Share this response"
      >
        <span aria-hidden="true">📤</span>
        <span>Share Karein</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-3 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#101A15]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="share-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Share Response
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Powered by PakChat_PK link ke saath share karein
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close share menu"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Social Platform Grid */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              {platforms.map((platform) => (
                <a
                  key={platform.name}
                  href={platform.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2 py-3 text-center transition-colors hover:border-[#01411C]/40 hover:bg-emerald-50/50 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-emerald-500/40 dark:hover:bg-emerald-500/10"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${platform.bg}`}
                    aria-hidden="true"
                  >
                    {platform.badge}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    {platform.name}
                  </span>
                </a>
              ))}
            </div>

            {/* Native System Share (Instagram / Snapchat / More Apps) */}
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => void handleSystemShare()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#01411C]/25 bg-emerald-50/70 px-4 py-2.5 text-xs font-semibold text-[#01411C] transition-colors hover:bg-emerald-100/80 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/20"
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span>More Apps (Instagram / Snapchat / System Share)</span>
              </button>

              <button
                type="button"
                onClick={handleCopyWithLink}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors ${
                  copied
                    ? "bg-emerald-600 text-white"
                    : "bg-[#01411C] text-white hover:bg-[#0f5132] dark:bg-emerald-600 dark:hover:bg-emerald-500"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0" />
                    <span>Copy Text + Link</span>
                  </>
                )}
              </button>
            </div>

            {nativeNote && (
              <p className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] leading-relaxed text-[#01411C] dark:bg-emerald-500/10 dark:text-emerald-200">
                {nativeNote}
              </p>
            )}

            {/* Compact preview of branding line */}
            <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:bg-black/25 dark:text-slate-400">
              <div className="line-clamp-2">{shortSnippet}</div>
              <div className="mt-1 font-medium text-[#01411C] dark:text-emerald-300">
                — Powered by PakChat_PK 🤖🇵🇰 · {SHARE_URL}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

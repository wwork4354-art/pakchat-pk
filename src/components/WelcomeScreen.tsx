import { memo } from "react";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "./BrandMark";

interface WelcomeScreenProps {
  onSelectPrompt: (prompt: string) => void;
  onTriggerUpload: () => void;
  onOpenScamChecker: () => void;
}

interface QuickPrompt {
  emoji: string;
  label: string;
  subtitle: string;
  action: "send" | "upload";
}

const QUICK_PROMPTS: QuickPrompt[] = [
  {
    emoji: "🇵🇰",
    label: "Pakistan ke mashhoor tourist places batayein",
    subtitle: "Northern areas, heritage sites, and travel tips",
    action: "send",
  },
  {
    emoji: "📸",
    label: "Tasweer upload karke uski maloomat hasil karein",
    subtitle: "Share an image or short video for instant analysis",
    action: "upload",
  },
  {
    emoji: "💼",
    label: "Freelancing shuru karne ke liye best skills",
    subtitle: "Top skills, PKR earning guide, and platforms",
    action: "send",
  },
  {
    emoji: "✍️",
    label: "Ek professional Urdu ya English application likhein",
    subtitle: "Job applications, leave letters, or formal drafts",
    action: "send",
  },
];

export const WelcomeScreen = memo(function WelcomeScreen({
  onSelectPrompt,
  onTriggerUpload,
  onOpenScamChecker,
}: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col items-center text-center">
        <BrandMark size="lg" className="mb-4 shadow-sm" />

        <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Assalam-o-Alaikum, I&apos;m{" "}
          <span className="text-[#01411C] dark:text-emerald-400">PakChat_PK</span>
        </h1>

        <p className="mt-2 max-w-xl text-pretty text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-[15px]">
          Your Smart Multimodal Pakistani AI Assistant — chat naturally in English, Urdu, or Roman Urdu.
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>English &amp; اردو</span>
          <span aria-hidden="true">·</span>
          <span>Image &amp; Video Analysis</span>
          <span aria-hidden="true">·</span>
          <span>Anti-Scam Check</span>
          <span aria-hidden="true">·</span>
          <span>Voice Input &amp; Read-Aloud</span>
        </div>
      </div>

      {/* Prominent Anti-Scam Quick-Action Card + 4 Quick-Start Prompt Cards */}
      <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onOpenScamChecker}
          className="group flex flex-col justify-between rounded-xl border border-amber-300/90 bg-amber-50/75 p-4 text-left transition-all duration-150 hover:border-amber-500/70 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-500/35 dark:bg-amber-500/10 dark:hover:border-amber-400/60 dark:hover:bg-amber-500/15 sm:col-span-2"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-bold leading-snug text-slate-900 dark:text-white">
                🛡️ Scam / Fake SMS Check Karein
              </div>
              <div className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-amber-100/80">
                Mashkook JazzCash, EasyPaisa, bank SMS ya link paste kar ke asli ya naqli check karein
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-amber-600 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 dark:text-amber-300" />
          </div>
        </button>

        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => {
              if (item.action === "upload") {
                onTriggerUpload();
              } else {
                onSelectPrompt(item.label);
              }
            }}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-all duration-150 hover:border-[#01411C]/45 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-[#111C16] dark:hover:border-emerald-500/50 dark:hover:bg-[#15241C]"
          >
            <div className="flex w-full items-start justify-between gap-3">
              <span className="text-lg leading-none" aria-hidden="true">
                {item.emoji}
              </span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#01411C] dark:text-slate-600 dark:group-hover:text-emerald-400" />
            </div>

            <div className="mt-3">
              <div className="text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {item.label}
              </div>
              <div className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.subtitle}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Subtle Biryani bonus quick link matching prompt variety */}
      <button
        type="button"
        onClick={() => onSelectPrompt("Ghar par aasaan Biryani banane ki recipe")}
        className="mt-5 text-xs font-medium text-slate-500 underline-offset-4 transition-colors hover:text-[#01411C] hover:underline dark:text-slate-400 dark:hover:text-emerald-300"
      >
        🍛 Ghar par aasaan Biryani banane ki recipe →
      </button>
    </div>
  );
});

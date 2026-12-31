import { useEffect } from "react";
import {
  Ambulance,
  Building2,
  ExternalLink,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";

interface EmergencyHelplinesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface HelplineItem {
  name: string;
  number: string;
  tel: string;
  detail: string;
  accent: string;
  icon: typeof Phone;
}

const HELPLINES: HelplineItem[] = [
  {
    name: "FIA Cyber Crime Wing",
    number: "1991",
    tel: "tel:1991",
    detail: "Online fraud & hacking complaint",
    accent: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    icon: ShieldAlert,
  },
  {
    name: "Police Emergency",
    number: "15",
    tel: "tel:15",
    detail: "24/7 immediate police assistance",
    accent: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    icon: ShieldCheck,
  },
  {
    name: "Rescue Emergency",
    number: "1122",
    tel: "tel:1122",
    detail: "Medical, fire & rescue service",
    accent: "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
    icon: Ambulance,
  },
  {
    name: "JazzCash Official Helpline",
    number: "4444",
    tel: "tel:4444",
    detail: "Wallet block & fraud support",
    accent: "bg-emerald-50 text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: Smartphone,
  },
  {
    name: "EasyPaisa Official Helpline",
    number: "3737",
    tel: "tel:3737",
    detail: "Account security & dispute help",
    accent: "bg-emerald-50 text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: Wallet,
  },
  {
    name: "State Bank (SBP) Banking Complaint",
    number: "021-111-727-273",
    tel: "tel:021111727273",
    detail: "Bank complaint & dispute escalation",
    accent: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200",
    icon: Building2,
  },
];

export function EmergencyHelplinesModal({ isOpen, onClose }: EmergencyHelplinesModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-helplines-title"
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#101A15]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/10 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300">
              <Phone className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="emergency-helplines-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Pakistan Emergency &amp; Cyber Crime Helplines
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                One-tap call buttons for official government &amp; banking helplines
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Emergency Helplines"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* Helpline Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {HELPLINES.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.tel}
                  href={item.tel}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition-all hover:border-[#01411C]/45 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-emerald-500/45 dark:hover:bg-emerald-500/10"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-snug text-slate-900 dark:text-white">
                        {item.name}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-bold tracking-tight text-[#01411C] tabular-nums dark:text-emerald-300">
                        {item.number}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {item.detail}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#01411C] text-white transition-transform group-hover:scale-105 dark:bg-emerald-600">
                    <Phone className="h-3.5 w-3.5" />
                  </span>
                </a>
              );
            })}
          </div>

          {/* 3-Step Roman Urdu Guide */}
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/10">
            <h3 className="text-sm font-bold text-[#01411C] dark:text-emerald-200">
              Online Fraud Hone Par Foran Kya Karein
            </h3>
            <ol className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-[11px] font-bold text-white dark:bg-emerald-600">
                  1
                </span>
                <span>
                  Apne <strong>bank ya wallet helpline</strong> (JazzCash 4444, EasyPaisa 3737, ya
                  ATM card ke peeche likhay number) par foran call kar ke account aur card block
                  karwayein.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-[11px] font-bold text-white dark:bg-emerald-600">
                  2
                </span>
                <span>
                  <strong>Saboot mehfooz rakhein:</strong> transaction screenshot, bank SMS,
                  fraudster ka number, WhatsApp chat aur mashkook link save rakhein (delete na
                  karein).
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-[11px] font-bold text-white dark:bg-emerald-600">
                  3
                </span>
                <span>
                  <strong>FIA Cyber Crime 1991</strong> par call karein ya{" "}
                  <a
                    href="https://complaint.fia.gov.pk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-[#01411C] underline underline-offset-2 dark:text-emerald-300"
                  >
                    complaint.fia.gov.pk
                    <ExternalLink className="h-3 w-3" />
                  </a>{" "}
                  par online report darj karein. Bank ke jawab na dene par SBP helpline{" "}
                  <strong>021-111-727-273</strong> par rabta karein.
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* Disclaimer Footer */}
        <div className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-white/10 dark:bg-black/20 sm:px-6">
          <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            Disclaimer: PakChat_PK sirf awami agahi ke liye official numbers faraham karta hai.
            Tamam calls user ke apne mobile network se direct mutaliqa sarkari ya bank idaray ko
            jati hain.
          </p>
        </div>
      </div>
    </div>
  );
}

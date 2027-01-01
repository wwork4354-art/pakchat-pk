import { useEffect } from "react";
import {
  Ambulance,
  Building2,
  ExternalLink,
  Flame,
  HeartHandshake,
  Phone,
  Shield,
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
}

interface HelplineCategory {
  title: string;
  accent: string;
  icon: typeof Phone;
  items: HelplineItem[];
}

const HELPLINE_CATEGORIES: HelplineCategory[] = [
  {
    title: "Security & Law Enforcement",
    accent: "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
    icon: Shield,
    items: [
      { name: "Police Emergency", number: "15", tel: "tel:15" },
      { name: "Pakistan Rangers Helpline", number: "1101", tel: "tel:1101" },
      { name: "Motorway Police", number: "130", tel: "tel:130" },
      { name: "FIA Cyber Crime Helpline", number: "1991", tel: "tel:1991" },
      { name: "Counter Terrorism / CTD", number: "1717", tel: "tel:1717" },
    ],
  },
  {
    title: "Rescue, Fire & Medical",
    accent: "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
    icon: Ambulance,
    items: [
      { name: "Rescue 1122", number: "1122", tel: "tel:1122" },
      { name: "Fire Brigade", number: "16", tel: "tel:16" },
      { name: "Edhi Ambulance", number: "115", tel: "tel:115" },
      { name: "Chhipa Ambulance", number: "1020", tel: "tel:1020" },
      { name: "NIH / Sehat Tahaffuz Health Helpline", number: "1166", tel: "tel:1166" },
    ],
  },
  {
    title: "Women, Child & Human Rights",
    accent: "bg-emerald-50 text-[#01411C] dark:bg-emerald-500/15 dark:text-emerald-300",
    icon: HeartHandshake,
    items: [
      { name: "Madadgar National Helpline", number: "1098", tel: "tel:1098" },
      { name: "Ministry of Human Rights", number: "1099", tel: "tel:1099" },
      { name: "Child Protection Bureau", number: "1121", tel: "tel:1121" },
      { name: "Punjab Women Helpline", number: "1043", tel: "tel:1043" },
    ],
  },
  {
    title: "Public Complaints & Utilities",
    accent: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    icon: Building2,
    items: [
      { name: "Pakistan Citizen Portal / PMDU Complaint", number: "1073", tel: "tel:1073" },
      { name: "Wafaqi Mohtasib / Federal Ombudsman", number: "1055", tel: "tel:1055" },
      { name: "Electricity / WAPDA Complaint", number: "118", tel: "tel:118" },
      { name: "Sui Gas Emergency", number: "1199", tel: "tel:1199" },
    ],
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-helplines-title"
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-[#101A15]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-white/10 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="emergency-helplines-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Pakistan Emergency &amp; Complaint Helplines
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                1-tap direct call buttons for official government, rescue &amp; utility numbers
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
          {HELPLINE_CATEGORIES.map((category) => {
            const Icon = category.icon;
            return (
              <section key={category.title}>
                <div className="mb-2.5 flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${category.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {category.title}
                  </h3>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {category.items.map((item) => (
                    <div
                      key={`${category.title}-${item.number}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-[#01411C]/35 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-emerald-500/35"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold tracking-tight text-[#01411C] tabular-nums dark:text-emerald-300">
                          {item.number}
                        </div>
                      </div>

                      <a
                        href={item.tel}
                        aria-label={`Call ${item.name} at ${item.number}`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#01411C] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5132] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#01411C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span className="whitespace-nowrap">Call Now</span>
                      </a>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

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
                  par online report darj karein. Banking masail ke liye SBP helpline{" "}
                  <a
                    href="tel:021111727273"
                    className="font-semibold text-[#01411C] underline underline-offset-2 dark:text-emerald-300"
                  >
                    021-111-727-273
                  </a>{" "}
                  par rabta karein.
                </span>
              </li>
            </ol>
          </div>
        </div>

        {/* Disclaimer Footer */}
        <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-5 py-3 dark:border-white/10 dark:bg-black/20 sm:px-6">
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

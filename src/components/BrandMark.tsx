import { useState } from "react";
import { EMOJI_SAFE_BRAND_EMBLEM } from "../types/chat";

interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function BrandMark({ size = "sm", className = "" }: BrandMarkProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === "lg"
      ? "h-16 w-16 rounded-2xl p-1.5"
      : size === "md"
        ? "h-10 w-10 rounded-xl p-1"
        : "h-8 w-8 rounded-lg p-0.5";

  if (failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center bg-[#01411C] text-white ${dims} ${className}`}
        aria-label="PakChat_PK emblem"
      >
        <svg viewBox="0 0 36 36" className="h-full w-full" fill="none" aria-hidden="true">
          <path
            d="M23.5 9.2A10 10 0 1 0 26.8 24.4a8.2 8.2 0 1 1-3.3-15.2Z"
            fill="#FFFFFF"
          />
          <polygon
            points="24.5,11 25.4,13.6 28.1,13.6 25.9,15.2 26.8,17.8 24.5,16.2 22.2,17.8 23.1,15.2 20.9,13.6 23.6,13.6"
            fill="#C6A15B"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-slate-200 dark:ring-white/15 ${dims} ${className}`}
    >
      <img
        src={EMOJI_SAFE_BRAND_EMBLEM}
        alt="PakChat_PK"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

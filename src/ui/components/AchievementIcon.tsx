import type { AchievementIconId } from "@/domain/evaluator/progression";
import type { ReactNode } from "react";

interface AchievementIconProps {
  icon: AchievementIconId;
  size?: number;
  className?: string;
  /** Силуэт для закрытого достижения: без внутренних акцентов. */
  locked?: boolean;
}

const EMBLEMS: Record<AchievementIconId, ReactNode> = {
  contract: (
    <>
      <rect x="16" y="10" width="32" height="44" rx="5" />
      <path d="M24 23h16M24 31h12M24 39h8" />
      <path d="M37 43l4 4 8-9" />
    </>
  ),
  star: (
    <>
      <path d="M32 8l7.4 15 16.6 2.4-12 11.7 2.8 16.5L32 45.8 17.2 53.6 20 37.1 8 25.4l16.6-2.4z" />
      <path d="M12 12l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" />
    </>
  ),
  balance: (
    <>
      <path d="M32 10v42M16 52h32M12 22h40" />
      <path d="M32 10l-4 6h8z" />
      <path d="M12 22l-7 13h14zM52 22l-7 13h14z" />
      <path d="M5 35c0 4 3 7 7 7s7-3 7-7M45 35c0 4 3 7 7 7s7-3 7-7" />
    </>
  ),
  budget: (
    <>
      <circle cx="32" cy="32" r="22" />
      <path d="M41 23a12 12 0 100 18" />
      <path d="M22 30h16M22 35h16" />
    </>
  ),
  analysis: (
    <>
      <path d="M10 52h44" />
      <rect x="14" y="34" width="8" height="14" rx="2" />
      <rect x="28" y="26" width="8" height="22" rx="2" />
      <rect x="42" y="18" width="8" height="30" rx="2" />
      <path d="M13 26l10-10 9 5 13-14" />
      <path d="M45 7l5 0 0 5" />
    </>
  ),
  versus: (
    <>
      <circle cx="20" cy="22" r="8" />
      <path d="M8 50c0-9 5-15 12-15s12 6 12 15" />
      <rect x="40" y="15" width="16" height="16" rx="3" />
      <path d="M48 15v-5M44 31v6M52 31v6" />
      <path d="M44 50c0-8 3-13 8-13s8 5 8 13" />
      <path d="M34 24l-4 4 4 4M30 32l4 4-4 4" />
    </>
  ),
  crown: (
    <>
      <path d="M10 46l4-26 11 10 7-16 7 16 11-10 4 26z" />
      <path d="M12 52h40" />
      <circle cx="14" cy="20" r="2.5" />
      <circle cx="32" cy="12" r="2.5" />
      <circle cx="50" cy="20" r="2.5" />
    </>
  ),
};

export function AchievementIcon({
  icon,
  size = 40,
  className,
  locked = false,
}: AchievementIconProps) {
  return (
    <span
      className={`achievement-emblem ${locked ? "achievement-emblem--locked" : ""} ${className ?? ""}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true">
        <g
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={locked ? "none" : "currentColor"}
          fillOpacity="0.12"
        >
          {EMBLEMS[icon]}
        </g>
      </svg>
    </span>
  );
}

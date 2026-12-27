import type { UnitType } from "@/domain/types/units";
import type { ReactNode } from "react";

type UnitSkin =
  | "guardian"
  | "duelist"
  | "arcanist"
  | "scout"
  | "bruiser"
  | "striker"
  | "dummy"
  | "turret"
  | "player"
  | "enemy"
  | "class";

function resolveSkin(unitType: UnitType, unitId: string, name?: string): UnitSkin {
  const haystack = `${unitId} ${name ?? ""}`.toLowerCase();
  if (haystack.includes("guardian") || haystack.includes("страж")) {
    return "guardian";
  }
  if (haystack.includes("duelist") || haystack.includes("дуэлянт")) {
    return "duelist";
  }
  if (haystack.includes("arcanist") || haystack.includes("арканист")) {
    return "arcanist";
  }
  if (haystack.includes("scout") || haystack.includes("разведчик")) {
    return "scout";
  }
  if (haystack.includes("bruiser") || haystack.includes("громила")) {
    return "bruiser";
  }
  if (haystack.includes("striker") || haystack.includes("штурмовик")) {
    return "striker";
  }
  if (haystack.includes("dummy") || haystack.includes("манекен") || unitType === "dummy") {
    return "dummy";
  }
  if (haystack.includes("turret") || haystack.includes("турель") || unitType === "turret") {
    return "turret";
  }
  if (unitType === "class") {
    return "class";
  }
  if (unitType === "player") {
    return "player";
  }
  return "enemy";
}

const SKINS: Record<UnitSkin, ReactNode> = {
  guardian: (
    <>
      <path d="M32 7l20 7v16c0 13-8 22-20 27-12-5-20-14-20-27V14z" />
      <path d="M32 16v30M22 23h20" />
      <path d="M25 36l7 7 7-7" />
    </>
  ),
  duelist: (
    <>
      <circle cx="32" cy="16" r="8" />
      <path d="M22 55c0-13 4-23 10-23s10 10 10 23" />
      <path d="M13 14l11 17M51 14L40 31" />
      <path d="M12 10l4 8M52 10l-4 8" />
    </>
  ),
  arcanist: (
    <>
      <path d="M32 8c-8 5-12 12-12 20v27h24V28c0-8-4-15-12-20z" />
      <circle cx="32" cy="27" r="6" />
      <path d="M32 43l3 5-3 5-3-5z" />
      <path d="M49 12l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" />
    </>
  ),
  scout: (
    <>
      <path d="M32 8c-9 6-13 14-13 23 0 3 1 6 3 8l-7 16h34l-7-16c2-2 3-5 3-8 0-9-4-17-13-23z" />
      <path d="M24 32c4 3 12 3 16 0" />
      <circle cx="27" cy="26" r="1.6" fill="currentColor" />
      <circle cx="37" cy="26" r="1.6" fill="currentColor" />
    </>
  ),
  bruiser: (
    <>
      <circle cx="32" cy="17" r="9" />
      <path d="M10 56c0-16 8-27 22-27s22 11 22 27z" />
      <path d="M10 40l-4 12M54 40l4 12" />
      <path d="M23 31l9 7 9-7" />
    </>
  ),
  striker: (
    <>
      <path d="M32 7l15 12-7 13 7 25H17l7-25-7-13z" />
      <path d="M35 22l-8 13h7l-4 12" />
    </>
  ),
  dummy: (
    <>
      <circle cx="32" cy="24" r="13" />
      <circle cx="32" cy="24" r="7" />
      <circle cx="32" cy="24" r="2" fill="currentColor" />
      <path d="M32 37v18M20 55h24" />
    </>
  ),
  turret: (
    <>
      <path d="M16 52h32l-5-12H21z" />
      <rect x="26" y="20" width="20" height="12" rx="4" />
      <path d="M46 26h11M18 32h18" />
      <circle cx="32" cy="40" r="3" />
      <path d="M20 52v4M44 52v4" />
    </>
  ),
  player: (
    <>
      <circle cx="32" cy="17" r="9" />
      <path d="M14 56c0-15 8-26 18-26s18 11 18 26" />
      <path d="M24 41l8 8 8-8" />
    </>
  ),
  enemy: (
    <>
      <path d="M18 16l6-8 8 5 8-5 6 8v14c0 7-5 12-14 12s-14-5-14-12z" />
      <path d="M12 56c0-15 8-24 20-24s20 9 20 24" />
      <path d="M26 23h4M34 23h4" />
    </>
  ),
  class: (
    <>
      <path d="M32 7l20 13v24L32 57 12 44V20z" />
      <path d="M32 20l10 7v12l-10 7-10-7V27z" />
      <circle cx="32" cy="32" r="4" fill="currentColor" />
    </>
  ),
};

interface UnitAvatarProps {
  unitType: UnitType;
  unitId: string;
  name?: string;
  size?: number;
}

export function UnitAvatar({ unitType, unitId, name, size = 48 }: UnitAvatarProps) {
  const skin = resolveSkin(unitType, unitId, name);
  return (
    <span
      className={`unit-avatar unit-avatar--${skin}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true">
        <g
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="currentColor"
          fillOpacity="0.12"
        >
          {SKINS[skin]}
        </g>
      </svg>
    </span>
  );
}

export function unitArchetypeLabel(unitType: UnitType, unitId: string, name?: string): string {
  const skin = resolveSkin(unitType, unitId, name);
  const labels: Record<UnitSkin, string> = {
    guardian: "Guardian · танк",
    duelist: "Duelist · дуэлянт",
    arcanist: "Arcanist · маг",
    scout: "Scout · разведчик",
    bruiser: "Bruiser · громила",
    striker: "Striker · штурмовик",
    dummy: "Training Dummy",
    turret: "Damage Turret",
    player: "Игровой персонаж",
    enemy: "Противник",
    class: "Класс персонажа",
  };
  return labels[skin];
}

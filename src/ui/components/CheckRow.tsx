import type { CheckResult, CheckVisual } from "@/domain/evaluator/checks";

const TIER_BADGE: Record<"one" | "two" | "three", string> = {
  one: "1★",
  two: "2★",
  three: "3★",
};

interface CheckRowProps {
  check: CheckResult & { tier?: "one" | "two" | "three" };
  variant?: "stars" | "constraint";
}

function percentOf(value: number, scaleMax: number): number {
  if (!Number.isFinite(value) || scaleMax <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (value / scaleMax) * 100));
}

function targetZone(visual: CheckVisual): { left: number; width: number } {
  if (visual.kind === "range") {
    const from = percentOf(visual.min ?? 0, visual.scaleMax);
    const to = percentOf(visual.max ?? visual.scaleMax, visual.scaleMax);
    return { left: Math.min(from, to), width: Math.abs(to - from) };
  }
  if (visual.kind === "atLeast") {
    const from = percentOf(visual.min ?? 0, visual.scaleMax);
    return { left: from, width: 100 - from };
  }
  return { left: 0, width: percentOf(visual.max ?? visual.scaleMax, visual.scaleMax) };
}

/** Строка проверки с целевой зоной и маркером фактического значения. */
export function CheckRow({ check, variant = "stars" }: CheckRowProps) {
  const statusText =
    variant === "constraint"
      ? check.passed
        ? "✓ выполнено"
        : "✗ нарушено"
      : check.passed
        ? "✓"
        : "✗";
  const visual = check.visual;
  const zone = visual ? targetZone(visual) : null;
  const marker = visual ? percentOf(visual.value, visual.scaleMax) : 0;
  return (
    <div className={`check-row ${check.passed ? "check-row--pass" : "check-row--fail"}`}>
      <div className="check-row__main">
        {check.tier && <span className="tier-badge">{TIER_BADGE[check.tier]}</span>}
        <span className="check-row__status">{statusText}</span>
        <span className="check-row__label">{check.label}</span>
        <span className="check-row__values">
          {check.actual} / {check.target}
        </span>
      </div>
      {visual && zone && (
        <div className="check-track" aria-hidden="true">
          <span
            className="check-track__zone"
            style={{ left: `${zone.left}%`, width: `${zone.width}%` }}
          />
          <span className="check-track__marker" style={{ left: `${marker}%` }} />
        </div>
      )}
    </div>
  );
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(100, value));
}

interface StatMeterProps {
  value: number;
  min: number;
  max: number;
  initialValue?: number;
  tone?: "default" | "changed" | "locked";
}

/** Полоса реального значения характеристики с отметкой исходного значения. */
export function StatMeter({ value, min, max, initialValue, tone = "default" }: StatMeterProps) {
  const span = max - min || 1;
  const valuePercent = clampPercent(((value - min) / span) * 100);
  const initialPercent =
    initialValue === undefined ? null : clampPercent(((initialValue - min) / span) * 100);
  const showInitial = initialPercent !== null && Math.abs(initialPercent - valuePercent) > 0.5;
  return (
    <div
      className={`meter meter--${tone}`}
      role="img"
      aria-label={`Значение ${value} на шкале от ${min} до ${max}`}
    >
      <span className="meter__fill" style={{ width: `${valuePercent}%` }} />
      {showInitial && initialPercent !== null && (
        <span className="meter__initial" style={{ left: `${initialPercent}%` }} />
      )}
    </div>
  );
}

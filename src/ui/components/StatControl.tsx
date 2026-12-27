import { allowedValues, normalizeStatValue } from "@/domain/evaluator/configuration";
import { STAT_LABELS, type StatKey } from "@/domain/types/units";
import type { EditableParameter } from "@/schemas/level.schema";
import { useEffect, useState } from "react";

function formatStatValue(stat: StatKey, value: number): string {
  return stat === "armorPenetration" ? value.toFixed(2) : `${value}`;
}

function snapValue(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.min(max, Math.max(min, raw));
  const steps = Math.round((clamped - min) / step);
  const snapped = Math.min(max, min + steps * step);
  return normalizeStatValue(snapped);
}

interface StatControlProps {
  param: EditableParameter;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}

export function StatControl({ param, value, disabled, onChange }: StatControlProps) {
  const values = allowedValues(param.min, param.max, param.step);
  const [text, setText] = useState(formatStatValue(param.stat, value));

  useEffect(() => {
    setText(formatStatValue(param.stat, value));
  }, [param.stat, value]);

  const index = values.findIndex((item) => Math.abs(item - value) < 1e-6);

  const commit = (raw: string) => {
    const parsed = Number(raw.replace(",", "."));
    if (!Number.isFinite(parsed)) {
      setText(formatStatValue(param.stat, value));
      return;
    }
    const snapped = snapValue(parsed, param.min, param.max, param.step);
    onChange(snapped);
    setText(formatStatValue(param.stat, snapped));
  };

  const stepBy = (direction: 1 | -1) => {
    if (index < 0) {
      return;
    }
    const nextIndex = Math.min(values.length - 1, Math.max(0, index + direction));
    onChange(values[nextIndex]);
  };

  return (
    <div className="stat-control">
      <input
        type="range"
        min={param.min}
        max={param.max}
        step={param.step}
        value={value}
        disabled={disabled}
        aria-label={`${STAT_LABELS[param.stat]}: ползунок`}
        onChange={(event) =>
          onChange(snapValue(Number(event.target.value), param.min, param.max, param.step))
        }
      />
      <div className="stat-control__row">
        <button
          type="button"
          className="stepper"
          onClick={() => stepBy(-1)}
          disabled={disabled || index <= 0}
          aria-label="Уменьшить значение"
        >
          −
        </button>
        <input
          type="text"
          inputMode="decimal"
          className="stat-control__value"
          value={text}
          disabled={disabled}
          aria-label={`${STAT_LABELS[param.stat]}: числовое значение`}
          onChange={(event) => setText(event.target.value)}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              commit((event.target as HTMLInputElement).value);
            }
          }}
        />
        <button
          type="button"
          className="stepper"
          onClick={() => stepBy(1)}
          disabled={disabled || index >= values.length - 1}
          aria-label="Увеличить значение"
        >
          +
        </button>
      </div>
      <span className="stat-control__range muted">
        {formatStatValue(param.stat, param.min)}–{formatStatValue(param.stat, param.max)}, шаг{" "}
        {formatStatValue(param.stat, param.step)}
      </span>
    </div>
  );
}

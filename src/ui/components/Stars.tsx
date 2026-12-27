const STAR_SLOTS = ["s1", "s2", "s3", "s4", "s5"] as const;

interface StarsProps {
  stars: number;
  max?: number;
  size?: "sm" | "lg";
}

export function Stars({ stars, max = 3, size = "sm" }: StarsProps) {
  const filled = Math.max(0, Math.min(max, Math.round(stars)));
  return (
    <span className={`stars stars--${size}`} aria-label={`Получено звёзд: ${filled} из ${max}`}>
      {STAR_SLOTS.slice(0, max).map((slot, position) => (
        <span key={slot} className={position < filled ? "star star--filled" : "star"}>
          ★
        </span>
      ))}
    </span>
  );
}

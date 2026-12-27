import type { Recommendation } from "@/domain/evaluator/recommendations";

export function RecommendationList({ recommendations }: { recommendations: Recommendation[] }) {
  return (
    <ul className="recommendation-list">
      {recommendations.map((recommendation) => (
        <li key={`${recommendation.tier}-${recommendation.label}`} className="recommendation-item">
          <span className="tier-badge">
            {recommendation.tier === "blocking"
              ? "!"
              : recommendation.tier === "one"
                ? "1★"
                : recommendation.tier === "two"
                  ? "2★"
                  : "3★"}
          </span>
          <div>
            <strong>{recommendation.label}</strong>
            <p className="muted">{recommendation.hint}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

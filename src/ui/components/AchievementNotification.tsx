import { getAchievement } from "@/domain/evaluator/progression";
import { useEffect } from "react";
import { useProgressStore } from "../state/progressStore";
import { AchievementIcon } from "./AchievementIcon";

const AUTO_DISMISS_MS = 7000;

function ToastCard({
  achievementId,
  dismiss,
}: {
  achievementId: string;
  dismiss: (achievementId: string) => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(achievementId), AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [achievementId, dismiss]);

  const achievement = getAchievement(achievementId);
  if (!achievement) {
    return null;
  }
  return (
    <output className="achievement-toast" aria-live="polite">
      <AchievementIcon icon={achievement.icon} size={48} className="achievement-toast__icon" />
      <div className="achievement-toast__body">
        <span className="achievement-toast__eyebrow">Достижение получено</span>
        <h3>{achievement.title}</h3>
        <p>{achievement.description}</p>
        <span className="achievement-toast__reward">Награда: {achievement.rewardLabel}</span>
      </div>
      <button
        type="button"
        className="achievement-toast__close"
        onClick={() => dismiss(achievementId)}
        aria-label={`Закрыть уведомление: ${achievement.title}`}
      >
        ×
      </button>
    </output>
  );
}

/** Неблокирующие всплывающие уведомления о новых достижениях. */
export function AchievementNotification() {
  const notifications = useProgressStore((state) => state.achievementNotifications);
  const dismiss = useProgressStore((state) => state.dismissAchievementNotification);

  if (notifications.length === 0) {
    return null;
  }
  return (
    <div className="achievement-toast-stack" aria-label="Уведомления о достижениях">
      {notifications.map((notification) => (
        <ToastCard
          key={notification.achievementId}
          achievementId={notification.achievementId}
          dismiss={dismiss}
        />
      ))}
    </div>
  );
}

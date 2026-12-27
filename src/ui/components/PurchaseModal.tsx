import { useProgressStore } from "../state/progressStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";

/** Демонстрационный экран разблокировки полной версии (GDD §13.3, без реальных платежей). */
export function PurchaseModal() {
  const open = useUiStore((state) => state.purchaseModalOpen);
  const pendingLevelId = useUiStore((state) => state.pendingLevelId);
  const closePurchaseModal = useUiStore((state) => state.closePurchaseModal);
  const navigate = useUiStore((state) => state.navigate);
  const unlockFullVersion = useProgressStore((state) => state.unlockFullVersion);
  const openLevel = useWorkspaceStore((state) => state.openLevel);

  if (!open) {
    return null;
  }

  const activate = async () => {
    await unlockFullVersion();
    closePurchaseModal();
    if (pendingLevelId) {
      await openLevel(pendingLevelId);
      navigate("level");
    }
  };

  return (
    <dialog open className="modal-overlay" aria-label="Полная версия">
      <div className="modal modal--small">
        <h2>Полная версия Balance Forge</h2>
        <p>
          Первые три уровня доступны бесплатно. Уровни 4–10 открываются после приобретения полной
          версии.
        </p>
        <p className="muted">
          Это учебная демонстрация: реальная платёжная система не подключена, кнопка ниже активирует
          полную версию в демо-режиме.
        </p>
        <div className="modal__actions">
          <button type="button" className="button button--primary" onClick={() => void activate()}>
            Активировать полную версию (демо)
          </button>
          <button type="button" className="button" onClick={closePurchaseModal}>
            Отмена
          </button>
        </div>
      </div>
    </dialog>
  );
}

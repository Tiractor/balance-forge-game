import { buildCombatLog } from "@/domain/simulation/combat-log";
import type { TaskConfiguration } from "@/domain/simulation/scenarios";
import type { LevelDefinition, TaskDefinition } from "@/schemas/level.schema";

interface CombatLogModalProps {
  level: LevelDefinition;
  task: TaskDefinition;
  config: TaskConfiguration;
  scenarioId: string;
  onClose: () => void;
}

const WINNER_LABELS: Record<"a" | "b" | "draw", string> = {
  a: "победа игрока",
  b: "победа противника",
  draw: "ничья",
};

export function CombatLogModal({ level, task, config, scenarioId, onClose }: CombatLogModalProps) {
  const log = buildCombatLog({
    level,
    task,
    config,
    scenarioId,
    simulationIndex: 0,
  });
  return (
    <dialog open className="modal-overlay" aria-label="Combat Log">
      <div className="modal modal--wide combat-log-modal">
        <header className="results-header">
          <div>
            <h2>Combat Log — пример боя</h2>
            <p className="muted">
              {level.title} · simIndex = 0 · seed {level.seed} · исход: {WINNER_LABELS[log.winner]}{" "}
              за {log.rounds} раундов
            </p>
          </div>
          <button type="button" className="button" onClick={onClose}>
            Закрыть
          </button>
        </header>
        <div className="combat-log-scroll">
          <table className="changes-table combat-log-table">
            <thead>
              <tr>
                <th>Раунд</th>
                <th>Атакующий</th>
                <th>ATK</th>
                <th>DEF</th>
                <th>RNG</th>
                <th>Базовый урон</th>
                <th>Модификаторы</th>
                <th>Итоговый урон</th>
                <th>HP цели</th>
              </tr>
            </thead>
            <tbody>
              {log.entries.map((entry, index) => {
                const modifiers: string[] = [];
                if (entry.comboApplied) modifiers.push("Combo ×1.2");
                if (entry.fortifyApplied) modifiers.push("Fortify −25%");
                return (
                  <tr key={`${entry.round}-${entry.actorId}-${entry.attackIndex}-${index}`}>
                    <td>{entry.round}</td>
                    <td>
                      {entry.actorId} → {entry.targetId}
                    </td>
                    <td>{entry.attack}</td>
                    <td>{entry.defense.toFixed(1)}</td>
                    <td>{entry.rng.toFixed(3)}</td>
                    <td>{entry.baseDamage}</td>
                    <td>{modifiers.length > 0 ? modifiers.join(", ") : "—"}</td>
                    <td>
                      <strong>{entry.damage}</strong>
                    </td>
                    <td>
                      {entry.targetHpBefore} → {entry.targetHpAfter}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted">
          Журнал фиксированного первого боя последовательности preview seed; правила и ключи RNG
          совпадают с симулятором.
        </p>
      </div>
    </dialog>
  );
}

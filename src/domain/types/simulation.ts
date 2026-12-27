import type { Fraction, Seed } from "./brands";
import type { PassiveAbility, UnitStats } from "./units";

/** Максимальная длительность полноценного сражения (LDD v0.2 §1.3). */
export const MAX_ROUNDS = 30;

/** Виды сценарных симуляций (все, кроме матриц, разворачиваются в один сценарий). */
export type ScenarioKind = "duel" | "dummy" | "turret";

/** Игровая сущность, приведённая к виду, нужному боевому ядру. */
export interface CombatUnit {
  id: string;
  stats: UnitStats;
  passiveAbility: PassiveAbility;
}

/** Бин гистограммы TTK: число атак до уничтожения цели и количество наблюдений. */
export interface TtkHistogramBin {
  attacks: number;
  count: number;
}

/** Результат серии симуляций (LDD v0.2 §4.1, LDD v0.3.1). */
export interface SimulationResult {
  totalSimulations: number;
  wins: number;
  losses: number;
  draws: number;
  /** Всегда доля 0..1. */
  winRate: Fraction;
  lossRate: Fraction;
  drawRate: Fraction;
  averageRounds: number;
  averageTtk: number;
  averageDamage: number;
  standardDeviation: number;
  confidenceIntervalLower: Fraction;
  confidenceIntervalUpper: Fraction;
  seed: number;
  /** v0.3: средний урон за атаку по каждому юниту-атакующему. */
  averageDamageDealtByUnitId: Record<string, number>;
  /** v0.3: средний получаемый урон за попадание по каждому юниту. */
  averageDamageReceivedByUnitId: Record<string, number>;
  /** v0.3: распределение TTK (число атак до уничтожения цели). */
  ttkMin: number;
  ttkMax: number;
  ttkMean: number;
  ttkStdDev: number;
  ttkHistogram: TtkHistogramBin[];
}

export interface RunnerOptions {
  levelId: string;
  scenarioId: string;
  simulations: number;
  seed: Seed;
  rRange: readonly [number, number];
  onBatch?: (done: number) => void;
  batchSize?: number;
}

/** Сырые накопители, из которых собирается SimulationResult. */
export interface SimulationAccumulator {
  totalSimulations: number;
  wins: number;
  losses: number;
  draws: number;
  rounds: number[];
  ttkSum: number;
  totalDamage: number;
  totalAttacks: number;
  seed: number;
  /** v0.3: значения TTK по каждой симуляции. */
  ttkValues: number[];
  /** v0.3: суммарный урон по юниту-атакующему. */
  damageDealt: Record<string, number>;
  /** v0.3: суммарный полученный урон по юниту-цели. */
  damageReceived: Record<string, number>;
  /** v0.3: число атак по юниту-атакующему. */
  attacksByUnit: Record<string, number>;
  /** v0.3: число полученных попаданий по юниту-цели. */
  hitsTakenByUnit: Record<string, number>;
}

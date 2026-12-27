import type { ObjectiveDefinition } from "@/schemas/level.schema";

export interface JDistanceParams {
  targetWinRate: number;
  winRateScale: number;
  targetRounds: number;
  roundsScale: number;
  costWeight: number;
  costScale: number;
}

/**
 * Целевая функция уровня 9 (LDD v0.2 §Level 9):
 * J(θ) = ((WR − 0.60)/0.10)² + ((AT − 7)/2)² + 0.1·(C/10)².
 * Меньше — лучше. Порядок операций совпадает с scripts/calibrate.py.
 */
export function computeJ(
  params: JDistanceParams | ObjectiveDefinition,
  winRate: number,
  averageRounds: number,
  cost: number,
): number {
  const winRateTerm = (winRate - params.targetWinRate) / params.winRateScale;
  const roundsTerm = (averageRounds - params.targetRounds) / params.roundsScale;
  const costTerm = cost / params.costScale;
  return (
    winRateTerm * winRateTerm + roundsTerm * roundsTerm + params.costWeight * (costTerm * costTerm)
  );
}

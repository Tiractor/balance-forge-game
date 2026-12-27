/**
 * Офлайн-подбор конфигураций и seed для уровня 7 (v0.3, LDD v0.3.8).
 * Запуск: pnpm tsx scripts/find-level7.ts
 */
import { simulateDuel } from "@/domain/combat/combat";
import { buildSimulationResult } from "@/domain/simulation/build-result";
import { wilsonInterval } from "@/domain/stats/statistics";
import { fraction, seed } from "@/domain/types/brands";
import type { CombatUnit } from "@/domain/types/simulation";
import type { PassiveAbility, UnitStats } from "@/domain/types/units";

const LEVEL_ID = "level-07";
const R_RANGE = [0.75, 1.25] as const;
const TUNING_SEED = 999001;
const TUNING_N = 2000;

function unit(
  id: string,
  stats: { hp: number; attack: number; defense: number; speed: number; pen?: number },
  passiveAbility: PassiveAbility = "none",
): CombatUnit {
  const full: UnitStats = {
    hp: stats.hp,
    attack: stats.attack,
    defense: stats.defense,
    speed: stats.speed,
    armorPenetration: fraction(stats.pen ?? 0),
  };
  return { id, stats: full, passiveAbility };
}

function result(a: CombatUnit, b: CombatUnit, scenarioId: string, seedValue: number, n: number) {
  const acc = simulateDuel(a, b, {
    levelId: LEVEL_ID,
    scenarioId,
    simulations: n,
    seed: seed(seedValue),
    rRange: R_RANGE,
  });
  return buildSimulationResult(acc);
}

interface Requirement {
  scenarioId: string;
  a: CombatUnit;
  b: CombatUnit;
  /** Точки выборки: N -> требуемая максимальная ширина CI (undefined — без ограничения). */
  points: Array<{ n: number; ciMax?: number }>;
}

function satisfies(req: Requirement, seedValue: number): boolean {
  const points = [...req.points].sort((left, right) => left.n - right.n);
  for (const point of points) {
    const r = result(req.a, req.b, req.scenarioId, seedValue, point.n);
    if (r.winRate < 0.55 || r.winRate > 0.65 || r.drawRate > 0.05) {
      return false;
    }
    if (point.ciMax !== undefined) {
      const ci = wilsonInterval(r.winRate, point.n);
      if (ci.width > point.ciMax) {
        return false;
      }
    }
  }
  return true;
}

function trueRate(req: Requirement): { wr: number; dr: number } {
  const r = result(req.a, req.b, req.scenarioId, TUNING_SEED, TUNING_N);
  return { wr: r.winRate, dr: r.drawRate };
}

function search(req: Requirement, seeds: number[]): number | null {
  for (const seedValue of seeds) {
    if (satisfies(req, seedValue)) {
      return seedValue;
    }
  }
  return null;
}

interface Candidate {
  label: string;
  req: Requirement;
}

function buildCandidates(): Candidate[] {
  const guardian = unit("guardian", { hp: 130, attack: 16, defense: 8, speed: 8 }, "fortify");
  const duelist = unit("duelist", { hp: 95, attack: 22, defense: 6, speed: 13 }, "combo");
  const arcanist = unit("arcanist", { hp: 105, attack: 24, defense: 8, speed: 10, pen: 0.3 });

  const candidates: Candidate[] = [];
  for (const hp of [120, 125, 130, 135, 140]) {
    for (const attack of [14, 15, 16]) {
      for (const defense of [10, 12, 14]) {
        for (const speed of [7, 9]) {
          const bruiser = unit("bruiser", { hp, attack, defense, speed });
          candidates.push({
            label: `guardian-bruiser: bruiser ${hp}/${attack}/${defense}/${speed}`,
            req: {
              scenarioId: "guardian-bruiser",
              a: guardian,
              b: bruiser,
              points: [{ n: 700, ciMax: 0.075 }, { n: 600, ciMax: 0.08 }, { n: 200 }],
            },
          });
        }
      }
    }
  }
  for (const hp of [105, 110, 115, 120, 125]) {
    for (const attack of [18, 19, 20, 21]) {
      for (const defense of [5, 6, 8]) {
        for (const speed of [12, 13]) {
          const scout = unit("scout", { hp, attack, defense, speed });
          candidates.push({
            label: `duelist-scout: scout ${hp}/${attack}/${defense}/${speed}`,
            req: {
              scenarioId: "duelist-scout",
              a: duelist,
              b: scout,
              points: [{ n: 600, ciMax: 0.08 }, { n: 500, ciMax: 0.09 }, { n: 200 }],
            },
          });
        }
      }
    }
  }
  for (const hp of [95, 100, 105, 110]) {
    for (const attack of [20, 22, 24]) {
      for (const defense of [5, 7, 9]) {
        for (const speed of [11, 12]) {
          const striker = unit("striker", { hp, attack, defense, speed });
          candidates.push({
            label: `arcanist-striker: striker ${hp}/${attack}/${defense}/${speed}`,
            req: {
              scenarioId: "arcanist-striker",
              a: arcanist,
              b: striker,
              points: [{ n: 500, ciMax: 0.09 }, { n: 200 }],
            },
          });
        }
      }
    }
  }
  return candidates;
}

const RESULT_LIMIT = 5;

function main(): void {
  const seeds: number[] = [];
  for (let value = 207001; value <= 207400; value += 1) {
    seeds.push(value);
  }
  const candidates = buildCandidates();
  const groups = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    const key = candidate.req.scenarioId;
    const list = groups.get(key) ?? [];
    list.push(candidate);
    groups.set(key, list);
  }
  for (const [scenarioId, list] of groups) {
    console.log(`\n=== ${scenarioId} ===`);
    const tuned = list
      .map((candidate) => ({ candidate, ...trueRate(candidate.req) }))
      .filter((item) => item.wr >= 0.57 && item.wr <= 0.63 && item.dr <= 0.02)
      .sort((left, right) => Math.abs(left.wr - 0.6) - Math.abs(right.wr - 0.6))
      .slice(0, 8);
    if (tuned.length === 0) {
      console.log("нет кандидатов, близких к WR 0.6");
      continue;
    }
    let found = 0;
    for (const item of tuned) {
      const foundSeed = search(item.candidate.req, seeds);
      if (foundSeed !== null) {
        const summary = item.candidate.req.points.map((point) => {
          const r = result(
            item.candidate.req.a,
            item.candidate.req.b,
            scenarioId,
            foundSeed,
            point.n,
          );
          const ci = wilsonInterval(r.winRate, point.n).width;
          return `N=${point.n}: WR=${r.winRate.toFixed(3)} CI=${(ci * 100).toFixed(2)} D=${r.drawRate.toFixed(3)}`;
        });
        console.log(
          `${item.candidate.label} | trueWR=${item.wr.toFixed(3)} | seed=${foundSeed} | ${summary.join(" ; ")}`,
        );
        found += 1;
        if (found >= RESULT_LIMIT) {
          break;
        }
      }
    }
    if (found === 0) {
      console.log("решений по seed не найдено");
    }
  }
}

main();

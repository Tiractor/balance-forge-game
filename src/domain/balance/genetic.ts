import type { StatKey } from "@/domain/types/units";

/** Пространство значений одного гена (редактируемый параметр юнита). */
export interface GeneSpace {
  unitId: string;
  stat: StatKey;
  values: readonly number[];
}

export interface GeneticOptions {
  spaces: readonly GeneSpace[];
  populationSize: number;
  maxGenerations: number;
  elitism: number;
  crossoverProbability: number;
  mutationProbability: number;
  stagnationGenerations: number;
  stagnationEpsilon: number;
  /** Поток случайных чисел GA (mulberry32); не связан с RNG симулятора. */
  random: () => number;
  /** Целевая функция J: меньше — лучше. */
  evaluate: (genome: readonly number[]) => number;
  onProgress?: (done: number, total: number, generation: number, best: number) => void;
}

export interface GeneticResult {
  bestGenome: number[];
  bestValue: number;
  generations: number;
  history: number[];
  evaluations: number;
  stopReason: "max-generations" | "stagnation";
}

interface Individual {
  genome: number[];
  value: number;
}

/**
 * Генетический алгоритм уровня 9 (LDD v0.2 §Level 9):
 * популяция 20, до 15 поколений, элитизм 2, скрещивание 0.8, мутация 0.1,
 * остановка при стагнации лучшего J (улучшение ≤ 0.001 пять поколений подряд).
 * Гены — индексы допустимых значений параметра; оператор отбора — турнир.
 */
export function runGenetic(options: GeneticOptions): GeneticResult {
  const { spaces, random } = options;
  if (spaces.length === 0) {
    throw new Error("Нет генов для оптимизации");
  }
  for (const space of spaces) {
    if (space.values.length === 0) {
      throw new Error(`Пустое пространство значений для ${space.unitId}.${space.stat}`);
    }
  }

  const populationSize = options.populationSize;
  const maxGenerations = options.maxGenerations;
  const elitism = Math.min(options.elitism, populationSize);
  const totalBudget = populationSize * maxGenerations;
  let evaluations = 0;

  const randomGenome = (): number[] =>
    spaces.map((space) => Math.floor(random() * space.values.length));

  const evaluate = (genome: number[]): number => {
    evaluations += 1;
    return options.evaluate(genome);
  };

  const report = (generation: number, best: number) => {
    options.onProgress?.(Math.min(evaluations, totalBudget), totalBudget, generation, best);
  };

  let population: Individual[] = [];
  for (let index = 0; index < populationSize; index += 1) {
    const genome = randomGenome();
    population.push({ genome, value: evaluate(genome) });
  }
  population.sort((left, right) => left.value - right.value);

  let best: Individual = { genome: [...population[0].genome], value: population[0].value };
  let generation = 1;
  const history: number[] = [best.value];
  report(generation, best.value);

  let stagnation = 0;
  let stopReason: GeneticResult["stopReason"] = "max-generations";

  while (generation < maxGenerations) {
    const next: Individual[] = [];
    for (let index = 0; index < elitism; index += 1) {
      next.push({ genome: [...population[index].genome], value: population[index].value });
    }

    const tournament = (): Individual => {
      const first = population[Math.floor(random() * population.length)];
      const second = population[Math.floor(random() * population.length)];
      return first.value <= second.value ? first : second;
    };

    while (next.length < populationSize) {
      const parentA = tournament();
      const parentB = tournament();
      let childGenome: number[];
      if (random() < options.crossoverProbability) {
        // Равномерное скрещивание: каждый ген независимо от одного из родителей.
        childGenome = parentA.genome.map((gene, geneIndex) =>
          random() < 0.5 ? gene : parentB.genome[geneIndex],
        );
      } else {
        childGenome = [...parentA.genome];
      }
      childGenome = childGenome.map((gene, geneIndex) =>
        random() < options.mutationProbability
          ? Math.floor(random() * spaces[geneIndex].values.length)
          : gene,
      );
      next.push({ genome: childGenome, value: evaluate(childGenome) });
    }

    generation += 1;
    population = next.sort((left, right) => left.value - right.value);

    const previousBest = best.value;
    if (population[0].value < best.value) {
      best = { genome: [...population[0].genome], value: population[0].value };
    }
    const improvement = previousBest - best.value;
    if (improvement <= options.stagnationEpsilon) {
      stagnation += 1;
    } else {
      stagnation = 0;
    }
    history.push(best.value);
    report(generation, best.value);

    if (stagnation >= options.stagnationGenerations) {
      stopReason = "stagnation";
      break;
    }
  }

  return {
    bestGenome: best.genome,
    bestValue: best.value,
    generations: generation,
    history,
    evaluations,
    stopReason,
  };
}

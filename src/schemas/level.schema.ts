import { fraction } from "@/domain/types/brands";
import { STAT_GLOBAL_RANGES } from "@/domain/types/units";
import { z } from "zod";

const EPS = 1e-6;

export const statKeySchema = z.enum(["hp", "attack", "defense", "speed", "armorPenetration"]);

export const unitStatsSchema = z.object({
  hp: z.number().int().min(1).max(250),
  attack: z.number().int().min(0).max(40),
  defense: z.number().int().min(0).max(60),
  speed: z.number().int().min(0).max(20),
  armorPenetration: z
    .number()
    .min(0)
    .max(0.5)
    .transform((value) => fraction(value)),
});

export const unitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  unitType: z.enum(["player", "enemy", "dummy", "turret", "class"]),
  stats: unitStatsSchema,
  passiveAbility: z.enum(["none", "fortify", "combo"]).default("none"),
  /** v0.3: DEF выводится из DEF другого юнита: clamp(DEF(unitId) + offset, 0, 60). */
  derivedDefense: z
    .object({
      unitId: z.string().min(1),
      offset: z.number().int(),
    })
    .optional(),
});

export const editableParameterSchema = z.object({
  unitId: z.string().min(1),
  stat: statKeySchema,
  min: z.number(),
  max: z.number(),
  step: z.number().positive(),
});

const duelScenarioSchema = z.object({
  kind: z.literal("duel"),
  a: z.string().min(1),
  b: z.string().min(1),
});

const dummyScenarioSchema = z.object({
  kind: z.literal("dummy"),
  attacker: z.string().min(1),
  dummy: z.string().min(1),
});

const turretScenarioSchema = z.object({
  kind: z.literal("turret"),
  target: z.string().min(1),
  turret: z.string().min(1),
});

const duelSequenceScenarioSchema = z.object({
  kind: z.literal("duel-sequence"),
  encounters: z
    .array(
      z.object({
        id: z.string().min(1),
        a: z.string().min(1),
        b: z.string().min(1),
      }),
    )
    .min(1),
});

const pvpMatrixScenarioSchema = z.object({
  kind: z.literal("pvp-matrix"),
  pairings: z.array(z.tuple([z.string().min(1), z.string().min(1)])).min(1),
});

const pveMatrixScenarioSchema = z.object({
  kind: z.literal("pve-matrix"),
  classes: z.array(z.string().min(1)).min(1),
  enemies: z.array(z.string().min(1)).min(1),
});

/** v0.3: группа независимых сценариев (child duel или child dummy). */
const scenarioGroupScenarioSchema = z.object({
  kind: z.literal("scenario-group"),
  scenarios: z
    .array(
      z
        .object({
          id: z.string().min(1),
          kind: z.enum(["duel", "dummy"]),
          a: z.string().min(1).optional(),
          b: z.string().min(1).optional(),
          attacker: z.string().min(1).optional(),
          dummy: z.string().min(1).optional(),
        })
        .superRefine((child, ctx) => {
          if (child.kind === "duel") {
            if (!child.a || !child.b) {
              ctx.addIssue({ code: z.ZodIssueCode.custom, message: "duel-child требует a и b" });
            }
          } else if (!child.attacker || !child.dummy) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "dummy-child требует attacker и dummy",
            });
          }
        }),
    )
    .min(1),
});

export const scenarioDefinitionSchema = z.discriminatedUnion("kind", [
  duelScenarioSchema,
  dummyScenarioSchema,
  turretScenarioSchema,
  duelSequenceScenarioSchema,
  pvpMatrixScenarioSchema,
  pveMatrixScenarioSchema,
  scenarioGroupScenarioSchema,
]);

/** Необязательная диагностическая подсказка (LDD v0.3.12): направление анализа без точных значений. */
const diagnosticHintSchema = z.string().min(1).optional();

export const checkSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("range"),
    metric: z.string().min(1),
    min: z.number(),
    max: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("atLeast"),
    metric: z.string().min(1),
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("atMost"),
    metric: z.string().min(1),
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("equals"),
    metric: z.string().min(1),
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("allInRange"),
    metrics: z.array(z.string().min(1)).min(1),
    min: z.number(),
    max: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("maxDifference"),
    metrics: z.array(z.string().min(1)).min(2),
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("strictlyDescending"),
    metrics: z.array(z.string().min(1)).min(2),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("unitStatGreater"),
    unitA: z.string().min(1),
    stat: statKeySchema,
    unitB: z.string().min(1),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("unitStatAtLeast"),
    unit: z.string().min(1),
    stat: statKeySchema,
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("costAtMost"),
    value: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("costWithinReference"),
    key: z.enum(["minCost", "costReference"]),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  z.object({
    type: z.literal("objectiveWithinReference"),
    epsilon: z.number(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
  /** v0.3: блокирующее ограничение по количеству изменённых характеристик. */
  z.object({
    type: z.literal("patchSlotsAtMost"),
    value: z.number().int().positive(),
    label: z.string().min(1),
    diagnosticHint: diagnosticHintSchema,
  }),
]);

export const objectiveSchema = z.object({
  type: z.literal("j-distance"),
  targetWinRate: z.number(),
  winRateScale: z.number().positive(),
  targetRounds: z.number(),
  roundsScale: z.number().positive(),
  costWeight: z.number(),
  costScale: z.number().positive(),
});

export const referencesSchema = z.object({
  minCost: z.number().optional(),
  costReference: z.number().optional(),
  jReference: z.number().optional(),
});

export const starConditionsSchema = z.object({
  one: z.array(checkSchema).min(1),
  two: z.array(checkSchema).default([]),
  three: z.array(checkSchema).default([]),
});

function isAligned(value: number, step: number): boolean {
  const ratio = value / step;
  return Math.abs(ratio - Math.round(ratio)) < EPS;
}

function scenarioUnitIds(scenario: ScenarioDefinition): string[] {
  switch (scenario.kind) {
    case "duel":
      return [scenario.a, scenario.b];
    case "dummy":
      return [scenario.attacker, scenario.dummy];
    case "turret":
      return [scenario.target, scenario.turret];
    case "duel-sequence":
      return scenario.encounters.flatMap((encounter) => [encounter.a, encounter.b]);
    case "pvp-matrix":
      return scenario.pairings.flat();
    case "pve-matrix":
      return [...scenario.classes, ...scenario.enemies];
    case "scenario-group":
      return scenario.scenarios.flatMap((child) =>
        child.kind === "duel"
          ? [child.a ?? "", child.b ?? ""]
          : [child.attacker ?? "", child.dummy ?? ""],
      );
  }
}

/** Идентификаторы дочерних сценариев группы (для testPlan / диагностики). */
export function scenarioChildIds(scenario: ScenarioDefinition): string[] {
  return scenario.kind === "scenario-group" ? scenario.scenarios.map((child) => child.id) : [];
}

function checkUnitIds(check: CheckDefinition): string[] {
  switch (check.type) {
    case "unitStatGreater":
      return [check.unitA, check.unitB];
    case "unitStatAtLeast":
      return [check.unit];
    default:
      return [];
  }
}

export const taskSchema = z
  .object({
    taskId: z.string().min(1),
    title: z.string().min(1),
    description: z.string().default(""),
    units: z.array(unitSchema).min(1),
    editableParameters: z.array(editableParameterSchema).default([]),
    scenario: scenarioDefinitionSchema,
    constraints: z.array(checkSchema).default([]),
    starConditions: starConditionsSchema,
    objective: objectiveSchema.optional(),
    references: referencesSchema.default({}),
  })
  .superRefine((task, ctx) => {
    const addIssue = (message: string) => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Задача "${task.taskId}": ${message}` });
    };

    const unitsById = new Map(task.units.map((unit) => [unit.id, unit]));
    if (unitsById.size !== task.units.length) {
      addIssue("дублирующиеся id юнитов");
    }

    for (const unitId of scenarioUnitIds(task.scenario)) {
      if (!unitsById.has(unitId)) {
        addIssue(`сценарий ссылается на неизвестный юнит "${unitId}"`);
      }
    }

    if (task.scenario.kind === "scenario-group") {
      const childIds = task.scenario.scenarios.map((child) => child.id);
      if (new Set(childIds).size !== childIds.length) {
        addIssue("scenario-group: дублирующиеся id дочерних сценариев");
      }
    }

    for (const unit of task.units) {
      if (!unit.derivedDefense) {
        continue;
      }
      if (!unitsById.has(unit.derivedDefense.unitId)) {
        addIssue(
          `derivedDefense юнита "${unit.id}" ссылается на неизвестный юнит "${unit.derivedDefense.unitId}"`,
        );
      }
      if (unit.derivedDefense.unitId === unit.id) {
        addIssue(`derivedDefense юнита "${unit.id}" не может ссылаться на себя`);
      }
    }

    const seenParams = new Set<string>();
    for (const param of task.editableParameters) {
      const unit = unitsById.get(param.unitId);
      if (!unit) {
        addIssue(`editableParameters ссылается на неизвестный юнит "${param.unitId}"`);
        continue;
      }
      if (unit.derivedDefense && param.stat === "defense") {
        addIssue(
          `DEF юнита "${unit.id}" вычисляется через derivedDefense и не может редактироваться`,
        );
      }
      const paramKey = `${param.unitId}:${param.stat}`;
      if (seenParams.has(paramKey)) {
        addIssue(`дублирующийся редактируемый параметр ${paramKey}`);
      }
      seenParams.add(paramKey);

      const globalRange = STAT_GLOBAL_RANGES[param.stat];
      if (param.min > param.max) {
        addIssue(`у параметра ${paramKey} min > max`);
      }
      if (param.min < globalRange.min - EPS || param.max > globalRange.max + EPS) {
        addIssue(`параметр ${paramKey} выходит за общий диапазон`);
      }
      if (!isAligned(param.max - param.min, param.step)) {
        addIssue(`диапазон параметра ${paramKey} не кратен шагу`);
      }
      const initial = unit.stats[param.stat];
      if (initial < param.min - EPS || initial > param.max + EPS) {
        addIssue(`начальное значение параметра ${paramKey} вне диапазона`);
      }
      if (!isAligned(initial - param.min, param.step)) {
        addIssue(`начальное значение параметра ${paramKey} не выровнено по шагу`);
      }
    }

    const allChecks = [
      ...task.constraints,
      ...task.starConditions.one,
      ...task.starConditions.two,
      ...task.starConditions.three,
    ];
    for (const check of allChecks) {
      for (const unitId of checkUnitIds(check)) {
        if (!unitsById.has(unitId)) {
          addIssue(`проверка "${check.label}" ссылается на неизвестный юнит "${unitId}"`);
        }
      }
      if (check.type === "costWithinReference" && task.references[check.key] === undefined) {
        addIssue(`не задано references.${check.key} для "${check.label}"`);
      }
      if (check.type === "objectiveWithinReference") {
        if (task.references.jReference === undefined) {
          addIssue(`не задано references.jReference для "${check.label}"`);
        }
        if (!task.objective) {
          addIssue(`не задан objective для "${check.label}"`);
        }
      }
      if ((check.type === "range" || check.type === "allInRange") && check.min > check.max) {
        addIssue(`проверка "${check.label}" имеет min > max`);
      }
    }
  });

export const geneticSettingsSchema = z.object({
  populationSize: z.number().int().min(2),
  maxGenerations: z.number().int().min(1),
  elitism: z.number().int().min(0),
  crossoverProbability: z.number().min(0).max(1),
  mutationProbability: z.number().min(0).max(1),
  candidateSimulations: z.number().int().positive(),
  stagnationGenerations: z.number().int().positive(),
  stagnationEpsilon: z.number().nonnegative(),
});

/** v0.3: лимит изменённых характеристик (Patch Slots, LDD v0.3.3). */
export const patchSlotsSchema = z.object({
  limit: z.number().int().positive(),
  scope: z.enum(["task", "level"]),
  label: z.string().min(1).optional(),
});

export const diagnosticMaterialKindSchema = z.enum([
  "combat-report",
  "combat-log",
  "ttk-report",
  "armor-profile",
  "patch-budget",
  "test-report",
  "class-balance",
  "matchup-report",
  "test-planning",
  "optimization-history",
  "difficulty-report",
  "balance-report",
  "release-report",
  "tester-comment",
]);

export const diagnosticMaterialSchema = z.object({
  id: z.string().min(1),
  kind: diagnosticMaterialKindSchema,
  title: z.string().min(1),
  description: z.string().default(""),
  text: z.string().default(""),
  taskId: z.string().min(1).optional(),
  scenarioIds: z.array(z.string().min(1)).optional(),
  showHistogram: z.boolean().optional(),
});

export const diagnosticQuestionSchema = z
  .object({
    id: z.string().min(1),
    prompt: z.string().min(1),
    options: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).min(2),
    /** Для уровня 1 — правильный вариант; для гипотез уровня 6 не задаётся. */
    correctOptionId: z.string().min(1).optional(),
    correctFeedback: z.string().default(""),
    incorrectFeedback: z.string().default(""),
  })
  .superRefine((question, ctx) => {
    if (
      question.correctOptionId !== undefined &&
      !question.options.some((option) => option.id === question.correctOptionId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "correctOptionId отсутствует среди вариантов",
      });
    }
  });

export const phaseStageSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  requirement: z.enum([
    "none",
    "diagnostics-viewed",
    "hypothesis-selected",
    "patch-created",
    "preview-completed",
  ]),
});

export const phasesSchema = z.object({
  stages: z.array(phaseStageSchema).min(1),
});

export const testPlanScenarioSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  priority: z.enum(["critical", "normal", "low"]),
  seed: z.number().int(),
  ciTwoStars: z.number().positive().optional(),
  ciThreeStars: z.number().positive().optional(),
});

export const testPlanSchema = z.object({
  pilotN: z.number().int().positive(),
  budget: z.number().int().positive(),
  minAdditional: z.number().int().positive(),
  minTotalSample: z.number().int().positive(),
  allocationStep: z.number().int().positive(),
  scenarios: z.array(testPlanScenarioSchema).min(1),
});

export const simulationSettingsSchema = z
  .object({
    previewCount: z.number().int().positive(),
    evaluationCount: z.number().int().positive(),
    rRange: z.tuple([z.number().positive(), z.number().positive()]),
    evaluationSeed: z.number().int(),
    trainingSeed: z.number().int().optional(),
    gaSeed: z.number().int().optional(),
    /** v0.3: распределение QA Credits (уровень 7). */
    testPlan: testPlanSchema.optional(),
  })
  .superRefine((settings, ctx) => {
    if (settings.rRange[0] > settings.rRange[1]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "rRange: минимум больше максимума",
      });
    }
    const plan = settings.testPlan;
    if (plan) {
      if (plan.minAdditional % plan.allocationStep !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "testPlan: minAdditional должен быть кратен allocationStep",
        });
      }
      if (plan.minAdditional > plan.budget) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "testPlan: minAdditional больше бюджета",
        });
      }
      if (plan.pilotN + plan.minAdditional < plan.minTotalSample) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "testPlan: pilotN + minAdditional меньше minTotalSample",
        });
      }
      const minTotal = plan.minAdditional * plan.scenarios.length;
      if (minTotal > plan.budget) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "testPlan: минимальное распределение превышает бюджет",
        });
      }
      const ids = new Set(plan.scenarios.map((scenario) => scenario.id));
      if (ids.size !== plan.scenarios.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "testPlan: дублирующиеся id сценариев",
        });
      }
    }
  });

export const levelSchema = z
  .object({
    levelId: z.string().min(1),
    title: z.string().min(1),
    chapterId: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    customer: z.string().default(""),
    description: z.string().min(1),
    problem: z.string().default(""),
    tutorialText: z.string().default(""),
    /** v0.3: Project Context — контекст текущего состояния игровой системы. */
    projectContext: z.string().default(""),
    estimatedMinutes: z.string().default(""),
    requiresFullVersion: z.boolean().default(false),
    seed: z.number().int(),
    simulation: simulationSettingsSchema,
    genetic: geneticSettingsSchema.optional(),
    aggregation: z.enum(["single", "min"]).default("single"),
    /** v0.3: диагностические материалы, вопрос-гипотеза, Patch Slots, фазы. */
    diagnostics: z.array(diagnosticMaterialSchema).default([]),
    diagnosticQuestion: diagnosticQuestionSchema.optional(),
    patchSlots: patchSlotsSchema.optional(),
    phases: phasesSchema.optional(),
    tasks: z.array(taskSchema).min(1),
  })
  .superRefine((level, ctx) => {
    const addIssue = (message: string) => {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Уровень "${level.levelId}": ${message}`,
      });
    };
    const taskIds = new Set(level.tasks.map((task) => task.taskId));
    if (taskIds.size !== level.tasks.length) {
      addIssue("дублирующиеся taskId");
    }
    if (level.aggregation === "single" && level.tasks.length !== 1) {
      addIssue("агрегация single требует ровно одну задачу");
    }
    if (level.genetic) {
      if (level.simulation.trainingSeed === undefined || level.simulation.gaSeed === undefined) {
        addIssue("для genetic обязательны simulation.trainingSeed и simulation.gaSeed");
      }
    }

    const diagnosticIds = new Set<string>();
    for (const material of level.diagnostics) {
      if (diagnosticIds.has(material.id)) {
        addIssue(`дублирующийся id диагностического материала "${material.id}"`);
      }
      diagnosticIds.add(material.id);
      if (material.taskId !== undefined && !taskIds.has(material.taskId)) {
        addIssue(`диагностический материал "${material.id}" ссылается на неизвестный taskId`);
      }
    }

    if (level.patchSlots && level.patchSlots.scope === "task" && level.tasks.length > 1) {
      addIssue("patchSlots.scope = task недопустим для уровня с несколькими задачами");
    }
    for (const task of level.tasks) {
      for (const constraint of task.constraints) {
        if (constraint.type === "patchSlotsAtMost" && !level.patchSlots) {
          addIssue(`проверка "${constraint.label}" требует patchSlots на уровне`);
        }
      }
    }

    const testPlan = level.simulation.testPlan;
    if (testPlan) {
      const groupScenario = level.tasks.find(
        (task) => task.scenario.kind === "scenario-group",
      )?.scenario;
      const childIds =
        groupScenario?.kind === "scenario-group"
          ? [...new Set(groupScenario.scenarios.map((child) => child.id))]
          : [];
      for (const planScenario of testPlan.scenarios) {
        if (!childIds.includes(planScenario.id)) {
          addIssue(`testPlan ссылается на неизвестный сценарий "${planScenario.id}"`);
        }
      }
      for (const childId of childIds) {
        if (!testPlan.scenarios.some((item) => item.id === childId)) {
          addIssue(`сценарий группы "${childId}" отсутствует в testPlan`);
        }
      }
      if (level.tasks.some((task) => task.editableParameters.length > 0)) {
        addIssue("testPlan применяется к уровням без редактируемых параметров");
      }
    }
  });

export type EditableParameter = z.infer<typeof editableParameterSchema>;
export type ScenarioDefinition = z.infer<typeof scenarioDefinitionSchema>;
export type CheckDefinition = z.infer<typeof checkSchema>;
export type ObjectiveDefinition = z.infer<typeof objectiveSchema>;
export type References = z.infer<typeof referencesSchema>;
export type StarConditions = z.infer<typeof starConditionsSchema>;
export type TaskDefinition = z.infer<typeof taskSchema>;
export type GeneticSettings = z.infer<typeof geneticSettingsSchema>;
export type SimulationSettings = z.infer<typeof simulationSettingsSchema>;
export type PatchSlots = z.infer<typeof patchSlotsSchema>;
export type DiagnosticMaterial = z.infer<typeof diagnosticMaterialSchema>;
export type DiagnosticQuestion = z.infer<typeof diagnosticQuestionSchema>;
export type PhaseStage = z.infer<typeof phaseStageSchema>;
export type TestPlanScenario = z.infer<typeof testPlanScenarioSchema>;
export type TestPlanDefinition = z.infer<typeof testPlanSchema>;
export type LevelDefinition = z.infer<typeof levelSchema>;

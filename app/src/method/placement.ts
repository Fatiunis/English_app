import bankJson from './content/placement.json';
import { SUBLEVEL_DIFFICULTY, levelOf, shiftSublevel, sublevelForTheta } from './levels';
import type {
  AreaEstimate,
  PlacementArea,
  PlacementItem,
  PlacementResult,
  PlacementState,
  SelfAssessment,
} from './types';

/**
 * Prueba de nivel adaptativa (opción múltiple: vocabulario, gramática,
 * escucha y lectura).
 *
 * Modelo de Rasch: P(acierto) = 1 / (1 + e^-(theta - b)).
 * Después de cada respuesta se estima theta por área con EAP (promedio de la
 * distribución posterior sobre una rejilla), y la siguiente pregunta es la
 * de dificultad más cercana a esa estimación. Ver docs/metodo/README.md.
 */

export const DEFAULT_BANK = bankJson as PlacementItem[];

export const AREAS: readonly PlacementArea[] = ['vocabulary', 'grammar', 'reading', 'listening'];

/** Preguntas mínimas y máximas por área. */
export const MIN_PER_AREA = 4;
export const MAX_PER_AREA = 7;
/** Se cierra un área antes del máximo si el error estándar baja de esto. */
export const TARGET_SE = 0.55;
/** Desviación de la distribución inicial (incertidumbre antes de empezar). */
export const PRIOR_SD = 1.5;

const PRIOR_BY_SELF: Record<SelfAssessment, number> = {
  never: SUBLEVEL_DIFFICULTY['A1.1'],
  basic: SUBLEVEL_DIFFICULTY['A2.1'],
  intermediate: SUBLEVEL_DIFFICULTY['B1.2'],
  advanced: SUBLEVEL_DIFFICULTY['B2.2'],
};
/** Sin autoevaluación se empieza en A2. */
const DEFAULT_PRIOR = SUBLEVEL_DIFFICULTY['A2.1'];

const GRID: number[] = Array.from({ length: 101 }, (_, i) => -5 + i * 0.1);

export function startPlacement(opts: { selfAssessment?: SelfAssessment } = {}): PlacementState {
  const priorMean = opts.selfAssessment ? PRIOR_BY_SELF[opts.selfAssessment] : DEFAULT_PRIOR;
  const fresh = (): AreaEstimate => ({ theta: priorMean, se: PRIOR_SD, answered: 0, correct: 0 });
  return {
    version: 1,
    selfAssessment: opts.selfAssessment,
    priorMean,
    answers: [],
    areas: { vocabulary: fresh(), grammar: fresh(), reading: fresh(), listening: fresh() },
  };
}

/** Siguiente pregunta, o null si la prueba terminó. */
export function nextItem(state: PlacementState, bank: PlacementItem[] = DEFAULT_BANK): PlacementItem | null {
  const area = nextArea(state, bank);
  if (!area) return null;
  const used = new Set(state.answers.map((a) => a.itemId));
  const theta = state.areas[area].theta;
  let best: PlacementItem | null = null;
  let bestGap = Infinity;
  for (const item of bank) {
    if (item.area !== area || used.has(item.id)) continue;
    const gap = Math.abs(item.difficulty - theta);
    if (gap < bestGap - 1e-9 || (Math.abs(gap - bestGap) <= 1e-9 && best && item.id < best.id)) {
      best = item;
      bestGap = gap;
    }
  }
  return best;
}

/** Registra una respuesta y devuelve el estado nuevo (no modifica el anterior). */
export function answer(
  state: PlacementState,
  itemId: string,
  choice: number,
  durationMs?: number,
  bank: PlacementItem[] = DEFAULT_BANK,
): PlacementState {
  const item = bank.find((i) => i.id === itemId);
  if (!item) throw new Error(`Pregunta desconocida: ${itemId}`);
  if (state.answers.some((a) => a.itemId === itemId)) return state;
  const correct = choice === item.answer;
  const answers = [
    ...state.answers,
    { itemId, area: item.area, difficulty: item.difficulty, choice, correct, durationMs },
  ];
  const areas = { ...state.areas, [item.area]: estimate(answers.filter((a) => a.area === item.area), state.priorMean) };
  return { ...state, answers, areas };
}

export function isFinished(state: PlacementState, bank: PlacementItem[] = DEFAULT_BANK): boolean {
  return nextArea(state, bank) === null;
}

/** Progreso aproximado de 0 a 1, para la barra de la pantalla. */
export function progress(state: PlacementState, bank: PlacementItem[] = DEFAULT_BANK): number {
  if (isFinished(state, bank)) return 1;
  return Math.min(0.95, state.answers.length / (AREAS.length * ((MIN_PER_AREA + MAX_PER_AREA) / 2)));
}

export function result(state: PlacementState): PlacementResult {
  const byArea = {} as PlacementResult['byArea'];
  let sum = 0;
  let weakestArea: PlacementArea = AREAS[0];
  for (const area of AREAS) {
    const est = state.areas[area];
    byArea[area] = { ...est, sublevel: sublevelForTheta(est.theta) };
    sum += est.theta;
    if (est.theta < state.areas[weakestArea].theta) weakestArea = area;
  }
  const sublevel = sublevelForTheta(sum / AREAS.length);
  const startSublevel = shiftSublevel(sublevel, -1);
  return {
    level: levelOf(sublevel),
    sublevel,
    startSublevel,
    startLevel: levelOf(startSublevel),
    byArea,
    weakestArea,
    answers: state.answers,
  };
}

// ---------- internos ----------

function nextArea(state: PlacementState, bank: PlacementItem[]): PlacementArea | null {
  const used = new Set(state.answers.map((a) => a.itemId));
  let pick: PlacementArea | null = null;
  for (const area of AREAS) {
    const est = state.areas[area];
    const left = bank.some((i) => i.area === area && !used.has(i.id));
    const done = !left || est.answered >= MAX_PER_AREA || (est.answered >= MIN_PER_AREA && est.se < TARGET_SE);
    if (done) continue;
    if (!pick || est.answered < state.areas[pick].answered) pick = area;
  }
  return pick;
}

/** Estimación EAP de theta con distribución inicial normal. */
export function estimate(
  answers: { difficulty: number; correct: boolean }[],
  priorMean: number,
  priorSd: number = PRIOR_SD,
): AreaEstimate {
  const logW = GRID.map((t) => {
    let l = -((t - priorMean) ** 2) / (2 * priorSd * priorSd);
    for (const a of answers) {
      const p = 1 / (1 + Math.exp(-(t - a.difficulty)));
      l += Math.log(a.correct ? p : 1 - p);
    }
    return l;
  });
  const max = Math.max(...logW);
  const w = logW.map((l) => Math.exp(l - max));
  const total = w.reduce((s, x) => s + x, 0);
  let mean = 0;
  GRID.forEach((t, i) => (mean += (t * (w.at(i) ?? 0)) / total));
  let variance = 0;
  GRID.forEach((t, i) => (variance += ((t - mean) ** 2 * (w.at(i) ?? 0)) / total));
  return {
    theta: round(mean),
    se: round(Math.sqrt(variance)),
    answered: answers.length,
    correct: answers.filter((a) => a.correct).length,
  };
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}

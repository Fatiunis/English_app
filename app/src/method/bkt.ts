import type { BktParams } from './types';

/**
 * Rastreo bayesiano del conocimiento (BKT).
 * https://en.wikipedia.org/wiki/Bayesian_knowledge_tracing
 */

export const DEFAULT_BKT: Readonly<BktParams> = {
  p_init: 0.2,
  p_transit: 0.15,
  p_slip: 0.1,
  p_guess: 0.2,
};

/** Dominio a partir del cual la habilidad pasa a repaso espaciado. */
export const MASTERED = 0.95;
/** Por debajo de este dominio, con errores recientes, se refuerza. */
export const WEAK = 0.6;
/** Errores en 7 días que disparan una micro lección. */
export const WEAK_ERRORS_7D = 3;

/** Nueva probabilidad de dominio tras un intento. */
export function updateMastery(p: number, correct: boolean, params: BktParams = DEFAULT_BKT): number {
  const { p_transit: t, p_slip: s, p_guess: g } = params;
  const prior = clamp(p);
  const posterior = correct
    ? (prior * (1 - s)) / (prior * (1 - s) + (1 - prior) * g)
    : (prior * s) / (prior * s + (1 - prior) * (1 - g));
  return clamp(posterior + (1 - posterior) * t);
}

/** Probabilidad de que el próximo intento salga bien. */
export function predictCorrect(p: number, params: BktParams = DEFAULT_BKT): number {
  const prior = clamp(p);
  return prior * (1 - params.p_slip) + (1 - prior) * params.p_guess;
}

export function isMastered(p: number): boolean {
  return p >= MASTERED;
}

export function needsReinforcement(p: number, errors7d: number): boolean {
  return p < WEAK && errors7d >= WEAK_ERRORS_7D;
}

/**
 * Dominio inicial de una habilidad según la prueba de nivel: alto si la
 * habilidad está dos subniveles o más por debajo del alumno, p_init si está
 * en su nivel o arriba.
 */
export function initialMastery(skillIndex: number, learnerIndex: number, params: BktParams = DEFAULT_BKT): number {
  const gap = learnerIndex - skillIndex;
  if (gap >= 2) return 0.9;
  if (gap === 1) return 0.6;
  return params.p_init;
}

function clamp(p: number): number {
  if (!Number.isFinite(p)) return 0;
  return Math.min(0.999, Math.max(0.001, p));
}

import type { Level, SpanishSupport, Sublevel } from './types';

/** Los 10 escalones de la ruta, de menor a mayor. */
export const SUBLEVELS: readonly Sublevel[] = [
  'A1.1',
  'A1.2',
  'A2.1',
  'A2.2',
  'B1.1',
  'B1.2',
  'B2.1',
  'B2.2',
  'C1.1',
  'C1.2',
];

export const LEVELS: readonly Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

/**
 * Dificultad (logit) que representa cada subnivel. Un ítem de ese subnivel
 * tiene 50% de probabilidad de acierto para un alumno con theta igual a este
 * valor. Pasos de 0.6 desde A1.1 = -2.7.
 */
export const SUBLEVEL_DIFFICULTY: Readonly<Record<Sublevel, number>> = {
  'A1.1': -2.7,
  'A1.2': -2.1,
  'A2.1': -1.5,
  'A2.2': -0.9,
  'B1.1': -0.3,
  'B1.2': 0.3,
  'B2.1': 0.9,
  'B2.2': 1.5,
  'C1.1': 2.1,
  'C1.2': 2.7,
};

export function levelOf(sub: Sublevel): Level {
  return sub.slice(0, 2) as Level;
}

export function sublevelIndex(sub: Sublevel): number {
  return SUBLEVELS.indexOf(sub);
}

/** Subnivel `steps` escalones arriba (+) o abajo (-), sin salirse de A1.1–C1.2. */
export function shiftSublevel(sub: Sublevel, steps: number): Sublevel {
  const i = Math.min(SUBLEVELS.length - 1, Math.max(0, sublevelIndex(sub) + steps));
  return SUBLEVELS.at(i) as Sublevel;
}

/**
 * Subnivel que corresponde a una habilidad estimada: el más alto cuyo punto
 * de dificultad no pasa de theta + 0.3 (la mitad de un escalón). Así, un
 * alumno se ubica en el escalón cuyo centro está más cerca de su theta.
 */
export function sublevelForTheta(theta: number): Sublevel {
  let found: Sublevel = 'A1.1';
  for (const s of SUBLEVELS) {
    if (SUBLEVEL_DIFFICULTY[s] <= theta + 0.3) found = s;
  }
  return found;
}

/** Apoyo en español según el nivel (decisión 3 del método). */
export function spanishSupportFor(sub: Sublevel): SpanishSupport {
  switch (levelOf(sub)) {
    case 'A1':
      return 'full';
    case 'A2':
      return 'explanations';
    case 'B1':
      return 'on_request';
    case 'B2':
      return 'glossary';
    default:
      return 'none';
  }
}

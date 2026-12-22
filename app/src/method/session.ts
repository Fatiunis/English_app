import { isMastered, needsReinforcement } from './bkt';
import { spanishSupportFor } from './levels';
import type { BlockKind, SessionBlock, SessionInput, SessionPlan } from './types';

/**
 * Plan de la sesión del día (método aprobado, sección "Estructura de unidad
 * y lección" y "Tutor IA").
 *
 * - Días 1-4: repaso → escuchar → notar → practicar → [refuerzo] → hablar
 *   con el tutor → leer y escribir → cierre.
 * - Día 5: fluidez (reescuchar/releer más rápido, contar 3 veces 4/3/2).
 * - Día 6: repaso con mini examen de 5 minutos.
 * - Unos 20% del tiempo van a refuerzo de puntos débiles cuando los hay.
 * - La dificultad apunta a 80-85% de aciertos.
 */

export const DEFAULT_MINUTES = 15;
export const MIN_MINUTES = 10;
export const MAX_MINUTES = 40;
/** Tarjetas de repaso por minuto (aprox. 6 tarjetas por minuto). */
export const CARDS_PER_MINUTE = 6;
/** Máximo de puntos débiles que se trabajan en una sesión. */
export const MAX_REINFORCE = 2;
/** Rango de aciertos buscado. */
export const TARGET_ACCURACY = { low: 0.8, high: 0.85 } as const;

type Template = [BlockKind, number][];

const WEAK_AREA_BLOCK: Record<NonNullable<SessionInput['weakestArea']>, BlockKind> = {
  listening: 'listen',
  reading: 'read_write',
  grammar: 'notice',
  vocabulary: 'review',
};

/** Pesos relativos de cada bloque para una sesión de 15 minutos. */
const NORMAL_DAY: Template = [
  ['review', 2.5],
  ['listen', 3],
  ['notice', 2],
  ['practice', 2],
  ['roleplay', 3],
  ['read_write', 2],
  ['close', 0.5],
];

const FLUENCY_DAY: Template = [
  ['review', 2.5],
  ['fluency', 9],
  ['roleplay', 3],
  ['close', 0.5],
];

const REVIEW_DAY: Template = [
  ['review', 4],
  ['checkpoint', 5],
  ['roleplay', 3],
  ['read_write', 2.5],
  ['close', 0.5],
];

export function planSession(input: SessionInput): SessionPlan {
  const minutes = clamp(Math.round(input.minutes ?? DEFAULT_MINUTES), MIN_MINUTES, MAX_MINUTES);
  const reinforceSkills = pickWeakSkills(input);
  const template = input.dayInUnit === 5 ? FLUENCY_DAY : input.dayInUnit === 6 ? REVIEW_DAY : NORMAL_DAY;

  // Refuerzo: ~20% del tiempo si hay puntos débiles (se toma de practicar y escuchar).
  const reinforceMinutes = reinforceSkills.length > 0 ? Math.max(2, Math.round(minutes * 0.2)) : 0;
  const base = minutes - reinforceMinutes;
  const weightSum = template.reduce((s, [, w]) => s + w, 0);

  const focus = focusSkills(input);
  const blocks: SessionBlock[] = [];
  for (const [kind, weight] of template) {
    let m = roundHalf((weight / weightSum) * base);
    if (kind === 'review') {
      // Sin tarjetas pendientes, el repaso se reduce al mínimo.
      if (input.dueCards <= 0) m = 0;
      else m = Math.min(m, roundHalf(input.dueCards / CARDS_PER_MINUTE) || 0.5);
    }
    if (m <= 0) continue;
    const block: SessionBlock = { kind, minutes: m };
    if (kind === 'review') block.cards = Math.min(input.dueCards, Math.round(m * CARDS_PER_MINUTE));
    if (['notice', 'practice', 'roleplay', 'read_write', 'fluency', 'checkpoint'].includes(kind) && focus.length) {
      block.skills = focus;
    }
    blocks.push(block);
    // El refuerzo entra justo después de practicar (o tras el repaso en días 5 y 6).
    const anchor = template.some(([k]) => k === 'practice') ? 'practice' : 'review';
    if (kind === anchor && reinforceMinutes > 0) {
      blocks.push({ kind: 'reinforce', minutes: reinforceMinutes, skills: reinforceSkills });
    }
  }
  if (reinforceMinutes > 0 && !blocks.some((b) => b.kind === 'reinforce')) {
    // Si el repaso no entró (sin tarjetas), el refuerzo va al principio.
    blocks.unshift({ kind: 'reinforce', minutes: reinforceMinutes, skills: reinforceSkills });
  }

  // Ajuste fino para que la suma coincida con la meta (el tiempo sobrante va a hablar).
  const total = blocks.reduce((s, b) => s + b.minutes, 0);
  const diff = roundHalf(minutes - total);
  if (diff !== 0) {
    const target = blocks.find((b) => b.kind === 'roleplay') ?? blocks[blocks.length - 1];
    target.minutes = Math.max(0.5, roundHalf(target.minutes + diff));
  }

  // El área más baja de la prueba de nivel gana un minuto (se toma del bloque más largo).
  const weakBlock = input.weakestArea ? WEAK_AREA_BLOCK[input.weakestArea] : undefined;
  const gain = blocks.find((b) => b.kind === weakBlock);
  if (gain) {
    const donor = blocks
      .filter((b) => b !== gain && b.kind !== 'close' && b.minutes >= 2.5)
      .sort((a, b) => b.minutes - a.minutes)[0];
    if (donor) {
      donor.minutes -= 1;
      gain.minutes += 1;
    }
  }

  return {
    blocks,
    totalMinutes: roundHalf(blocks.reduce((s, b) => s + b.minutes, 0)),
    spanishSupport: spanishSupportFor(input.sublevel),
    difficultyAdjust: difficultyAdjust(input.recentAccuracy),
    reinforceSkills,
  };
}

/** -1 si acierta menos de 80%, +1 si acierta más de 85%, 0 si está en rango. */
export function difficultyAdjust(accuracy?: number): -1 | 0 | 1 {
  if (accuracy === undefined || !Number.isFinite(accuracy)) return 0;
  if (accuracy < TARGET_ACCURACY.low) return -1;
  if (accuracy > TARGET_ACCURACY.high) return 1;
  return 0;
}

/** Puntos débiles: dominio < 0.6 y 3+ errores en 7 días, los peores primero. */
export function pickWeakSkills(input: Pick<SessionInput, 'mastery'>): string[] {
  return input.mastery
    .filter((m) => needsReinforcement(m.p, m.errors7d))
    .sort((a, b) => a.p - b.p || b.errors7d - a.errors7d || a.skill.localeCompare(b.skill))
    .slice(0, MAX_REINFORCE)
    .map((m) => m.skill);
}

/** Habilidades de la unidad que aún no domina (las más bajas primero). */
function focusSkills(input: SessionInput): string[] {
  if (!input.unitSkills?.length) return [];
  const p = new Map(input.mastery.map((m) => [m.skill, m.p]));
  return input.unitSkills
    .filter((s) => !isMastered(p.get(s) ?? 0))
    .sort((a, b) => (p.get(a) ?? 0) - (p.get(b) ?? 0))
    .slice(0, 3);
}

function roundHalf(x: number): number {
  return Math.round(x * 2) / 2;
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

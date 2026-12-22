import { UNITS } from '@/content';
import { SUBLEVELS } from '@/method/levels';
import type { Lesson, Unit } from '@/content/types';

import type { Progress } from './progress';

export { SUBLEVELS };

export function getUnit(code: string): Unit | undefined {
  return UNITS.find((u) => u.code === code);
}

export function getLesson(code: string, n: number): { unit: Unit; lesson: Lesson } | undefined {
  const unit = getUnit(code);
  const lesson = unit?.lessons.find((l) => l.n === n);
  return unit && lesson ? { unit, lesson } : undefined;
}

export function unitProgress(p: Progress, unit: Unit): number {
  const done = p.lessonsDone[unit.code]?.length ?? 0;
  return unit.lessons.length ? done / unit.lessons.length : 0;
}

export function isUnitDone(p: Progress, unit: Unit): boolean {
  return (p.lessonsDone[unit.code]?.length ?? 0) >= unit.lessons.length;
}

/** Unidades desde el subnivel de inicio del alumno (o todas si no hay de su nivel). */
export function pathFor(p: Progress): { units: Unit[]; aheadOfContent: boolean } {
  const start = p.placement?.startSublevel ?? 'A1.1';
  const si = SUBLEVELS.indexOf(start as (typeof SUBLEVELS)[number]);
  const fromLevel = UNITS.filter((u) => SUBLEVELS.indexOf(u.sublevel as (typeof SUBLEVELS)[number]) >= si);
  if (fromLevel.length) return { units: fromLevel, aheadOfContent: false };
  return { units: UNITS, aheadOfContent: UNITS.length > 0 };
}

/** La siguiente lección pendiente en la ruta del alumno. */
export function nextLesson(p: Progress): { unit: Unit; lesson: Lesson } | null {
  for (const unit of pathFor(p).units) {
    const done = new Set(p.lessonsDone[unit.code] ?? []);
    const lesson = unit.lessons.find((l) => !done.has(l.n));
    if (lesson) return { unit, lesson };
  }
  return null;
}

/** Minutos estimados de una lección (para la meta diaria). */
export function lessonMinutes(lesson: Lesson): number {
  return Math.max(5, Math.min(20, lesson.activities.length * 2));
}

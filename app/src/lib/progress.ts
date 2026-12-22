/**
 * Progreso del alumno guardado en el teléfono (funciona sin señal).
 * Funciones puras: reciben el estado y devuelven uno nuevo, para poder probarlas.
 */
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';

import type { VocabEntry } from '@/content/types';
import { updateMastery } from '@/method/bkt';

export type PlacementSummary = {
  level: string;
  sublevel: string;
  startSublevel: string;
  byArea: Record<string, { sublevel: string; answered: number; correct: number }>;
  date: string;
};

export type VocabCard = { term: string; es: string; example?: string; emoji?: string; unit: string; fsrs: Card };

export type ErrorEntry = { tag?: string; example: string; correction: string; explanation_es?: string; date: string };

export type Progress = {
  version: 1;
  name?: string;
  placement?: PlacementSummary;
  /** Lecciones terminadas por unidad (números de lección). */
  lessonsDone: Record<string, number[]>;
  /** Unidades cuyo juego de rol se completó. */
  roleplaysDone: Record<string, boolean>;
  xp: number;
  streak: { count: number; lastDay: string | null; best: number };
  minutesByDay: Record<string, number>;
  /** Por habilidad (por área de escuchar/hablar/leer/escribir y por id de skill). */
  mastery: Record<string, { p: number; attempts: number; errors: string[] }>;
  skillStats: Record<'listen' | 'speak' | 'read' | 'write', { attempts: number; correct: number }>;
  cards: Record<string, VocabCard>;
  errors: ErrorEntry[];
  dailyGoalMinutes: number;
};

export function emptyProgress(): Progress {
  return {
    version: 1,
    lessonsDone: {},
    roleplaysDone: {},
    xp: 0,
    streak: { count: 0, lastDay: null, best: 0 },
    minutesByDay: {},
    mastery: {},
    skillStats: {
      listen: { attempts: 0, correct: 0 },
      speak: { attempts: 0, correct: 0 },
      read: { attempts: 0, correct: 0 },
      write: { attempts: 0, correct: 0 },
    },
    cards: {},
    errors: [],
    dailyGoalMinutes: 15,
  };
}

/** Fecha local AAAA-MM-DD. */
export function dayKey(d: Date = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** Suma minutos de estudio del día y actualiza la racha. */
export function addStudy(p: Progress, minutes: number, xp: number, now: Date = new Date()): Progress {
  const today = dayKey(now);
  const last = p.streak.lastDay;
  let count = p.streak.count;
  if (last !== today) {
    count = last && daysBetween(last, today) === 1 ? count + 1 : 1;
  }
  return {
    ...p,
    xp: p.xp + xp,
    minutesByDay: { ...p.minutesByDay, [today]: (p.minutesByDay[today] ?? 0) + minutes },
    streak: { count, lastDay: today, best: Math.max(p.streak.best, count) },
  };
}

/** Racha vigente: se pierde si pasó más de un día sin estudiar. */
export function currentStreak(p: Progress, now: Date = new Date()): number {
  if (!p.streak.lastDay) return 0;
  return daysBetween(p.streak.lastDay, dayKey(now)) <= 1 ? p.streak.count : 0;
}

export type SkillArea = 'listen' | 'speak' | 'read' | 'write';

/** Registra un intento: estadísticas por habilidad y dominio (BKT) por cada skill. */
export function recordAttempt(
  p: Progress,
  input: { area: SkillArea; correct: boolean; skills?: string[] },
  now: Date = new Date(),
): Progress {
  const stats = p.skillStats[input.area];
  const mastery = { ...p.mastery };
  for (const sk of input.skills ?? []) {
    const prev = mastery[sk] ?? { p: 0.2, attempts: 0, errors: [] };
    const errors = input.correct
      ? prev.errors
      : [...prev.errors, now.toISOString()].slice(-20);
    mastery[sk] = { p: updateMastery(prev.p, input.correct), attempts: prev.attempts + 1, errors };
  }
  return {
    ...p,
    mastery,
    skillStats: {
      ...p.skillStats,
      [input.area]: { attempts: stats.attempts + 1, correct: stats.correct + (input.correct ? 1 : 0) },
    },
  };
}

export function markLessonDone(p: Progress, unit: string, lesson: number): Progress {
  const done = new Set(p.lessonsDone[unit] ?? []);
  done.add(lesson);
  return { ...p, lessonsDone: { ...p.lessonsDone, [unit]: [...done].sort((a, b) => a - b) } };
}

export function addError(p: Progress, e: Omit<ErrorEntry, 'date'>, now: Date = new Date()): Progress {
  return { ...p, errors: [{ ...e, date: now.toISOString() }, ...p.errors].slice(0, 200) };
}

// ---------------- Vocabulario con FSRS ----------------

const scheduler = fsrs({ enable_fuzz: false });

export function addCards(p: Progress, unit: string, entries: VocabEntry[], now: Date = new Date()): Progress {
  const cards = { ...p.cards };
  let changed = false;
  for (const v of entries) {
    if (cards[v.term]) continue;
    cards[v.term] = {
      term: v.term,
      es: v.es,
      example: v.example,
      emoji: v.emoji,
      unit,
      fsrs: createEmptyCard(now),
    };
    changed = true;
  }
  return changed ? { ...p, cards } : p;
}

export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';
const GRADE: Record<ReviewGrade, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
};

export function reviewCard(p: Progress, term: string, grade: ReviewGrade, now: Date = new Date()): Progress {
  const card = p.cards[term];
  if (!card) return p;
  const next = scheduler.next(card.fsrs, now, GRADE[grade]).card;
  return { ...p, cards: { ...p.cards, [term]: { ...card, fsrs: next } } };
}

export function dueCards(p: Progress, now: Date = new Date()): VocabCard[] {
  return Object.values(p.cards)
    .filter((c) => new Date(c.fsrs.due).getTime() <= now.getTime())
    .sort((a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime());
}

/** Al leer de almacenamiento, las fechas de FSRS vienen como texto. */
export function reviveDates(p: Progress): Progress {
  const cards: Record<string, VocabCard> = {};
  for (const [k, c] of Object.entries(p.cards ?? {})) {
    cards[k] = {
      ...c,
      fsrs: {
        ...c.fsrs,
        due: new Date(c.fsrs.due),
        last_review: c.fsrs.last_review ? new Date(c.fsrs.last_review) : undefined,
      },
    };
  }
  return { ...emptyProgress(), ...p, cards };
}

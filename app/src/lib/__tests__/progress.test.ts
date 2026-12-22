import {
  addCards,
  addStudy,
  currentStreak,
  dayKey,
  dueCards,
  emptyProgress,
  markLessonDone,
  recordAttempt,
  reviewCard,
  reviveDates,
} from '../progress';

const d = (s: string) => new Date(`${s}T10:00:00`);

describe('racha y minutos', () => {
  it('suma un día si estudia al día siguiente y se reinicia si salta un día', () => {
    let p = addStudy(emptyProgress(), 10, 5, d('2026-12-01'));
    p = addStudy(p, 5, 5, d('2026-12-01'));
    expect(p.streak.count).toBe(1);
    expect(p.minutesByDay['2026-12-01']).toBe(15);
    p = addStudy(p, 10, 5, d('2026-12-02'));
    expect(p.streak.count).toBe(2);
    p = addStudy(p, 10, 5, d('2026-12-04'));
    expect(p.streak.count).toBe(1);
    expect(p.streak.best).toBe(2);
    expect(p.xp).toBe(20);
  });

  it('la racha vigente es 0 si pasó más de un día', () => {
    const p = addStudy(emptyProgress(), 10, 5, d('2026-12-01'));
    expect(currentStreak(p, d('2026-12-02'))).toBe(1);
    expect(currentStreak(p, d('2026-12-03'))).toBe(0);
  });

  it('dayKey usa la fecha local', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('intentos y dominio', () => {
  it('actualiza estadísticas por habilidad y el dominio de cada skill', () => {
    let p = recordAttempt(emptyProgress(), { area: 'listen', correct: true, skills: ['a1.vocab.greetings'] });
    const p1 = p.mastery['a1.vocab.greetings'].p;
    p = recordAttempt(p, { area: 'listen', correct: false, skills: ['a1.vocab.greetings'] });
    expect(p.skillStats.listen).toEqual({ attempts: 2, correct: 1 });
    expect(p.mastery['a1.vocab.greetings'].p).toBeLessThan(p1);
    expect(p.mastery['a1.vocab.greetings'].errors).toHaveLength(1);
  });

  it('marca lecciones sin repetir', () => {
    let p = markLessonDone(emptyProgress(), 'a1-01', 2);
    p = markLessonDone(p, 'a1-01', 1);
    p = markLessonDone(p, 'a1-01', 2);
    expect(p.lessonsDone['a1-01']).toEqual([1, 2]);
  });
});

describe('tarjetas de vocabulario (FSRS)', () => {
  it('las tarjetas nuevas están para hoy y al calificarlas se van al futuro', () => {
    const now = d('2026-12-01');
    let p = addCards(emptyProgress(), 'a1-01', [{ term: 'hi', es: 'hola' }, { term: 'bye', es: 'adiós' }], now);
    expect(dueCards(p, now).map((c) => c.term).sort()).toEqual(['bye', 'hi']);
    p = reviewCard(p, 'hi', 'easy', now);
    expect(dueCards(p, now).map((c) => c.term)).toEqual(['bye']);
    expect(new Date(p.cards.hi.fsrs.due).getTime()).toBeGreaterThan(now.getTime());
  });

  it('no duplica tarjetas y sobrevive a guardarse como texto', () => {
    const now = d('2026-12-01');
    let p = addCards(emptyProgress(), 'a1-01', [{ term: 'hi', es: 'hola' }], now);
    p = addCards(p, 'a1-02', [{ term: 'hi', es: 'hola' }], now);
    expect(Object.keys(p.cards)).toEqual(['hi']);
    const back = reviveDates(JSON.parse(JSON.stringify(p)));
    expect(back.cards.hi.fsrs.due).toBeInstanceOf(Date);
    expect(reviewCard(back, 'hi', 'good', now).cards.hi.fsrs.reps).toBe(1);
  });
});

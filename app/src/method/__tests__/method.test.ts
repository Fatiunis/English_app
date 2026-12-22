import { DEFAULT_BKT, initialMastery, isMastered, needsReinforcement, predictCorrect, updateMastery } from '../bkt';
import {
  ERROR_TAGS,
  PRODUCTION_TASKS,
  SKILLS,
  getSkill,
  skillsForError,
} from '../index';
import { SUBLEVELS, SUBLEVEL_DIFFICULTY, shiftSublevel, spanishSupportFor, sublevelForTheta } from '../levels';
import {
  AREAS,
  DEFAULT_BANK,
  MAX_PER_AREA,
  answer,
  estimate,
  isFinished,
  nextItem,
  result,
  startPlacement,
} from '../placement';
import { difficultyAdjust, pickWeakSkills, planSession } from '../session';
import type { PlacementItem, PlacementState, SelfAssessment } from '../types';

// ---------- contenido ----------

describe('contenido', () => {
  it('cada habilidad tiene código único y datos válidos', () => {
    const codes = new Set<string>();
    for (const s of SKILLS) {
      expect(codes.has(s.code)).toBe(false);
      codes.add(s.code);
      expect(s.code).toMatch(/^(a1|a2|b1|b2|c1)\.(vocab|grammar|pron|listen|read|write|speak)\.[a-z0-9_]+$/);
      expect(s.code.slice(0, 2)).toBe(s.level.toLowerCase());
      expect(SUBLEVELS).toContain(s.sublevel);
      for (const t of s.error_tags) expect(ERROR_TAGS.map((e) => e.tag)).toContain(t);
    }
    expect(SKILLS.length).toBeGreaterThanOrEqual(150);
  });

  it('las etiquetas de error apuntan a habilidades existentes', () => {
    expect(ERROR_TAGS).toHaveLength(21);
    for (const e of ERROR_TAGS) for (const s of e.skills) expect(getSkill(s)).toBeDefined();
    expect(skillsForError('PRON_TH')).toEqual(['a1.pron.th']);
    expect(skillsForError('NO_EXISTE')).toEqual([]);
  });

  it('el banco de la prueba es válido', () => {
    const ids = new Set<string>();
    for (const item of DEFAULT_BANK) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);
      expect(item.answer).toBeGreaterThanOrEqual(0);
      expect(item.answer).toBeLessThan(item.options.length);
      expect(new Set(item.options).size).toBe(item.options.length);
      expect(item.level).toBe(item.sublevel.slice(0, 2));
      expect(Math.abs(item.difficulty - SUBLEVEL_DIFFICULTY[item.sublevel])).toBeLessThanOrEqual(0.3);
      for (const s of item.skills) expect(getSkill(s)).toBeDefined();
      if (item.area === 'listening') expect(item.say_en).toBeTruthy();
      else expect(item.say_en).toBeUndefined();
    }
    // Cada subnivel tiene preguntas de las 4 áreas.
    for (const sub of SUBLEVELS)
      for (const area of AREAS)
        expect(DEFAULT_BANK.filter((i) => i.sublevel === sub && i.area === area).length).toBeGreaterThanOrEqual(3);
  });

  it('hay tareas de escritura y habla para cada nivel', () => {
    for (const level of ['A1', 'A2', 'B1', 'B2', 'C1']) {
      expect(PRODUCTION_TASKS.some((t) => t.kind === 'writing' && t.level === level)).toBe(true);
      expect(PRODUCTION_TASKS.some((t) => t.kind === 'speaking' && t.level === level)).toBe(true);
    }
  });
});

// ---------- niveles ----------

describe('niveles', () => {
  it('convierte theta en subnivel', () => {
    expect(sublevelForTheta(-9)).toBe('A1.1');
    expect(sublevelForTheta(9)).toBe('C1.2');
    for (const s of SUBLEVELS) expect(sublevelForTheta(SUBLEVEL_DIFFICULTY[s])).toBe(s);
  });
  it('mueve subniveles sin salirse de la escala', () => {
    expect(shiftSublevel('A1.1', -1)).toBe('A1.1');
    expect(shiftSublevel('B1.1', -1)).toBe('A2.2');
    expect(shiftSublevel('C1.2', 3)).toBe('C1.2');
  });
  it('reduce el apoyo en español al subir', () => {
    expect(spanishSupportFor('A1.2')).toBe('full');
    expect(spanishSupportFor('A2.1')).toBe('explanations');
    expect(spanishSupportFor('B1.1')).toBe('on_request');
    expect(spanishSupportFor('B2.2')).toBe('glossary');
    expect(spanishSupportFor('C1.1')).toBe('none');
  });
});

// ---------- BKT ----------

describe('BKT', () => {
  it('sube con aciertos y baja con errores', () => {
    const up = updateMastery(0.3, true);
    const down = updateMastery(0.3, false);
    expect(up).toBeGreaterThan(0.3);
    expect(down).toBeLessThan(up);
  });
  it('llega a dominio tras varios aciertos seguidos', () => {
    let p = DEFAULT_BKT.p_init;
    let n = 0;
    while (!isMastered(p) && n < 20) {
      p = updateMastery(p, true);
      n++;
    }
    expect(isMastered(p)).toBe(true);
    expect(n).toBeGreaterThanOrEqual(3);
    expect(n).toBeLessThanOrEqual(8);
  });
  it('se mantiene entre 0 y 1', () => {
    expect(updateMastery(Number.NaN, true)).toBeGreaterThan(0);
    expect(updateMastery(1, true)).toBeLessThan(1);
    expect(predictCorrect(0.5)).toBeCloseTo(0.5 * 0.9 + 0.5 * 0.2);
  });
  it('marca refuerzo solo con dominio bajo y errores recientes', () => {
    expect(needsReinforcement(0.4, 3)).toBe(true);
    expect(needsReinforcement(0.4, 2)).toBe(false);
    expect(needsReinforcement(0.7, 5)).toBe(false);
  });
  it('da dominio inicial según la distancia al nivel del alumno', () => {
    expect(initialMastery(0, 4)).toBe(0.9);
    expect(initialMastery(3, 4)).toBe(0.6);
    expect(initialMastery(4, 4)).toBe(DEFAULT_BKT.p_init);
  });
});

// ---------- prueba de nivel ----------

/** Simula un alumno que acierta con la probabilidad del modelo de Rasch. */
function simulate(trueTheta: number, seed: number, self?: SelfAssessment): PlacementState {
  let s = seed;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  let state = startPlacement({ selfAssessment: self });
  for (let guard = 0; guard < 200; guard++) {
    const item = nextItem(state);
    if (!item) break;
    const pCorrect = 1 / (1 + Math.exp(-(trueTheta - item.difficulty)));
    const wrong = (item.answer + 1) % item.options.length;
    state = answer(state, item.id, rand() < pCorrect ? item.answer : wrong);
  }
  return state;
}

describe('prueba de nivel', () => {
  it('empieza según la autoevaluación', () => {
    expect(startPlacement({ selfAssessment: 'never' }).priorMean).toBe(SUBLEVEL_DIFFICULTY['A1.1']);
    expect(startPlacement().priorMean).toBe(SUBLEVEL_DIFFICULTY['A2.1']);
    const first = nextItem(startPlacement({ selfAssessment: 'never' }));
    expect(first?.sublevel).toBe('A1.1');
  });

  it('no repite preguntas y no modifica el estado anterior', () => {
    const s0 = startPlacement();
    const item = nextItem(s0) as PlacementItem;
    const s1 = answer(s0, item.id, item.answer);
    expect(s0.answers).toHaveLength(0);
    expect(s1.answers).toHaveLength(1);
    expect(nextItem(s1)?.id).not.toBe(item.id);
    expect(answer(s1, item.id, item.answer)).toBe(s1);
  });

  it('rechaza ids desconocidos', () => {
    expect(() => answer(startPlacement(), 'nope', 0)).toThrow();
  });

  it('sube de dificultad tras acertar y baja tras fallar', () => {
    const s0 = startPlacement();
    const item = nextItem(s0) as PlacementItem;
    const right = answer(s0, item.id, item.answer);
    const wrong = answer(s0, item.id, (item.answer + 1) % item.options.length);
    expect(right.areas[item.area].theta).toBeGreaterThan(wrong.areas[item.area].theta);
  });

  it('termina con 16 a 28 preguntas y respeta el máximo por área', () => {
    for (const theta of [-3, -1, 0.5, 2.5]) {
      const st = simulate(theta, 7);
      expect(isFinished(st)).toBe(true);
      expect(nextItem(st)).toBeNull();
      expect(st.answers.length).toBeGreaterThanOrEqual(16);
      expect(st.answers.length).toBeLessThanOrEqual(AREAS.length * MAX_PER_AREA);
    }
  });

  it('ubica cerca del nivel real (±2 subniveles en 90% de los casos)', () => {
    let ok = 0;
    let total = 0;
    for (const sub of SUBLEVELS) {
      for (let seed = 1; seed <= 10; seed++) {
        const r = result(simulate(SUBLEVEL_DIFFICULTY[sub], seed * 31 + 3));
        const gap = Math.abs(SUBLEVELS.indexOf(r.sublevel) - SUBLEVELS.indexOf(sub));
        if (gap <= 2) ok++;
        total++;
      }
    }
    expect(ok / total).toBeGreaterThanOrEqual(0.9);
  });

  it('un principiante total queda en A1.1 y empieza medio paso abajo', () => {
    const r = result(simulate(-5, 11, 'never'));
    expect(r.sublevel).toBe('A1.1');
    expect(r.startSublevel).toBe('A1.1');
    const strong = result(simulate(2.4, 5, 'advanced'));
    expect(SUBLEVELS.indexOf(strong.startSublevel)).toBe(SUBLEVELS.indexOf(strong.sublevel) - 1);
    expect(strong.startLevel).toBe(strong.startSublevel.slice(0, 2));
  });

  it('el estado sobrevive a JSON (pausar y seguir)', () => {
    const st = simulate(0, 3);
    const copy = JSON.parse(JSON.stringify(st)) as PlacementState;
    expect(result(copy)).toEqual(result(st));
  });

  it('señala el área más débil', () => {
    let st = startPlacement({ selfAssessment: 'intermediate' });
    for (let guard = 0; guard < 200; guard++) {
      const item = nextItem(st);
      if (!item) break;
      const good = item.area !== 'listening';
      st = answer(st, item.id, good ? item.answer : (item.answer + 1) % item.options.length);
    }
    expect(result(st).weakestArea).toBe('listening');
  });

  it('EAP sin respuestas devuelve la distribución inicial', () => {
    const e = estimate([], -1.5);
    expect(e.theta).toBeCloseTo(-1.5, 1);
    expect(e.se).toBeCloseTo(1.5, 1);
  });
});

// ---------- sesión diaria ----------

describe('sesión diaria', () => {
  const base = { sublevel: 'A1.1' as const, mastery: [], dueCards: 20 };

  it('un día normal sigue el orden del método y suma la meta', () => {
    const plan = planSession({ ...base, dayInUnit: 1 });
    expect(plan.blocks.map((b) => b.kind)).toEqual([
      'review',
      'listen',
      'notice',
      'practice',
      'roleplay',
      'read_write',
      'close',
    ]);
    expect(plan.totalMinutes).toBe(15);
    expect(plan.spanishSupport).toBe('full');
    expect(plan.reinforceSkills).toEqual([]);
  });

  it('respeta la meta diaria del alumno', () => {
    for (const minutes of [10, 15, 20, 30]) {
      expect(planSession({ ...base, dayInUnit: 2, minutes }).totalMinutes).toBe(minutes);
    }
    expect(planSession({ ...base, dayInUnit: 2, minutes: 2 }).totalMinutes).toBe(10);
  });

  it('el día 5 es de fluidez y el 6 de repaso con examen', () => {
    expect(planSession({ ...base, dayInUnit: 5 }).blocks.map((b) => b.kind)).toContain('fluency');
    const six = planSession({ ...base, dayInUnit: 6 }).blocks.map((b) => b.kind);
    expect(six).toContain('checkpoint');
    expect(six).not.toContain('listen');
  });

  it('agrega refuerzo (~20%) con los puntos más débiles, máximo 2', () => {
    const mastery = [
      { skill: 'a1.grammar.be_present', p: 0.3, errors7d: 4 },
      { skill: 'a1.pron.th', p: 0.2, errors7d: 5 },
      { skill: 'a1.vocab.family', p: 0.5, errors7d: 3 },
      { skill: 'a1.vocab.colors', p: 0.1, errors7d: 1 },
    ];
    const plan = planSession({ ...base, dayInUnit: 1, mastery, minutes: 20 });
    expect(plan.reinforceSkills).toEqual(['a1.pron.th', 'a1.grammar.be_present']);
    const r = plan.blocks.find((b) => b.kind === 'reinforce');
    expect(r?.minutes).toBe(4);
    const kinds = plan.blocks.map((b) => b.kind);
    expect(kinds.indexOf('reinforce')).toBe(kinds.indexOf('practice') + 1);
    expect(plan.totalMinutes).toBe(20);
  });

  it('sin tarjetas pendientes no hay repaso', () => {
    const plan = planSession({ ...base, dayInUnit: 1, dueCards: 0 });
    expect(plan.blocks.some((b) => b.kind === 'review')).toBe(false);
    expect(plan.totalMinutes).toBe(15);
  });

  it('pocas tarjetas, repaso corto', () => {
    const review = planSession({ ...base, dayInUnit: 1, dueCards: 3 }).blocks.find((b) => b.kind === 'review');
    expect(review?.cards).toBe(3);
    expect(review?.minutes).toBe(0.5);
  });

  it('enfoca las habilidades de la unidad que aún no domina', () => {
    const plan = planSession({
      ...base,
      dayInUnit: 1,
      unitSkills: ['a1.vocab.greetings', 'a1.grammar.be_present', 'a1.pron.alphabet'],
      mastery: [
        { skill: 'a1.vocab.greetings', p: 0.97, errors7d: 0 },
        { skill: 'a1.grammar.be_present', p: 0.4, errors7d: 0 },
      ],
    });
    expect(plan.blocks.find((b) => b.kind === 'roleplay')?.skills).toEqual([
      'a1.pron.alphabet',
      'a1.grammar.be_present',
    ]);
  });

  it('da más tiempo al área más débil', () => {
    const normal = planSession({ ...base, dayInUnit: 1 });
    const weak = planSession({ ...base, dayInUnit: 1, weakestArea: 'listening' });
    const listen = (p: typeof normal) => p.blocks.find((b) => b.kind === 'listen')?.minutes ?? 0;
    expect(listen(weak)).toBe(listen(normal) + 1);
    expect(weak.totalMinutes).toBe(15);
  });

  it('ajusta la dificultad hacia 80-85% de aciertos', () => {
    expect(difficultyAdjust(0.7)).toBe(-1);
    expect(difficultyAdjust(0.82)).toBe(0);
    expect(difficultyAdjust(0.95)).toBe(1);
    expect(difficultyAdjust(undefined)).toBe(0);
    expect(pickWeakSkills({ mastery: [] })).toEqual([]);
  });
});

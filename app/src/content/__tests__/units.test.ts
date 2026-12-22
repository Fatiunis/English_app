/**
 * Revisa que cada unidad empaquetada se pueda mostrar: tipos de actividad conocidos,
 * respuestas dentro de rango, palabras y viñetas que existen, habilidades del método.
 */
import { SKILLS } from '@/method';

import { IMAGES } from '../images';
import { UNITS } from '../index';
import type { Activity } from '../types';

const KNOWN: Activity['type'][] = [
  'story',
  'vocab_intro',
  'grammar_tip',
  'listen_tap',
  'memory',
  'order_sentence',
  'twin_sounds',
  'dictation',
  'repeat',
  'error_detective',
  'choice',
  'write',
  'roleplay',
  'speak_rounds',
];
const skillCodes = new Set(SKILLS.map((s) => s.code));

describe('contenido de las unidades', () => {
  it('hay al menos una unidad', () => {
    expect(UNITS.length).toBeGreaterThan(0);
  });

  for (const unit of UNITS) {
    describe(unit.code, () => {
      it('tiene datos básicos y 6 lecciones', () => {
        expect(unit.title_en && unit.title_es && unit.sublevel).toBeTruthy();
        expect(unit.lessons.map((l) => l.n)).toEqual([1, 2, 3, 4, 5, 6]);
      });

      const acts = unit.lessons.flatMap((l) => l.activities.map((a) => ({ l: l.n, a })));

      it('solo usa tipos de actividad que la app sabe mostrar', () => {
        const unknown = acts.filter(({ a }) => !KNOWN.includes(a.type)).map(({ l, a }) => `L${l}:${a.type}`);
        expect(unknown).toEqual([]);
      });

      it('respuestas dentro de rango y campos completos', () => {
        const problems: string[] = [];
        for (const { l, a } of acts) {
          if (a.type === 'listen_tap' || a.type === 'choice')
            a.items.forEach((it, k) => {
              if (!(it.answer >= 0 && it.answer < it.options.length)) problems.push(`L${l} ${a.type}#${k}`);
            });
          if (a.type === 'vocab_intro')
            a.terms.forEach((t) => {
              if (!unit.vocab.some((v) => v.term.toLowerCase() === t.toLowerCase())) problems.push(`L${l} vocab "${t}"`);
            });
          if (a.type === 'story')
            a.panels?.forEach((p) => {
              if (!IMAGES[p.img]) problems.push(`L${l} viñeta ${p.img}`);
            });
          if (a.type === 'roleplay' && (!a.opening || !a.persona || !a.goals.length || a.goals.length > 6))
            problems.push(`L${l} roleplay`);
          if (a.type === 'memory' && a.pairs.length < 2) problems.push(`L${l} memory`);
          if (a.type === 'twin_sounds')
            a.items.forEach((it, k) => {
              if (it.say !== it.a && it.say !== it.b) problems.push(`L${l} twin#${k}`);
            });
        }
        expect(problems).toEqual([]);
      });

      it('usa habilidades que existen en el método', () => {
        const missing = [...new Set(acts.flatMap(({ a }) => a.skills ?? []).filter((s) => !skillCodes.has(s)))];
        expect(missing).toEqual([]);
      });
    });
  }
});

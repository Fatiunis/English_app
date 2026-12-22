/**
 * Formato de las unidades (acordado con el hilo de contenido, 2026-12-22).
 * Una unidad por archivo en src/content/units/a1-01.json, etc.
 * Los índices de respuesta (`answer`) cuentan desde 0.
 */
export type Strand = 'input' | 'output' | 'form' | 'fluency';

export type Line = { speaker: string; en: string; es: string };
export type VocabEntry = { term: string; es: string; example?: string; emoji?: string; img?: string };
export type Panel = { img: string; from_line: number; to_line: number; alt_es?: string };

type Base = { strand?: Strand; skills?: string[]; title_es?: string };

export type RoleplayDef = {
  scenario_es: string;
  persona: string;
  opening: string;
  goals: string[];
  hint_es?: string;
  character?: string;
};

export type Activity = Base &
  (
    | { type: 'story'; lines: Line[]; panels?: Panel[]; intro_es?: string }
    | { type: 'vocab_intro'; terms: string[] }
    | { type: 'grammar_tip'; title_es: string; body_es: string; examples: { en: string; es: string }[] }
    | { type: 'listen_tap'; items: { say: string; options: string[]; answer: number }[] }
    | { type: 'memory'; pairs: { en: string; es: string }[] }
    | { type: 'order_sentence'; items: { en: string; es: string }[] }
    | { type: 'twin_sounds'; items: { a: string; b: string; say: string }[] }
    | { type: 'dictation'; items: { en: string; es: string }[] }
    | { type: 'repeat'; items: { en: string; es: string }[] }
    | {
        type: 'error_detective';
        items: { sentence: string; wrong: string; right: string; explanation_es: string }[];
      }
    | {
        type: 'choice';
        items: { prompt_es: string; en?: string; options: string[]; answer: number; explanation_es?: string }[];
      }
    | { type: 'write'; prompt_es: string; min_words: number; model_en?: string }
    | ({ type: 'roleplay' } & RoleplayDef)
    | { type: 'speak_rounds'; prompt_es: string; support_en: string[]; rounds_seconds: number[] }
  );

export type ActivityType = Activity['type'];

export type Lesson = { n: number; title_es: string; activities: Activity[] };

export type Unit = {
  code: string;
  level: string;
  sublevel: string;
  order: number;
  title_en: string;
  title_es: string;
  summary_es?: string;
  can_do: string[];
  cast?: { name: string; role_es: string }[];
  vocab: VocabEntry[];
  lessons: Lesson[];
  roleplay?: RoleplayDef;
};

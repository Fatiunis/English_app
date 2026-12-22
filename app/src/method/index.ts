// Punto de entrada del método de aprendizaje. Ver docs/metodo/README.md.
import errorsJson from './content/errors.json';
import productionJson from './content/production.json';
import skillsJson from './content/skills.json';
import type { ErrorTag, ProductionTask, Skill } from './types';

export * from './types';
export * from './levels';
export * from './bkt';
export * from './placement';
export * from './session';

export const SKILLS = skillsJson as Skill[];
export const ERROR_TAGS = errorsJson as ErrorTag[];
export const PRODUCTION_TASKS = productionJson.tasks as ProductionTask[];
export const PRODUCTION_RUBRIC = productionJson.rubric;

const skillByCode = new Map(SKILLS.map((s) => [s.code, s]));
export function getSkill(code: string): Skill | undefined {
  return skillByCode.get(code);
}

/** Habilidades afectadas por una etiqueta de error (para error_log → skill_mastery). */
export function skillsForError(tag: string): string[] {
  return ERROR_TAGS.find((e) => e.tag === tag)?.skills ?? [];
}

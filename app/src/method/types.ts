// Tipos compartidos del método de aprendizaje.
// Documentación: docs/metodo/README.md

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export type Sublevel =
  | 'A1.1'
  | 'A1.2'
  | 'A2.1'
  | 'A2.2'
  | 'B1.1'
  | 'B1.2'
  | 'B2.1'
  | 'B2.2'
  | 'C1.1'
  | 'C1.2';

/** Las 7 áreas de la colección `skills` de PocketBase. */
export type SkillArea =
  | 'vocabulary'
  | 'grammar'
  | 'pronunciation'
  | 'listening'
  | 'reading'
  | 'writing'
  | 'speaking';

export interface BktParams {
  /** Probabilidad de que ya domine la habilidad antes de practicarla. */
  p_init: number;
  /** Probabilidad de aprenderla en cada oportunidad. */
  p_transit: number;
  /** Probabilidad de fallar aunque la domine (descuido). */
  p_slip: number;
  /** Probabilidad de acertar sin dominarla (suerte). */
  p_guess: number;
}

export interface Skill {
  code: string;
  name_es: string;
  area: SkillArea;
  level: Level;
  sublevel: Sublevel;
  bkt_params: BktParams;
  /** Etiquetas de errors.json que indican falta de dominio de esta habilidad. */
  error_tags: string[];
}

export interface ErrorTag {
  tag: string;
  area: 'pronunciation' | 'grammar' | 'vocabulary' | 'spelling';
  name_es: string;
  example: string;
  skills: string[];
}

// ---------- Prueba de nivel ----------

export type PlacementArea = 'vocabulary' | 'grammar' | 'listening' | 'reading';

export interface PlacementItem {
  id: string;
  area: PlacementArea;
  level: Level;
  sublevel: Sublevel;
  /** Dificultad en escala logit (modelo de Rasch). */
  difficulty: number;
  /** Instrucción o pregunta en español. */
  prompt_es: string;
  /** Texto en inglés que se muestra (frase, pasaje o pregunta). */
  text_en?: string;
  /** Texto en inglés que se reproduce con voz (TTS) y NO se muestra. */
  say_en?: string;
  options: string[];
  /** Índice de la opción correcta en `options`. */
  answer: number;
  skills: string[];
}

/** Autoevaluación inicial (paso 1 de la prueba). */
export type SelfAssessment = 'never' | 'basic' | 'intermediate' | 'advanced';

export interface PlacementAnswer {
  itemId: string;
  area: PlacementArea;
  /** Dificultad del ítem al responderlo (el estado no depende del banco). */
  difficulty: number;
  choice: number;
  correct: boolean;
  durationMs?: number;
}

export interface AreaEstimate {
  /** Habilidad estimada (logit). */
  theta: number;
  /** Error estándar de la estimación. */
  se: number;
  answered: number;
  correct: number;
}

/** Estado serializable (se puede guardar con JSON.stringify para pausar). */
export interface PlacementState {
  version: 1;
  selfAssessment?: SelfAssessment;
  priorMean: number;
  answers: PlacementAnswer[];
  areas: Record<PlacementArea, AreaEstimate>;
}

export interface AreaResult extends AreaEstimate {
  sublevel: Sublevel;
}

export interface PlacementResult {
  /** Nivel global estimado (lo que mide la prueba). */
  level: Level;
  sublevel: Sublevel;
  /** Subnivel donde empieza la ruta: medio paso (un subnivel) abajo. */
  startSublevel: Sublevel;
  startLevel: Level;
  byArea: Record<PlacementArea, AreaResult>;
  /** Área más baja: el tutor le da más peso desde el primer día. */
  weakestArea: PlacementArea;
  answers: PlacementAnswer[];
}

// ---------- Tareas de producción (escritura y habla) ----------

export interface ProductionTask {
  id: string;
  kind: 'writing' | 'speaking' | 'read_aloud';
  level: Level;
  prompt_es: string;
  /** Preguntas del tutor (habla) o frase a leer (read_aloud). */
  text_en?: string[];
  min_words?: number;
  max_seconds?: number;
}

// ---------- Sesión diaria ----------

export type SpanishSupport = 'full' | 'explanations' | 'on_request' | 'glossary' | 'none';

export type BlockKind =
  | 'review' // tarjetas FSRS pendientes
  | 'listen' // historia o diálogo (entrada comprensible)
  | 'notice' // un punto de gramática o pronunciación, explicado
  | 'practice' // shadowing y ejercicios cortos
  | 'reinforce' // micro lección de un punto débil
  | 'roleplay' // conversación con el tutor
  | 'read_write' // lectura breve y 2-3 frases propias
  | 'fluency' // reescuchar / releer rápido, contar 3 veces (4/3/2)
  | 'checkpoint' // mini examen de la unidad
  | 'close'; // cierre: tarjetas nuevas y objetivo "puedo..."

export interface SessionBlock {
  kind: BlockKind;
  minutes: number;
  /** Habilidades que trabaja el bloque (refuerzo o foco). */
  skills?: string[];
  /** Solo en `review`: cuántas tarjetas pasar. */
  cards?: number;
}

export interface MasteryInfo {
  skill: string;
  /** Probabilidad de dominio BKT (0 a 1). */
  p: number;
  /** Errores registrados en los últimos 7 días. */
  errors7d: number;
}

export interface SessionInput {
  sublevel: Sublevel;
  /** Día dentro de la unidad: 1-4 normal, 5 fluidez, 6 repaso con examen. */
  dayInUnit: 1 | 2 | 3 | 4 | 5 | 6;
  /** Habilidades de la unidad actual (de unit_items.skills). */
  unitSkills?: string[];
  mastery: MasteryInfo[];
  /** Tarjetas FSRS con due <= hoy. */
  dueCards: number;
  /** Meta diaria del alumno (users.daily_goal_minutes). Por defecto 15. */
  minutes?: number;
  /** Aciertos recientes (últimos ~20 ejercicios), 0 a 1. */
  recentAccuracy?: number;
  /** Área más baja de la prueba de nivel, si aún pesa. */
  weakestArea?: PlacementArea;
}

export interface SessionPlan {
  blocks: SessionBlock[];
  totalMinutes: number;
  spanishSupport: SpanishSupport;
  /** -1 bajar dificultad, 0 igual, +1 subir. Meta: 80-85% de aciertos. */
  difficultyAdjust: -1 | 0 | 1;
  /** Puntos débiles que entran hoy (los peores primero). */
  reinforceSkills: string[];
}

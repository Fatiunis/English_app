# Método de aprendizaje en la app

Este documento explica el material del método que usa la app: habilidades, errores típicos, prueba de nivel y plan de la sesión diaria. El método completo, aprobado por Diego el 16 de diciembre de 2026, está en [Método de aprendizaje: propuesta para aprobación](https://claude.ai/artifact/CBBNe4trhUC2hnFZhkKh39).

Todo vive en `app/src/method/`. Es TypeScript puro, sin dependencias ni llamadas de red, así que funciona sin señal y se prueba con Jest.

| Archivo | Qué es |
| --- | --- |
| `types.ts` | Tipos compartidos (habilidad, pregunta, estado de la prueba, plan de sesión) |
| `levels.ts` | Los 10 subniveles A1.1–C1.2, su dificultad y el apoyo en español por nivel |
| `bkt.ts` | Dominio de cada habilidad con rastreo bayesiano (BKT) |
| `placement.ts` | Prueba de nivel adaptativa |
| `session.ts` | Plan de la sesión del día |
| `index.ts` | Exporta todo y carga el contenido |
| `content/skills.json` | 187 habilidades |
| `content/errors.json` | 21 etiquetas de error típicas de hispanohablantes |
| `content/placement.json` | 130 preguntas de la prueba de nivel |
| `content/production.json` | Tareas de escritura, habla y lectura en voz alta, con rúbrica |

## Habilidades (`skills.json`)

Cada habilidad es un punto concreto que el tutor puede medir: `{code, name_es, area, level, sublevel, bkt_params, error_tags}`.

- `code` tiene la forma `<nivel>.<área>.<tema>`, por ejemplo `a1.grammar.be_present`. El área corta es `vocab`, `grammar`, `pron`, `listen`, `read`, `write` o `speak`. Los de A1.2 también empiezan con `a1.`: el subnivel va en `sublevel`.
- `area` usa los 7 valores de la colección `skills` de PocketBase.
- `bkt_params` son valores iniciales por área. Se recalibran cuando haya datos reales.
- `error_tags` dice qué errores del registro bajan el dominio de esa habilidad.

## Errores (`errors.json`)

Lista cerrada de 21 etiquetas (`PRON_TH`, `GRAM_ARTICLE`, `VOC_FALSE_FRIEND`…). La IA solo puede usar estas etiquetas en `error_log.tag`. `skillsForError(tag)` da las habilidades afectadas, para actualizar `skill_mastery`.

## Prueba de nivel (`placement.ts`)

La parte de opción múltiple mide 4 áreas: vocabulario, gramática, lectura y escucha. Las preguntas de escucha traen `say_en`, el texto que el teléfono lee con voz (TTS) y que no se muestra.

Cómo funciona:

1. `startPlacement({selfAssessment})` fija el punto de partida. "Nunca he estudiado" empieza en A1.1; "básico" en A2.1; "intermedio" en B1.2; "avanzado" en B2.2. Sin autoevaluación empieza en A2.1.
2. `nextItem(state)` elige el área con menos preguntas respondidas y, dentro de ella, la pregunta cuya dificultad está más cerca de la habilidad estimada del alumno.
3. `answer(state, itemId, choice)` califica y recalcula la habilidad del área con el modelo de Rasch (estimación EAP sobre una rejilla de -5 a 5).
4. Un área termina con 7 preguntas, o antes si tiene al menos 4 y la estimación ya es precisa (error estándar menor que 0.55).
5. `result(state)` promedia las 4 áreas y da el subnivel. La ruta empieza un subnivel abajo (`startSublevel`), para que la primera semana sea cómoda. También señala el área más débil.

El estado es JSON puro: se puede guardar y seguir después.

Precisión medida en simulación (400 alumnos simulados, 10 subniveles): la prueba usa 28 preguntas, ubica en el subnivel exacto al 41% de los alumnos y a un subnivel o menos al 79%. Con el arranque medio paso abajo, un error de un subnivel se corrige solo en la primera unidad. Mejorará al recalibrar las dificultades con respuestas reales y al ampliar el banco.

### Calificación

Se califica en el teléfono. Los alumnos son de confianza y así funciona sin señal. El resultado se guarda en `placement_results` (`level` = `startLevel`, `by_area` = `byArea`, `answers` = `answers`). Si algún día se quiere calificar en el servidor, el mismo `placement.ts` puede correr en un hook.

### Escritura y habla (`production.json`)

Una tarea de escritura y una de habla por nivel, más dos frases de lectura en voz alta con los sonidos difíciles (th, vocales largas y cortas, b/v, s inicial, -ed, sh). La IA las califica de 0 a 4 en tarea, gramática, vocabulario, coherencia y pronunciación, y etiqueta los errores con `errors.json`. En esta versión no cambian el nivel: sus errores alimentan el registro de errores y el área más débil.

## Dominio de habilidades (`bkt.ts`)

- `updateMastery(p, correct, params)` actualiza la probabilidad de dominio después de cada intento.
- `isMastered(p)`: 0.95 o más. La habilidad pasa a repaso espaciado.
- `needsReinforcement(p, errors7d)`: menos de 0.6 y 3 errores o más en 7 días. Recibe una micro lección.
- `initialMastery(skillIndex, learnerIndex)`: dominio inicial tras la prueba. Las habilidades dos subniveles abajo del alumno empiezan en 0.9, las de un subnivel abajo en 0.6 y las demás en `p_init`.

## Sesión del día (`session.ts`)

`planSession(input)` devuelve los bloques del día con sus minutos.

- Días 1 a 4 de la unidad: repaso, escuchar, notar, practicar, hablar con el tutor, leer y escribir, cierre.
- Día 5: fluidez (volver a escuchar y leer más rápido, contar 3 veces la misma historia).
- Día 6: repaso con mini examen de la unidad.
- Si hay puntos débiles, se agrega un bloque de refuerzo de cerca del 20% del tiempo, después de practicar, con un máximo de 2 habilidades.
- Sin tarjetas pendientes no hay repaso; con pocas, el repaso dura lo necesario (unas 6 tarjetas por minuto).
- El área más débil de la prueba gana un minuto en su bloque.
- La suma coincide con la meta diaria del alumno (entre 10 y 40 minutos; 15 por defecto).
- `difficultyAdjust`: -1 si el alumno acierta menos de 80%, +1 si acierta más de 85%.
- `spanishSupport`: completo en A1, explicaciones en A2, a petición en B1, glosario en B2 y nada en C1.

## Supuestos de esta versión

- Alumnos adultos con metas generales. Diego no ha dicho si habrá niños ni qué metas tiene la familia.
- Inglés estadounidense.
- Las dificultades de las preguntas son estimadas a mano según su subnivel. Se recalibran con `times_answered` y `times_correct` cuando haya respuestas reales.

## Cómo agregar contenido

1. Agrega la habilidad o la pregunta directamente en el JSON correspondiente, siguiendo el formato de las demás.
2. Una pregunta nueva necesita un `id` único, `difficulty` cerca de la del subnivel (`SUBLEVEL_DIFFICULTY` en `levels.ts`, máximo 0.3 de diferencia), una sola respuesta correcta y habilidades que existan en `skills.json`.
3. Corre `npx jest src/method` dentro de `app/`. Las pruebas revisan que todo sea coherente.
4. Anota el cambio en `docs/metodo/CAMBIOS.md`.

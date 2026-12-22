# La app del celular

Guía de cómo está hecha la app (`app/`), qué hace cada pantalla y cómo se agrega contenido.
Versión 1 funcional: 2026-12-22.

## Recorrido del alumno

1. **Bienvenida** → "Tengo un código de invitación" o "Ya tengo cuenta".
2. **Registro** con el código que da Diego (nombre, correo, contraseña). Si el APK no trae la dirección del servidor, se escribe ahí mismo ("Dirección del servidor").
3. **Prueba de nivel**: autoevaluación ("Nunca he estudiado"… "Me defiendo bien") y unas 28 preguntas adaptativas de vocabulario, gramática, lectura y escucha (motor del hilo del método, `app/src/method/`). Botón "No sé" para no adivinar.
4. **Resultado**: subnivel de partida (A1.1 … C1.2), barra por habilidad. Se guarda en el teléfono y en `placement_results`.
5. **Inicio**: saludo, racha 🔥, meta diaria en minutos, tarjeta **Sesión de hoy** (siguiente lección pendiente), accesos a Repasar y a Max, y **Tu ruta** con el avance de cada unidad.
6. **Lección**: una actividad tras otra, barra de avance arriba y resumen al final (porcentaje, puntos, aciertos por habilidad).
7. **Repasar**: tarjetas de vocabulario con repetición espaciada FSRS (Otra vez / Difícil / Bien / Fácil). Las palabras de cada lección entran solas.
8. **Tutor**: conversación con Max por voz o escrita, con temas sugeridos. Las correcciones aparecen como "Mejor dicho" debajo del mensaje (máx. 3).
9. **Progreso**: racha, puntos, minutos de la semana, aciertos por habilidad, "Ya puedo…" (metas de las unidades terminadas) y errores frecuentes.
10. **Perfil**: meta diaria, repetir la prueba, dirección del servidor, cerrar sesión. Si la cuenta es admin, **Panel de Diego** (avance de cada alumno, nunca sus conversaciones).

## Actividades y juegos

| Tipo (`type` en el JSON) | Qué ve el alumno | Habilidad |
| --- | --- | --- |
| `story` | Episodio con viñetas, "Escuchar todo" / lento, subtítulos inglés+español, solo inglés o sin texto; tocar una línea la repite | Escuchar |
| `vocab_intro` | Palabras nuevas una por una con emoji o dibujo, audio y ejemplo | Vocabulario |
| `grammar_tip` | "Cómo funciona": explicación corta en español con ejemplos que suenan | Gramática |
| `listen_tap` | Escucha y toca la palabra que oíste | Escuchar |
| `twin_sounds` | Sonidos gemelos (pares mínimos) | Escuchar |
| `memory` | Memoria con sonido: parejas inglés–español | Leer |
| `order_sentence` | Ordena la frase tocando palabras | Escribir |
| `dictation` | Dictado relámpago: escucha y escribe | Escribir |
| `repeat` | Repite y gana: micrófono, puntaje y palabras que faltaron | Hablar |
| `error_detective` | Toca la palabra equivocada y ve la explicación | Leer |
| `choice` | Opción múltiple (mini examen) | Leer |
| `write` | Escribe un texto corto; lo corrige la IA (o muestra el ejemplo si no hay conexión) | Escribir |
| `roleplay` | Juego de rol con un personaje (Helen, Kim, Sam…) y tarjeta de misión con metas que se marcan solas | Hablar |
| `speak_rounds` | Cuéntalo 3 veces (60 s, 45 s, 30 s) para fluidez | Hablar |

Sin vidas ni castigos: equivocarse solo muestra la respuesta correcta.

## Voz

- **Escuchar**: voz del teléfono (`expo-speech`, inglés de EE. UU.), velocidad normal o 0.7×. Funciona sin internet si el teléfono tiene la voz en inglés descargada (Ajustes → Texto a voz).
- **Hablar**: reconocimiento de voz del teléfono (`expo-speech-recognition`). En Android usa el servicio de Google del teléfono; la primera vez pide permiso de micrófono.
- Cuando el servicio de IA tenga voz propia (Kokoro, whisper), se puede cambiar en `app/src/lib/speech.ts` sin tocar las pantallas.

## Datos y sin señal

- El progreso (lecciones, racha, tarjetas, dominio por habilidad) vive en el teléfono (`app/src/lib/progress.ts`, una clave por usuario) y se respalda en el servidor unos segundos después de cada cambio (`learner_profile.app_state`). En un teléfono nuevo o tras reinstalar, se recupera al iniciar sesión.
- Cada respuesta se manda a PocketBase (`attempts`) con la bandeja de salida: si no hay señal, se guarda y se sube después.
- El dominio por habilidad usa BKT del método (`updateMastery`) y se siembra tras la prueba con `initialMastery`.

## Diseño

- Colores, letras, radios y espacios en un solo archivo: `app/src/theme/tokens.ts` (paleta de Diego: marfil, chocolate, verde azulado, terracota, salvia). Cambiar ahí cambia toda la app.
- Letras: Bricolage Grotesque (títulos) y Nunito (texto), gratis de Google Fonts.
- Piezas reutilizables en `app/src/components/` (`ui.tsx`, `learn.tsx`, `Chat.tsx`).

## Agregar o actualizar unidades

El hilo de contenido entrega cada unidad como `a1-NN.json` (formato en `app/src/content/types.ts`) y sus viñetas SVG.

```bash
cd app
node scripts/sync-content.mjs            # copia desde /mnt/project-files/content
node scripts/sync-content.mjs ../ruta    # o desde otra carpeta
npx jest src/content                     # revisa que todo se pueda mostrar
```

El script copia los JSON a `app/src/content/units/`, las viñetas a `app/src/content/img/` y regenera `index.ts` e `images.ts`. La prueba `src/content/__tests__/units.test.ts` falla si una unidad usa un tipo de actividad desconocido, una respuesta fuera de rango, una palabra o viñeta que no existe, o una habilidad que no está en el método.

## Probar

```bash
cd app
npm test            # pruebas (progreso, FSRS, comparación de voz, contenido, motor del método)
npx tsc --noEmit    # tipos
npx expo start --web  # verla en el navegador (la voz depende del navegador)
```

Para un recorrido completo en local: levantar PocketBase con `backend/` (ver `backend/README.md`), crear una invitación en el panel `/_/` y abrir la web con `EXPO_PUBLIC_API_URL=http://localhost:8090`.

## Pendiente para siguientes versiones

- Audio grabado con Kokoro (más natural que la voz del teléfono) y evaluación de pronunciación con el servicio de IA.
- Plan diario con `planSession` del método (mezcla 70/20/10 y refuerzo de puntos débiles); hoy la sesión del día es la siguiente lección de la ruta más el repaso.
- Sembrar `skills` y `units` en PocketBase para sincronizar `skill_mastery` y `vocab_cards` con el servidor (hoy viven en el teléfono).
- Partes de escritura y habla de la prueba de nivel con `/v1/placement/grade`.
- Modo oscuro.

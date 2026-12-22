# Servicio de IA del tutor

El servicio de IA (`ai/`) es el cerebro del tutor: conversa, corrige, califica la prueba de nivel, crea textos al nivel de cada alumno y procesa la voz. Corre en la PC de Diego con modelos abiertos y gratuitos. Si la PC no alcanza, usa Groq (gratis) como respaldo.

Las herramientas se eligieron en la [propuesta de IA y recursos](https://claude.ai/artifact/URAswywDpf8Wowfy6TX7vk), que Diego aprobó el 16 de diciembre de 2026.

## Qué hace cada endpoint

Todas las rutas llevan la sesión del alumno (token de PocketBase) en `Authorization`, menos `/health` y `/v1/status`. Desde el celular se llega por el proxy en `/ai/...`.

| Ruta | Para qué | Usa |
| --- | --- | --- |
| `GET /v1/status` | Qué partes están encendidas, para que la app elija su alternativa | Nada |
| `POST /v1/tutor/reply` | Conversar. Reformula los errores en su respuesta y devuelve hasta 3 correcciones | Modelo principal |
| `POST /v1/writing/feedback` | Corregir un texto escrito, con puntaje 0 a 1 | Calificador, o el principal si no hay |
| `POST /v1/placement/grade` | Calificar con la rúbrica MCER una respuesta abierta (escrita u oral) de la prueba de nivel | Calificador |
| `POST /v1/text/check` | Calcular qué porcentaje de un texto ya conoce el alumno | Listas CEFR-J, sin IA |
| `POST /v1/text/generate` | Crear una historia, diálogo o artículo con 95 % o más de palabras conocidas | Modelo principal y listas CEFR-J |
| `POST /v1/text/simplify` | Adaptar un texto real al nivel del alumno | Modelo principal y listas CEFR-J |
| `POST /v1/speech/transcribe` | Pasar a texto lo que dijo el alumno | whisper.cpp |
| `POST /v1/speech/pronunciation` | Calificar cómo leyó una frase conocida, con consejos en español | OpenPronounce |
| `POST /v1/speech/tts` | Voz del tutor desde el servidor, con velocidad 0.5 a 1.5 | Kokoro |

Si una parte de voz no está configurada, su ruta responde 503 y la app usa el reconocimiento o la voz del teléfono.

### Correcciones

Cada corrección trae `original`, `corrected`, `explanation_es`, `tag` y `area`. El `tag` siempre es uno de los 21 tipos de error de hispanohablantes del método (por ejemplo `GRAM_TENSE_CHOICE` o `VOC_FALSE_FRIEND`; la lista está en `ai/app/taxonomy.py`). Si el modelo inventa otra etiqueta, el servicio la cambia por la más cercana, así que la app puede guardarla tal cual en `error_log.tag`. El `area` es `grammar`, `vocabulary`, `spelling` o `pronunciation`.

### Juegos de rol

Con el campo opcional `roleplay` en `/v1/tutor/reply`, el tutor actúa como un personaje de la lección (Helen, Kim, Sam...) y sigue las mismas reglas de nivel y correcciones:

```
"roleplay": {"persona": "You are Helen, a waitress...", "scenario": "Estás en un restaurante...", "goals": ["Saludar", "Pedir una bebida"]}
```

`persona` va en inglés, `scenario` y `goals` (máximo 6) en español. La respuesta trae `goals_met`: los índices, desde 0, de las metas que el alumno ya cumplió en toda la conversación. Los índices fuera de rango se descartan.

### Niveles

`level` acepta `A1` a `C2` y también los subniveles del método (`A1.1`, `A1.2`... `C1.2`). Según el nivel, el tutor cambia:

| Nivel | Frases | Español en la respuesta | Explicaciones |
| --- | --- | --- | --- |
| A1 | Muy cortas, presente | Una línea si el alumno se pierde | Español simple |
| A2 | Cortas, pasado y futuro | Solo si lo pide | Español simple |
| B1 | Naturales, máximo 2 palabras nuevas | No | Español |
| B2 en adelante | Naturales | Nunca | Inglés |

### Textos por nivel

El conteo de palabras conocidas lo hace el código, no el modelo. Una palabra cuenta como conocida si está en las listas CEFR-J en el nivel del alumno o en uno menor, o si la app la manda en `known_words` (las palabras que el alumno ya aprendió). Las palabras del glosario y las `target_words` cuentan como conocidas porque se enseñan en ese momento. Si el texto no llega al mínimo (`min_coverage`, 95 % por defecto), se vuelve a pedir evitando las palabras difíciles, hasta 3 veces, y se devuelve el mejor intento con `meets_target`.

## Configuración

Todo se configura en `.env` (copia de `.env.example`).

| Variable | Valor recomendado | Notas |
| --- | --- | --- |
| `LLM_BASE_URL` | `http://host.docker.internal:11434/v1` | Ollama instalado en Windows |
| `LLM_MODEL` | `qwen3.5:4b` | Tutor principal |
| `LLM_REASONING_EFFORT` | `none` | Apaga el razonamiento de Qwen para que responda más rápido |
| `LLM_FALLBACK_*` | Groq, `openai/gpt-oss-20b` | Respaldo si Ollama no responde |
| `LLM_GRADER_*` | Groq, `openai/gpt-oss-120b`; o `qwen3:8b` en Ollama | Para la prueba de nivel y la escritura |
| `STT_URL`, `PRONUNCIATION_URL`, `TTS_URL` | Ver `.env.example` | Solo con el perfil `voz` |
| `WHISPER_MODEL` | `small` | `base` es más rápido y menos preciso |

Para crear la clave de Groq: entra a console.groq.com con una cuenta gratuita, crea una API key y ponla en `LLM_FALLBACK_API_KEY` y `LLM_GRADER_API_KEY`. Según un sitio que recopila los planes gratuitos (noviembre de 2026), el límite es de 1,000 solicitudes al día; conviene confirmarlo en la consola de Groq.

## Procedimiento de instalación en la PC (Windows)

1. Instalar Ollama: `winget install Ollama.Ollama`.
2. Descargar los modelos: `ollama pull qwen3.5:4b` (unos 3.4 GB) y, para calificar sin internet, `ollama pull qwen3:8b` (unos 5.2 GB).
3. Copiar `.env.example` como `.env` y llenar las claves de Groq, si se usan.
4. Arrancar el servidor: `docker compose up -d`.
5. Opcional, voz en el servidor: poner las tres URL de voz en `.env` y correr `docker compose --profile voz up -d`. La primera vez descarga unos 3 GB (Whisper small, Kokoro y los modelos de OpenPronounce).
6. Revisar que todo esté encendido: abrir `http://localhost:8080/ai/v1/status`.

## Medir el tutor con un modelo real

Con Ollama corriendo, desde la carpeta `ai/`:

```
pip install -e .
python -m scripts.evaluar_tutor --url http://localhost:11434/v1 --modelo qwen3.5:4b
python -m scripts.evaluar_tutor --url http://localhost:11434/v1 --modelo qwen3:8b
```

El script prueba 20 frases con errores típicos de hispanohablantes (`ai/eval/casos.jsonl`) y genera dos textos. Después escribe un informe en `ai/eval/resultados/` con los segundos por respuesta, si las etiquetas de error son las esperadas y cuántas falsas alarmas hubo.

Criterio para decidir: si la mediana pasa de 6 segundos o el modelo acierta menos de 13 de las 17 frases con error, conviene poner Groq como modelo principal y dejar Ollama como respaldo, intercambiando los valores de `LLM_*` y `LLM_FALLBACK_*`.

## Audios de las lecciones

Los audios de las lecciones se generan una vez con Kokoro y se guardan como archivos, para que la app los reproduzca sin internet:

```
python -m scripts.generar_audios lecciones.jsonl audios/ --url http://localhost:8880/v1/audio/speech --velocidad 0.9
```

Cada línea de `lecciones.jsonl` es `{"id": "...", "text": "...", "voice": "af_heart", "speed": 0.9}`. Los audios que ya existen no se vuelven a generar.

## Licencias

| Pieza | Licencia | Nota |
| --- | --- | --- |
| Qwen3.5 4B, Qwen3 8B | Apache 2.0 | |
| whisper.cpp | MIT | |
| Kokoro 82M y Kokoro-FastAPI | Apache 2.0 | |
| OpenPronounce | AGPL-3.0 | Corre como servicio aparte. Su referencia de voz por defecto (gTTS) envía la frase de la lección a Google |
| Listas CEFR-J 1.5 | Uso libre citando la fuente | Ver `ai/app/data/LICENSE.md` |
| Octanove C1/C2 | CC BY-SA 4.0 | |

## Registro de cambios

### 2026-12-22: versión 0.2.0

- Correcciones con la lista cerrada de 21 tipos de error del método, más el campo `area`.
- El tutor sigue las reglas del método: reformula los errores, explica como máximo 3, va quitando el español según el nivel y acepta un objetivo de lección (`goal`) y palabras para reforzar (`target_words`).
- Niveles con subnivel (`A1.2`).
- Nuevo modelo calificador opcional (`LLM_GRADER_*`) para la prueba de nivel y la escritura.
- Nuevas rutas `/v1/status`, `/v1/placement/grade`, `/v1/text/check`, `/v1/text/generate`, `/v1/text/simplify` y `/v1/speech/tts`.
- Pronunciación: se corrigieron los campos que se envían a OpenPronounce (`file`, `expected_text`, `lang`) y la respuesta ahora tiene un formato fijo, con consejos en español por tipo de error.
- Transcripción: `whisper-server` convierte el audio del celular (m4a) con `--convert` y detecta si el alumno habla en español.
- Perfil `voz` en `docker-compose.yml` con whisper.cpp, Kokoro y OpenPronounce.
- Juegos de rol: campo `roleplay` en el tutor y `goals_met` en la respuesta (pedido del hilo de integración).
- Scripts `evaluar_tutor` (velocidad y calidad con un modelo real) y `generar_audios`.
- Las rutas que ya existían siguen igual. El único cambio visible es que `tag` ahora trae ids como `GRAM_TENSE_CHOICE` en lugar de etiquetas libres como `verb-tense`.

### Pendiente

- Correr `evaluar_tutor` en la PC de Diego y decidir si el tutor principal se queda en Ollama o pasa a Groq.
- Probar el perfil `voz` en Docker Desktop. Hasta ahora solo se probó con pruebas automáticas que simulan cada servicio.

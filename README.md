# Aprende Inglés

App Android para que hispanohablantes aprendan inglés escuchando, hablando, leyendo y escribiendo, con un tutor de IA que se adapta a cada alumno. Uso privado (Diego, familia y conocidos); se instala como APK, sin Play Store.

Propuesta de arquitectura aprobada: <https://claude.ai/artifact/TtFFv4atubkG8Ak3rsnag9>

## Partes

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `app/` | App del celular | Expo (React Native + TypeScript) |
| `backend/` | Usuarios, contenido, progreso, respaldos | PocketBase (SQLite) |
| `ai/` | Tutor, corrección de escritura, voz | Python + FastAPI, modelos intercambiables |
| `proxy/` | Una sola dirección para el celular (`/ai/*` → IA, lo demás → PocketBase) | Caddy |
| `docs/` | Guías de instalación y operación | |

```
Celular ──https──> Tailscale Funnel ──> proxy :8080 ──> PocketBase :8090
                                                  └──> Servicio de IA :8000 ──> Ollama / Groq / whisper.cpp
```

## Puesta en marcha

En Windows, con doble clic en `scripts/windows/Iniciar.bat`: ver [docs/puesta-en-marcha.md](docs/puesta-en-marcha.md). App: [docs/apk.md](docs/apk.md). Cambios y propuestas: [docs/cambios.md](docs/cambios.md).

## Pruebas

Corren solas en GitHub Actions con cada cambio (`.github/workflows/ci.yml`):

- `backend/`: reglas de acceso, invitaciones, privacidad de conversaciones, respaldos programados.
- `ai/`: respuestas del tutor, respaldo automático entre modelos, sesión validada contra PocketBase.
- `app/`: tipos de TypeScript, sincronización sin señal y cliente del tutor.

## Datos personales

El repositorio es público. Nunca se suben datos de alumnos, contraseñas ni el archivo `.env`; los datos viven solo en `data/` en la PC (ignorado por git) y en los respaldos.

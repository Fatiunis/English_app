# Registro de cambios y propuestas

Lo más reciente arriba. Cada entrada dice qué cambió, por qué, y si fue propuesta o aprobada por Diego.

| Fecha | Cambio | Estado |
| --- | --- | --- |
| 2026-12-22 | Respaldo del progreso del alumno en el servidor (`learner_profile.app_state`); al reinstalar la app o cambiar de teléfono se recupera al iniciar sesión | Decisión técnica dentro de la aprobación de Diego |
| 2026-12-22 | App versión 1 funcional: registro con invitación, prueba de nivel adaptativa, inicio con sesión del día, lecciones con 14 tipos de actividades y juegos, tutor Max por voz, repaso FSRS, progreso, perfil y panel de Diego ([app.md](app.md)) | Aprobado por Diego ("crea todo lo necesario… no necesitas mi aprobación") |
| 2026-12-22 | Diseño con la paleta de Diego (marfil, chocolate, verde azulado, terracota, salvia) en tokens editables (`app/src/theme/tokens.ts`) | Aprobado por Diego (paleta enviada por él) |
| 2026-12-22 | Unidades A1.1 empaquetadas en la app para usarse sin señal; audio con la voz del teléfono mientras llega el audio grabado | Decisión técnica dentro de la aprobación de Diego |
| 2026-12-22 | APK automático en GitHub Actions con enlace fijo de descarga; firma con llave privada opcional por secretos ([apk.md](apk.md)) | Aprobado por Diego ("procede con lo que mejor consideres") |
| 2026-12-22 | Scripts de Windows `Instalar.bat`, `Iniciar.bat`, `Invitar.bat` ([puesta-en-marcha.md](puesta-en-marcha.md)) | Aprobado |
| 2026-12-22 | La dirección del servidor se puede escribir en la app (`setServerUrl`) | Aprobado |
| 2026-12-22 | Rama `main` creada con la base del proyecto | Aprobado |
| 2026-12-17 | Base del proyecto: app Expo, backend PocketBase, servicio de IA, pruebas automáticas | Aprobado (arquitectura aprobada el 2026-12-16) |
| 2026-12-17 | Acceso desde los celulares con Tailscale Funnel | Elegido por Diego |

## Propuestas pendientes

- **Audio grabado con Kokoro** para historias y palabras (hoy suena la voz del teléfono). Ver [app.md](app.md#pendiente-para-siguientes-versiones).
- **Plan diario adaptativo** con `planSession` del método en la pantalla de inicio.

- **Llave de firma propia del APK**: recomendada antes de repartir la app a la familia. Pasos en [apk.md](apk.md#firma-del-apk-recomendado-antes-de-repartirlo).
- **Rama por defecto del repositorio**: cambiarla a `main` en GitHub → Settings → General → Default branch (Claude no tiene permiso para esa configuración).

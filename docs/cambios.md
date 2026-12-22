# Registro de cambios y propuestas

Lo más reciente arriba. Cada entrada dice qué cambió, por qué, y si fue propuesta o aprobada por Diego.

| Fecha | Cambio | Estado |
| --- | --- | --- |
| 2026-12-22 | APK automático en GitHub Actions con enlace fijo de descarga; firma con llave privada opcional por secretos ([apk.md](apk.md)) | Aprobado por Diego ("procede con lo que mejor consideres") |
| 2026-12-22 | Scripts de Windows `Instalar.bat`, `Iniciar.bat`, `Invitar.bat` ([puesta-en-marcha.md](puesta-en-marcha.md)) | Aprobado |
| 2026-12-22 | La dirección del servidor se puede escribir en la app (`setServerUrl`) | Aprobado |
| 2026-12-22 | Rama `main` creada con la base del proyecto | Aprobado |
| 2026-12-17 | Base del proyecto: app Expo, backend PocketBase, servicio de IA, pruebas automáticas | Aprobado (arquitectura aprobada el 2026-12-16) |
| 2026-12-17 | Acceso desde los celulares con Tailscale Funnel | Elegido por Diego |

## Propuestas pendientes

- **Llave de firma propia del APK**: recomendada antes de repartir la app a la familia. Pasos en [apk.md](apk.md#firma-del-apk-recomendado-antes-de-repartirlo).
- **Rama por defecto del repositorio**: cambiarla a `main` en GitHub → Settings → General → Default branch (Claude no tiene permiso para esa configuración).

# Backend (PocketBase)

PocketBase guarda usuarios, contenido, progreso y audios en un solo archivo SQLite, y trae un panel web en `/_/`.

- `pb_migrations/`: tablas y reglas de acceso. Se aplican solas al arrancar.
- `pb_hooks/invites.pb.js`: ruta `POST /api/english/redeem-invite` para crear una cuenta con una invitación.
- `pb_hooks/backups.pb.js`: respaldo completo cada noche a las 3:00, guarda los últimos 14; sube copia a S3 (Backblaze B2) si se configuran las variables `BACKUP_S3_*`.
- `tests/`: pruebas de reglas de acceso contra un PocketBase en marcha.

## Reglas de acceso

| Datos | Alumno | Admin (Diego) |
| --- | --- | --- |
| Contenido (habilidades, unidades, preguntas) | Lee | Lee |
| Su progreso, intentos, errores, tarjetas | Lee y escribe lo suyo | Lee de todos |
| Conversaciones con el tutor | Solo las suyas | No las ve |
| Invitaciones | No | No (solo el superusuario en el panel) |

El superusuario del panel de PocketBase ve todo: esa cuenta es solo para mantenimiento.

## Ids generados en el teléfono

Para sincronizar sin señal, la app crea cada registro con su propio `id` (15 caracteres `a-z0-9`). Si un envío se reintenta, PocketBase responde 400 por id repetido y la app lo da por guardado.

## Probar en local

```bash
./pocketbase superuser upsert superuser@example.test test-superuser-pass --dir=./pb_data
./pocketbase serve --dir=./pb_data --migrationsDir=./pb_migrations --hooksDir=./pb_hooks
PB_ADMIN_EMAIL=superuser@example.test PB_ADMIN_PASSWORD=test-superuser-pass npm test
```

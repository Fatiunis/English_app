# Puesta en marcha en la PC de Diego (Windows)

## 1. Instalar una sola vez

1. [Docker Desktop](https://www.docker.com/products/docker-desktop/) (activar "Start Docker Desktop when you sign in").
2. [Ollama para Windows](https://ollama.com/download) y descargar el modelo del tutor: `ollama pull qwen3.5:4b`.
3. [Tailscale para Windows](https://tailscale.com/download), iniciar sesión.
4. [Git](https://git-scm.com/download/win) y clonar este repositorio.

## 2. Configurar

1. Copiar `.env.example` como `.env` y revisar los valores.
2. Arrancar todo: `docker compose up -d` desde la carpeta del repositorio.
3. Crear la cuenta técnica (superusuario) de PocketBase:
   `docker compose exec pocketbase /pb/pocketbase superuser upsert TU_CORREO TU_CONTRASEÑA --dir=/pb/pb_data`
   Esta cuenta ve todo; úsala solo para mantenimiento.
4. Panel de administración: <http://localhost:8080/_/>

## 3. Publicar para los celulares (Tailscale Funnel)

1. En la consola de Tailscale, activar MagicDNS y HTTPS, y permitir Funnel para esta PC.
2. En una terminal: `tailscale funnel --bg 8080`
3. Tailscale muestra la dirección fija, del tipo `https://nombre-pc.tu-tailnet.ts.net`. Esa dirección se pone en `EXPO_PUBLIC_API_URL` al compilar la app.

Los alumnos no instalan Tailscale: solo la app.

## 4. Invitar a alguien

1. En el panel (`/_/`), colección `invites`, crear un registro con un `code` (al menos 6 caracteres) y `role` = `student` (o `admin` para Diego).
2. Mandar el código a la persona; lo escribe en la app al crear su cuenta. Cada código sirve una sola vez.

## 5. Respaldos

- PocketBase hace una copia completa cada noche a las 3:00 y guarda las últimas 14 (panel → Settings → Backups).
- Para guardar copia también en la nube, crear un bucket en Backblaze B2 y llenar las variables `BACKUP_S3_*` en `.env`; luego `docker compose up -d` otra vez.
- Restaurar: panel → Settings → Backups → elegir copia → Restore.

## 6. Actualizar

`git pull` y `docker compose up -d --build`. Las migraciones de la base de datos se aplican solas.

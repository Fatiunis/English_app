# Puesta en marcha en la PC de Diego (Windows)

Todo se hace con tres archivos de la carpeta `scripts\windows`, con doble clic.

## 1. Primera vez

1. Descargar el proyecto: en https://github.com/Fatiunis/English_app → botón **Code** → **Download ZIP**, y descomprimirlo (por ejemplo en `Documentos\English_app`). Con Git: `git clone https://github.com/Fatiunis/English_app`.
2. Clic derecho en **`Instalar.bat`** → *Ejecutar como administrador*. Instala Docker Desktop, Ollama, Tailscale y Git con `winget`.
3. Reiniciar la computadora y seguir los pasos que muestra el script:
   - En Docker Desktop → Settings → General, activar *Start Docker Desktop when you sign in*.
   - Abrir Tailscale e iniciar sesión.
   - En https://login.tailscale.com/admin/dns activar **MagicDNS** y **HTTPS Certificates**.
   - La primera vez que se publique, Tailscale puede abrir una página para permitir **Funnel** en esta computadora: aceptar.
4. Doble clic en **`Iniciar.bat`**. La primera vez:
   - descarga el modelo del tutor (unos minutos),
   - arranca el servidor,
   - pide un correo y contraseña para la **cuenta técnica** del panel (solo para mantenimiento; ve todo, guárdala bien),
   - publica el servidor y muestra la **dirección para la app**.

## 2. Día a día

- El servidor arranca solo cuando se enciende la PC (Docker Desktop lo levanta). Si algo no responde, doble clic en `Iniciar.bat`.
- La app solo funciona mientras la PC esté encendida y con internet.
- Panel de administración: http://localhost:8080/_/

## 3. Invitar a alguien

Doble clic en **`Invitar.bat`**: pide la cuenta técnica, para quién es y si es administrador, y muestra:

- el **código** (un solo uso, vence en 14 días),
- la **dirección del servidor**,
- el enlace para **descargar la app** (ver [apk.md](apk.md)).

Se le manda eso a la persona por WhatsApp.

## 4. Respaldos

- Copia completa cada noche a las 3:00; se guardan las últimas 14 (panel → Settings → Backups).
- Copia en la nube (opcional): crear un bucket en Backblaze B2 y llenar `BACKUP_S3_*` en el archivo `.env`; luego `Iniciar.bat`.
- Restaurar: panel → Settings → Backups → elegir copia → Restore.

## 5. Actualizar el servidor

Descargar el ZIP nuevo (o `git pull`) y doble clic en `Iniciar.bat`. Las migraciones de la base de datos se aplican solas; los datos están en la carpeta `data\`, que no se toca.

## Si algo falla

| Síntoma | Qué hacer |
| --- | --- |
| "Falta Docker Desktop" | Correr `Instalar.bat` como administrador |
| Docker no arranca | Abrir Docker Desktop a mano; en equipos nuevos puede pedir activar WSL, aceptar y reiniciar |
| La app dice que no hay conexión | Revisar que la PC esté encendida y correr `Iniciar.bat` |
| El tutor no responde | En una terminal: `ollama list` debe mostrar el modelo; si no, `Iniciar.bat` lo descarga |
| Ver errores del servidor | En la carpeta del proyecto: `docker compose logs --tail 100` |

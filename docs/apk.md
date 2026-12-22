# El APK de la app

## Descargar e instalar

Enlace fijo a la última versión (se actualiza sola con cada cambio en `main`):

**https://github.com/Fatiunis/English_app/releases/download/app-latest/aprende-ingles.apk**

1. Abrir el enlace en el celular Android y descargar.
2. Abrir el archivo. Android pedirá permitir "instalar apps de origen desconocido" para el navegador: aceptar.
3. Al entrar por primera vez, la app pide la **dirección del servidor** (la que muestra `Iniciar.bat`, del tipo `https://nombre-pc.tu-tailnet.ts.net`) y el **código de invitación**.

Para actualizar, se descarga e instala el APK nuevo encima: no se pierden datos, porque viven en el servidor.

## Cómo se compila

El workflow `.github/workflows/apk.yml` corre en GitHub Actions, gratis y sin cuenta de Expo ni de Google:

1. `npx expo prebuild` genera el proyecto Android a partir de `app/app.json` y `app/app.config.js`.
2. Gradle compila el APK de producción (`assembleRelease`) para celulares de 64 y 32 bits.
3. El APK queda como artefacto de la compilación y, si es `main`, se publica en la versión `app-latest`.

Cada compilación usa como `versionCode` el número de la compilación, así Android acepta instalarlo encima.

Para compilar a mano con la dirección del servidor ya incluida: GitHub → Actions → APK → Run workflow → escribir la dirección. También se puede fijar una vez en Settings → Secrets and variables → Actions → Variables → `API_URL`.

## Firma del APK (recomendado antes de repartirlo)

Android solo instala una actualización si viene firmada con la misma llave. Mientras no haya llave propia, el APK se firma con la **llave de depuración** del proyecto: funciona, pero es una llave conocida públicamente, así que alguien podría hacer un APK falso que se instale encima.

Para usar una llave privada (una sola vez, en la PC):

1. Crear la llave (necesita Java; viene con Android Studio, o instalar `winget install EclipseAdoptium.Temurin.17.JDK`):
   ```
   keytool -genkeypair -v -keystore aprende-ingles.keystore -alias aprende-ingles -keyalg RSA -keysize 2048 -validity 10000
   ```
   Guardar el archivo y las contraseñas en un lugar seguro (si se pierden, hay que desinstalar e instalar de nuevo en todos los celulares).
2. Convertirla a texto: `certutil -encode aprende-ingles.keystore llave.txt` y copiar el contenido **sin** las líneas `-----BEGIN/END CERTIFICATE-----`.
3. En GitHub → Settings → Secrets and variables → Actions → New repository secret, crear:
   - `ANDROID_KEYSTORE_BASE64`: el texto del paso 2
   - `ANDROID_KEYSTORE_PASSWORD`: contraseña del almacén
   - `ANDROID_KEY_ALIAS`: `aprende-ingles`
   - `ANDROID_KEY_PASSWORD`: contraseña de la llave
4. Lanzar el workflow APK. Desde entonces todos los APK salen con la llave privada. Quien ya tenía instalada la versión con llave de depuración debe desinstalarla una vez e instalar la nueva. Antes de desinstalar, abrir la app con internet un momento: así sube su respaldo y lo que tenga pendiente, y al entrar con la versión nueva recupera todo su progreso.

La llave **nunca** se sube al repositorio (es público).

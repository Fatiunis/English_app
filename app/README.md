# App móvil (Expo)

- `src/app/`: pantallas (Expo Router). Por ahora son las de la plantilla; la interfaz se construye cuando Diego apruebe el diseño.
- `src/lib/pocketbase.ts`: sesión, invitaciones y envío de datos a PocketBase.
- `src/lib/outbox.ts`: guarda intentos, errores y repasos sin señal y los sube cuando vuelve la conexión.
- `src/lib/ai.ts`: llamadas al tutor y a la corrección de escritura.
- `src/lib/config.ts`: dirección del servidor (`EXPO_PUBLIC_API_URL`).

## Comandos

```bash
npm install
EXPO_PUBLIC_API_URL=https://nombre-pc.tu-tailnet.ts.net npx expo start
npm test            # pruebas
npm run typecheck   # tipos
npx eas-cli@latest build -p android --profile preview   # APK en la nube de Expo
```

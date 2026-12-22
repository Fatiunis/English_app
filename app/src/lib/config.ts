import Storage from 'expo-sqlite/kv-store';

/**
 * Dirección del servidor (la PC de Diego publicada con Tailscale Funnel),
 * por ejemplo https://pc-diego.tu-tailnet.ts.net
 *
 * Orden de prioridad:
 *  1. La que el alumno guardó en la app (pantalla de inicio de sesión).
 *  2. La que se fijó al compilar el APK (EXPO_PUBLIC_API_URL).
 *  3. La del emulador de Android apuntando a la PC (solo para desarrollo).
 * El proxy del servidor manda /ai/* al servicio de IA y lo demás a PocketBase.
 */
const KEY = 'server_url';
const BUILT_IN = process.env.EXPO_PUBLIC_API_URL ?? '';
const DEV_FALLBACK = 'http://10.0.2.2:8080';

export function normalizeServerUrl(url: string): string {
  let u = url.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}

export function getServerUrl(): string {
  let saved: string | null = null;
  try {
    saved = Storage.getItemSync(KEY);
  } catch {
    saved = null;
  }
  return normalizeServerUrl(saved || BUILT_IN || DEV_FALLBACK);
}

/** true si el APK ya trae la dirección y no hace falta pedirla. */
export function hasBuiltInServerUrl(): boolean {
  return BUILT_IN.trim() !== '';
}

const listeners = new Set<(url: string) => void>();

export function onServerUrlChange(fn: (url: string) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setServerUrl(url: string): string {
  const normalized = normalizeServerUrl(url);
  Storage.setItemSync(KEY, normalized);
  listeners.forEach((fn) => fn(normalized));
  return normalized;
}

export function getAiUrl(): string {
  return `${getServerUrl()}/ai`;
}

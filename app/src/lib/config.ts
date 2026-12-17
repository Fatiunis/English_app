/**
 * Dirección del servidor (la PC de Diego publicada con Tailscale Funnel).
 * Se define al compilar con EXPO_PUBLIC_API_URL, por ejemplo
 * https://pc-diego.tu-tailnet.ts.net
 * El proxy del servidor manda /ai/* al servicio de IA y lo demás a PocketBase.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8080').replace(/\/+$/, '');
export const AI_URL = `${API_URL}/ai`;

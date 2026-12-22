import { ClientResponseError } from 'pocketbase';

/** Mensaje en español para errores del servidor. */
export function friendlyError(e: unknown): string {
  if (e instanceof ClientResponseError) {
    if (e.status === 0) return 'No hay conexión con el servidor. Revisa tu internet o la dirección del servidor.';
    if (e.status === 400) {
      const msg = (e.response?.message as string | undefined) ?? '';
      if (/invite|invitaci/i.test(msg)) return 'El código de invitación no es válido o ya se usó.';
      if (/auth|password|identity/i.test(msg)) return 'Correo o contraseña incorrectos.';
      return msg || 'Revisa los datos e intenta otra vez.';
    }
    if (e.status === 404) return 'El código de invitación no existe.';
    if (e.status === 409) return 'Ya existe una cuenta con ese correo.';
    if (e.status === 429) return 'Demasiados intentos. Espera un minuto.';
    return e.message || 'Algo salió mal en el servidor.';
  }
  return 'Algo salió mal. Intenta otra vez.';
}

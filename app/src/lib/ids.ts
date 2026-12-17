const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Id de 15 caracteres [a-z0-9], el formato que acepta PocketBase.
 * Se crea en el teléfono para que un registro guardado sin señal
 * no se duplique si el envío se reintenta.
 */
export function newId(random: () => number = Math.random): string {
  let id = '';
  for (let i = 0; i < 15; i++) id += ALPHABET[Math.floor(random() * ALPHABET.length)];
  return id;
}

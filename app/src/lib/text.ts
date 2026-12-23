/** Comparación de lo que dijo o escribió el alumno con la frase esperada. */

/** Normaliza para comparar lo dicho con lo esperado (sin puntuación ni mayúsculas). */
export function normalize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am',
  "you're": 'you are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "we're": 'we are',
  "they're": 'they are',
  "isn't": 'is not',
  "aren't": 'are not',
  "don't": 'do not',
  "doesn't": 'does not',
  "can't": 'can not',
  cannot: 'can not',
  "what's": 'what is',
  "where's": 'where is',
  "that's": 'that is',
  "there's": 'there is',
  "let's": 'let us',
};

function expand(words: string[]): string[] {
  return words.flatMap((w) => (CONTRACTIONS[w] ?? w).split(' '));
}

/**
 * Puntaje 0..1 de qué tanto de la frase esperada se dijo, palabra por palabra
 * (subsecuencia común más larga), y qué palabras faltaron.
 */
export function matchScore(expected: string, said: string): { score: number; missing: string[] } {
  const a = expand(normalize(expected));
  const b = expand(normalize(said));
  if (a.length === 0) return { score: 0, missing: [] };
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  // Reconstruye qué palabras esperadas sí aparecieron.
  const hit = new Array(a.length).fill(false);
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      hit[i - 1] = true;
      i--;
      j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) i--;
    else j--;
  }
  return { score: dp[a.length][b.length] / a.length, missing: a.filter((_, k) => !hit[k]) };
}

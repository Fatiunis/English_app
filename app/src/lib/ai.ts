import { getAiUrl } from './config';

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type Correction = {
  original: string;
  corrected: string;
  explanation_es: string;
  tag: string;
};

export type TutorTurn = { role: 'user' | 'tutor'; text: string };

export class AIError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function post<T>(path: string, token: string, body: unknown, fetchImpl: typeof fetch = fetch): Promise<T> {
  const res = await fetchImpl(`${getAiUrl()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: token },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = 'El tutor no respondió.';
    try {
      detail = (await res.json()).detail ?? detail;
    } catch {}
    throw new AIError(res.status, detail);
  }
  return (await res.json()) as T;
}

export function tutorReply(
  token: string,
  input: { level: Level; history: TutorTurn[]; profile?: Record<string, unknown> },
  fetchImpl?: typeof fetch,
) {
  return post<{ reply: string; corrections: Correction[] }>('/v1/tutor/reply', token, input, fetchImpl);
}

export function writingFeedback(token: string, input: { level: Level; text: string }, fetchImpl?: typeof fetch) {
  return post<{ corrected_text: string; score: number; corrections: Correction[]; comment_es: string }>(
    '/v1/writing/feedback',
    token,
    input,
    fetchImpl,
  );
}

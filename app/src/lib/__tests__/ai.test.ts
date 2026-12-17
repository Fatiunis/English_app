import { AIError, tutorReply } from '../ai';

describe('tutorReply', () => {
  it('envía la sesión y el historial al servicio de IA', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: true,
      json: async () => ({ reply: 'Hi!', corrections: [] }),
    })) as unknown as typeof fetch;
    const res = await tutorReply('tok', { level: 'A1', history: [{ role: 'user', text: 'hello' }] }, fetchMock);
    expect(res.reply).toBe('Hi!');
    const [url, init] = (fetchMock as jest.Mock).mock.calls[0];
    expect(url).toMatch(/\/ai\/v1\/tutor\/reply$/);
    expect(init.headers.Authorization).toBe('tok');
  });

  it('convierte errores del servidor en un mensaje en español', async () => {
    const fetchMock = jest.fn(async () => ({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'El tutor no está disponible en este momento.' }),
    })) as unknown as typeof fetch;
    await expect(
      tutorReply('tok', { level: 'A1', history: [{ role: 'user', text: 'hi' }] }, fetchMock),
    ).rejects.toEqual(new AIError(503, 'El tutor no está disponible en este momento.'));
  });
});

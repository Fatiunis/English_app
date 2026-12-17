import { Outbox, type KeyValueStore, type OutboxItem, type SendResult } from '../outbox';
import { newId } from '../ids';

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  async getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  async setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('newId', () => {
  it('crea ids de 15 caracteres válidos para PocketBase', () => {
    for (let i = 0; i < 50; i++) expect(newId()).toMatch(/^[a-z0-9]{15}$/);
  });
});

describe('Outbox', () => {
  it('guarda sin señal y sube en orden cuando vuelve la conexión', async () => {
    let online = false;
    const seen: string[] = [];
    const box = new Outbox(new MemoryStore(), async (item: OutboxItem): Promise<SendResult> => {
      if (!online) return 'retry';
      seen.push(item.data.tag as string);
      return 'ok';
    });
    await box.add('error_log', { tag: 'a' });
    await box.add('error_log', { tag: 'b' });

    expect(await box.flush()).toEqual({ sent: 0, pending: 2 });
    online = true;
    expect(await box.flush()).toEqual({ sent: 2, pending: 0 });
    expect(seen).toEqual(['a', 'b']);
  });

  it('da por guardado un reintento que el servidor ya tenía', async () => {
    const box = new Outbox(new MemoryStore(), async () => 'duplicate');
    await box.add('attempts', { correct: true });
    expect(await box.flush()).toEqual({ sent: 1, pending: 0 });
  });

  it('descarta lo que el servidor rechaza como inválido sin frenar lo demás', async () => {
    const box = new Outbox(new MemoryStore(), async (i) => (i.data.bad ? 'reject' : 'ok'));
    await box.add('attempts', { bad: true });
    await box.add('attempts', { bad: false });
    expect(await box.flush()).toEqual({ sent: 1, pending: 0 });
  });

  it('conserva el id del teléfono en los datos enviados', async () => {
    const sent: OutboxItem[] = [];
    const box = new Outbox(new MemoryStore(), async (i) => {
      sent.push(i);
      return 'ok';
    });
    const id = await box.add('attempts', { correct: true });
    await box.flush();
    expect(sent[0].data.id).toBe(id);
  });

  it('no sube dos veces si se llama flush en paralelo', async () => {
    let calls = 0;
    const box = new Outbox(new MemoryStore(), async () => {
      calls++;
      return 'ok';
    });
    await box.add('attempts', {});
    await Promise.all([box.flush(), box.flush()]);
    expect(calls).toBe(1);
  });
});

/**
 * Bandeja de salida para trabajar sin señal.
 * Cada intento, error o repaso se guarda primero en el teléfono y se sube
 * a PocketBase cuando hay conexión. Como el id se crea en el teléfono,
 * un reintento de algo que ya llegó responde 400 por id repetido y se da por guardado.
 */
import { newId } from './ids';

export type OutboxItem = {
  id: string;
  collection: string;
  data: Record<string, unknown>;
  tries: number;
};

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type SendResult = 'ok' | 'duplicate' | 'retry' | 'reject';
export type Sender = (item: OutboxItem) => Promise<SendResult>;

const KEY = 'outbox.v1';
const MAX_TRIES = 20;

export class Outbox {
  private flushing: Promise<{ sent: number; pending: number }> | null = null;

  constructor(
    private store: KeyValueStore,
    private send: Sender,
  ) {}

  async list(): Promise<OutboxItem[]> {
    const raw = await this.store.getItem(KEY);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  }

  private async save(items: OutboxItem[]) {
    await this.store.setItem(KEY, JSON.stringify(items));
  }

  /** Guarda un registro para subirlo; devuelve el id que tendrá en el servidor. */
  async add(collection: string, data: Record<string, unknown>): Promise<string> {
    const id = typeof data.id === 'string' ? data.id : newId();
    const items = await this.list();
    items.push({ id, collection, data: { ...data, id }, tries: 0 });
    await this.save(items);
    return id;
  }

  /** Sube lo pendiente en orden. Si ya hay una subida en curso, espera esa misma. */
  flush(): Promise<{ sent: number; pending: number }> {
    if (!this.flushing) {
      this.flushing = this.doFlush().finally(() => {
        this.flushing = null;
      });
    }
    return this.flushing;
  }

  private async doFlush() {
    const items = await this.list();
    const keep: OutboxItem[] = [];
    let sent = 0;
    let stop = false;
    for (const item of items) {
      if (stop) {
        keep.push(item);
        continue;
      }
      let result: SendResult;
      try {
        result = await this.send(item);
      } catch {
        result = 'retry';
      }
      if (result === 'ok' || result === 'duplicate') {
        sent++;
      } else if (result === 'retry') {
        // Sin señal o servidor apagado: se para aquí y se conserva el orden.
        if (item.tries + 1 < MAX_TRIES) keep.push({ ...item, tries: item.tries + 1 });
        stop = true;
      }
      // 'reject': el servidor dijo que el dato es inválido; se descarta.
    }
    await this.save(keep);
    return { sent, pending: keep.length };
  }
}

import PocketBase, { AsyncAuthStore, ClientResponseError } from 'pocketbase';
import Storage from 'expo-sqlite/kv-store';

import { getServerUrl, onServerUrlChange } from './config';
import { Outbox, type OutboxItem, type SendResult } from './outbox';

const authStore = new AsyncAuthStore({
  save: async (serialized) => Storage.setItem('pb_auth', serialized),
  initial: Storage.getItem('pb_auth').then((v) => v ?? ''),
  clear: async () => Storage.removeItem('pb_auth'),
});

export const pb = new PocketBase(getServerUrl(), authStore);

// Si el alumno cambia la dirección del servidor, el cliente la usa de inmediato.
onServerUrlChange((url) => {
  pb.baseURL = url;
});

/** Crea la cuenta con el código de invitación que entrega Diego. */
export async function redeemInvite(input: { code: string; email: string; password: string; name: string }) {
  const res = await pb.send('/api/english/redeem-invite', { method: 'POST', body: input });
  pb.authStore.save(res.token, res.record);
  return res.record;
}

export async function signIn(email: string, password: string) {
  return pb.collection('users').authWithPassword(email, password);
}

export function signOut() {
  pb.authStore.clear();
}

export async function sendToPocketBase(item: OutboxItem): Promise<SendResult> {
  try {
    await pb.collection(item.collection).create(item.data);
    return 'ok';
  } catch (e) {
    if (e instanceof ClientResponseError) {
      if (e.status === 0 || e.status >= 500) return 'retry';
      if (e.status === 401 || e.status === 403) return 'retry';
      if (e.status === 400 && e.response?.data?.id) return 'duplicate';
      return 'reject';
    }
    return 'retry';
  }
}

export const outbox = new Outbox(Storage, sendToPocketBase);

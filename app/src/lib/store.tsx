/**
 * Estado de la app: sesión de PocketBase + progreso local del alumno.
 * El progreso vive en el teléfono (clave por usuario) y los intentos se suben
 * al servidor con la bandeja de salida cuando hay señal.
 */
import Storage from 'expo-sqlite/kv-store';
import type { RecordModel } from 'pocketbase';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { outbox, pb } from './pocketbase';
import { emptyProgress, reviveDates, type Progress } from './progress';

type Ctx = {
  ready: boolean;
  user: RecordModel | null;
  progress: Progress;
  update: (fn: (p: Progress) => Progress) => void;
  /** Guarda un registro para el servidor (intentos, resultado de la prueba, errores). */
  queue: (collection: string, data: Record<string, unknown>) => void;
  signOut: () => void;
};

const AppCtx = createContext<Ctx | null>(null);

const keyFor = (userId: string) => `progress.v1.${userId}`;

/** Lee el respaldo del progreso guardado en el servidor (learner_profile.app_state). */
async function fetchRemote(userId: string): Promise<{ id: string; state: Progress | null } | null> {
  try {
    const rec = await pb
      .collection('learner_profile')
      .getFirstListItem(pb.filter('user = {:u}', { u: userId }), { requestKey: null });
    return { id: rec.id, state: (rec.app_state as Progress | null) ?? null };
  } catch {
    return null;
  }
}

/** Guarda el progreso en el servidor para no perderlo si se cambia de teléfono o se reinstala la app. */
async function pushRemote(userId: string, profileId: string | null, state: Progress): Promise<string | null> {
  try {
    if (profileId) {
      await pb.collection('learner_profile').update(profileId, { app_state: state }, { requestKey: null });
      return profileId;
    }
    const existing = await fetchRemote(userId);
    if (existing) {
      await pb.collection('learner_profile').update(existing.id, { app_state: state }, { requestKey: null });
      return existing.id;
    }
    const rec = await pb.collection('learner_profile').create({ user: userId, app_state: state }, { requestKey: null });
    return rec.id;
  } catch {
    return profileId; // sin señal: se reintenta en el próximo cambio
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<RecordModel | null>(null);
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const progressRef = useRef(progress);
  const userRef = useRef<RecordModel | null>(null);
  const profileIdRef = useRef<string | null>(null);
  const backupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (u: RecordModel | null) => {
    userRef.current = u;
    setUser(u);
    if (!u) {
      progressRef.current = emptyProgress();
      setProgress(progressRef.current);
      return;
    }
    profileIdRef.current = null;
    const raw = await Storage.getItem(keyFor(u.id));
    let p: Progress = raw ? reviveDates(JSON.parse(raw) as Progress) : { ...emptyProgress(), name: u.name };
    if (!raw) {
      // Teléfono nuevo o app reinstalada: recupera el respaldo del servidor si existe.
      const remote = await fetchRemote(u.id);
      if (remote) {
        profileIdRef.current = remote.id;
        if (remote.state) {
          p = reviveDates(remote.state);
          await Storage.setItem(keyFor(u.id), JSON.stringify(p)).catch(() => {});
        }
      }
    }
    if (userRef.current?.id !== u.id) return;
    progressRef.current = p;
    setProgress(p);
    // Al abrir la app con conexión, sube el respaldo por si quedó algo pendiente.
    if (raw) pushRemote(u.id, profileIdRef.current, p).then((id) => (profileIdRef.current = id));
  }, []);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      // AsyncAuthStore carga la sesión guardada en segundo plano: se espera aquí para no
      // mandar al alumno a la bienvenida cada vez que abre la app.
      try {
        const raw = await Storage.getItem('pb_auth');
        if (raw && !pb.authStore.token) {
          const saved = JSON.parse(raw) as { token?: string; record?: RecordModel; model?: RecordModel };
          if (saved.token) pb.authStore.save(saved.token, saved.record ?? saved.model ?? null);
        }
      } catch {}
      const u = pb.authStore.isValid ? (pb.authStore.record as RecordModel | null) : null;
      await load(u);
      if (alive) setReady(true);
      if (u) {
        pb.collection('users')
          .authRefresh()
          .catch(() => {});
        outbox.flush().catch(() => {});
      }
    };
    init();
    const off = pb.authStore.onChange((_token, record) => {
      const next = (record as RecordModel | null) ?? null;
      if (next?.id !== userRef.current?.id) load(next);
      else if (next) setUser(next);
    });
    return () => {
      alive = false;
      off();
    };
  }, [load]);

  const update = useCallback((fn: (p: Progress) => Progress) => {
    const next = fn(progressRef.current);
    progressRef.current = next;
    setProgress(next);
    const u = userRef.current;
    if (!u) return;
    Storage.setItem(keyFor(u.id), JSON.stringify(next)).catch(() => {});
    if (backupTimer.current) clearTimeout(backupTimer.current);
    backupTimer.current = setTimeout(async () => {
      profileIdRef.current = await pushRemote(u.id, profileIdRef.current, progressRef.current);
    }, 4000);
  }, []);

  const queue = useCallback((collection: string, data: Record<string, unknown>) => {
    const u = userRef.current;
    if (!u) return;
    outbox
      .add(collection, { ...data, user: u.id })
      .then(() => outbox.flush())
      .catch(() => {});
  }, []);

  const signOut = useCallback(() => {
    pb.authStore.clear();
  }, []);

  const value = useMemo(
    () => ({ ready, user, progress, update, queue, signOut }),
    [ready, user, progress, update, queue, signOut],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp fuera de AppProvider');
  return c;
}

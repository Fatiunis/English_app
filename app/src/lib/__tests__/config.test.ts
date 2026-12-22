const mockStore = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockStore.get(k) ?? null,
    setItemSync: (k: string, v: string) => mockStore.set(k, v),
  },
}));

import { getAiUrl, getServerUrl, normalizeServerUrl, onServerUrlChange, setServerUrl } from '../config';

describe('dirección del servidor', () => {
  beforeEach(() => mockStore.clear());

  it('agrega https y quita la barra final', () => {
    expect(normalizeServerUrl(' pc-diego.tailnet.ts.net/ ')).toBe('https://pc-diego.tailnet.ts.net');
    expect(normalizeServerUrl('http://10.0.2.2:8080')).toBe('http://10.0.2.2:8080');
  });

  it('usa la dirección guardada por el alumno y avisa del cambio', () => {
    const seen: string[] = [];
    const off = onServerUrlChange((u) => seen.push(u));
    setServerUrl('mi-pc.ts.net');
    off();
    expect(getServerUrl()).toBe('https://mi-pc.ts.net');
    expect(getAiUrl()).toBe('https://mi-pc.ts.net/ai');
    expect(seen).toEqual(['https://mi-pc.ts.net']);
  });

  it('sin dirección guardada usa la de desarrollo', () => {
    expect(getServerUrl()).toBe('http://10.0.2.2:8080');
  });
});

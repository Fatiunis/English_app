/**
 * Voz del teléfono: lectura en inglés (TTS) y reconocimiento de voz.
 * En esta versión todo el audio sale del motor de voz de Android (inglés de EE. UU.),
 * que funciona sin señal si el teléfono tiene la voz descargada.
 */
import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';

export const SLOW_RATE = 0.7;

export function speak(text: string, opts: { slow?: boolean; lang?: string; onDone?: () => void } = {}) {
  Speech.stop();
  Speech.speak(text, {
    language: opts.lang ?? 'en-US',
    rate: opts.slow ? SLOW_RATE : 0.95,
    onDone: opts.onDone,
    onStopped: opts.onDone,
    onError: opts.onDone,
  });
}

export function stopSpeaking() {
  Speech.stop();
}

/** Habla una lista de líneas una tras otra; devuelve una función para cortar. */
export function speakSequence(
  texts: string[],
  opts: { slow?: boolean; onLine?: (i: number) => void; onEnd?: () => void } = {},
) {
  let cancelled = false;
  const next = (i: number) => {
    if (cancelled) return;
    if (i >= texts.length) {
      opts.onEnd?.();
      return;
    }
    opts.onLine?.(i);
    speak(texts[i], { slow: opts.slow, onDone: () => setTimeout(() => next(i + 1), 350) });
  };
  next(0);
  return () => {
    cancelled = true;
    Speech.stop();
  };
}

export type ListenState = 'idle' | 'listening' | 'error';

/** Escucha al alumno en inglés y entrega la transcripción. */
export function useListen() {
  const [state, setState] = useState<ListenState>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const finalRef = useRef<((t: string) => void) | null>(null);
  const lastRef = useRef('');

  useSpeechRecognitionEvent('result', (ev) => {
    const t = ev.results?.[0]?.transcript ?? '';
    lastRef.current = t;
    setTranscript(t);
    if (ev.isFinal) {
      finalRef.current?.(t);
      finalRef.current = null;
    }
  });
  useSpeechRecognitionEvent('end', () => {
    setState((s) => (s === 'error' ? s : 'idle'));
    if (finalRef.current) {
      finalRef.current(lastRef.current);
      finalRef.current = null;
    }
  });
  useSpeechRecognitionEvent('error', (ev) => {
    setState('error');
    setError(
      ev.error === 'no-speech' || ev.error === 'speech-timeout'
        ? 'No te escuché. Toca el micrófono y habla cerca del teléfono.'
        : ev.error === 'not-allowed'
          ? 'Necesito permiso para usar el micrófono.'
          : 'No pude reconocer la voz. Intenta otra vez.',
    );
  });

  useEffect(() => () => ExpoSpeechRecognitionModule.abort(), []);

  const start = useCallback(async (onFinal?: (t: string) => void) => {
    setError(null);
    setTranscript('');
    lastRef.current = '';
    Speech.stop();
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setState('error');
        setError('Necesito permiso para usar el micrófono.');
        return;
      }
      finalRef.current = onFinal ?? null;
      ExpoSpeechRecognitionModule.start({ lang: 'en-US', interimResults: true, maxAlternatives: 1 });
      setState('listening');
    } catch {
      setState('error');
      setError('Este teléfono no tiene reconocimiento de voz disponible.');
    }
  }, []);

  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
  }, []);

  return { state, transcript, error, start, stop, setTranscript };
}

export { matchScore, normalize } from './text';

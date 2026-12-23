/**
 * Actividades y juegos de una lección. Cada una recibe su definición (del JSON de la unidad)
 * y avisa con onDone cuando el alumno la termina. Los intentos se registran con record().
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Chat } from '@/components/Chat';
import { EnglishCard, Feedback, MicButton, OptionButton, Speaker } from '@/components/learn';
import { Button, Card, Chip, Hint, Icon, Row, tap, Txt } from '@/components/ui';
import { IMAGES } from '@/content/images';
import type { Activity, Unit, VocabEntry } from '@/content/types';
import { writingFeedback, type Level } from '@/lib/ai';
import { pb } from '@/lib/pocketbase';
import type { SkillArea } from '@/lib/progress';
import { speak, speakSequence, stopSpeaking, useListen } from '@/lib/speech';
import { matchScore, normalize } from '@/lib/text';
import { colors, fonts, radius, space } from '@/theme/tokens';

export type Recorder = (area: SkillArea, correct: boolean, detail?: Record<string, unknown>) => void;

export type ActivityProps<T extends Activity['type']> = {
  act: Extract<Activity, { type: T }>;
  unit: Unit;
  record: Recorder;
  onDone: () => void;
  /** Mostrar ayudas en español (se retiran con el nivel). */
  spanish: boolean;
  level: Level;
};

function shuffle<T>(arr: T[], seed = 1): T[] {
  const a = [...arr];
  let s = seed;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function Counter({ i, n }: { i: number; n: number }) {
  return <Txt v="caption">{`${i + 1} de ${n}`}</Txt>;
}

function Title({ children, icon }: { children: string; icon?: Parameters<typeof Icon>[0]['name'] }) {
  return (
    <Row>
      {icon ? <Icon name={icon} color={colors.primary} /> : null}
      <Txt v="h3" style={{ flex: 1 }}>
        {children}
      </Txt>
    </Row>
  );
}

// ---------------- Historia (episodio) ----------------

export function StoryActivity({ act, onDone, spanish }: ActivityProps<'story'>) {
  const [mode, setMode] = useState<'both' | 'en' | 'none'>(spanish ? 'both' : 'en');
  const [current, setCurrent] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);

  const playAll = (slow = false) => {
    stopRef.current?.();
    stopRef.current = speakSequence(
      act.lines.map((l) => l.en),
      { slow, onLine: setCurrent, onEnd: () => {
        setCurrent(null);
        setHeard(true);
      } },
    );
  };

  const panelFor = (lineIdx: number) => act.panels?.find((p) => lineIdx >= p.from_line && lineIdx <= p.to_line);
  const shownPanel = panelFor(current ?? 0) ?? act.panels?.[0];
  const svg = shownPanel ? IMAGES[shownPanel.img] : undefined;

  return (
    <View style={{ gap: space.md }}>
      <Title icon="film-outline">{act.title_es ?? 'Episodio'}</Title>
      {act.intro_es && spanish ? <Hint icon="information-circle-outline">{act.intro_es}</Hint> : null}
      {svg ? (
        <View style={styles.panel} accessibilityLabel={shownPanel?.alt_es}>
          <SvgXml xml={svg} width="100%" height="100%" />
        </View>
      ) : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button title="Escuchar todo" icon="play" onPress={() => playAll()} style={{ flex: 1 }} />
        <Button title="🐢 Lento" kind="secondary" onPress={() => playAll(true)} />
      </Row>
      <Row style={{ justifyContent: 'center' }}>
        {(['both', 'en', 'none'] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} style={[styles.seg, mode === m && styles.segOn]}>
            <Txt v="small" color={mode === m ? colors.white : colors.inkSoft}>
              {m === 'both' ? 'Inglés + español' : m === 'en' ? 'Solo inglés' : 'Sin texto'}
            </Txt>
          </Pressable>
        ))}
      </Row>
      <View style={{ gap: space.sm }}>
        {act.lines.map((l, i) => (
          <Pressable
            key={i}
            onPress={() => {
              tap();
              setCurrent(i);
              speak(l.en, { onDone: () => setCurrent(null) });
            }}
            style={[styles.line, current === i && styles.lineOn]}>
            <Txt v="caption" color={colors.accentText}>
              {l.speaker}
            </Txt>
            {mode === 'none' ? (
              <Txt color={colors.muted}>• • •</Txt>
            ) : (
              <Txt v="lead">{l.en}</Txt>
            )}
            {mode === 'both' ? <Txt v="small">{l.es}</Txt> : null}
          </Pressable>
        ))}
      </View>
      <Button testID="activity-next" title={heard ? 'Continuar' : 'Ya lo escuché'} onPress={onDone} kind={heard ? 'primary' : 'secondary'} />
    </View>
  );
}

// ---------------- Palabras nuevas ----------------

export function VocabIntroActivity({ act, unit, onDone, spanish }: ActivityProps<'vocab_intro'>) {
  const entries: VocabEntry[] = act.terms.map(
    (t) => unit.vocab.find((v) => v.term.toLowerCase() === t.toLowerCase()) ?? { term: t, es: '' },
  );
  const [i, setI] = useState(0);
  const v = entries[i];
  useEffect(() => {
    if (v) speak(v.term);
  }, [v]);
  if (!v) return <Button title="Continuar" onPress={onDone} />;
  const img = v.img ? IMAGES[v.img] : undefined;
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon="sparkles-outline">Palabras nuevas</Title>
        <Counter i={i} n={entries.length} />
      </Row>
      <Card style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.md }}>
        {img ? (
          <View style={{ width: 140, height: 140 }}>
            <SvgXml xml={img} width="100%" height="100%" />
          </View>
        ) : v.emoji ? (
          <Txt style={{ fontSize: 64, lineHeight: 76 }}>{v.emoji}</Txt>
        ) : null}
        <Txt v="display" center>
          {v.term}
        </Txt>
        {spanish || true ? <Txt v="lead" color={colors.inkSoft}>{v.es}</Txt> : null}
        <Speaker text={v.term} size="sm" />
        {v.example ? (
          <Pressable onPress={() => speak(v.example!)} style={styles.example}>
            <Icon name="volume-medium-outline" size={18} color={colors.primary} />
            <Txt style={{ flex: 1 }}>{v.example}</Txt>
          </Pressable>
        ) : null}
      </Card>
      <Row>
        {i > 0 ? <Button title="Atrás" kind="secondary" onPress={() => setI(i - 1)} /> : null}
        <Button
          testID="activity-next"
          style={{ flex: 1 }}
          title={i + 1 < entries.length ? 'Siguiente palabra' : 'Continuar'}
          onPress={() => (i + 1 < entries.length ? setI(i + 1) : onDone())}
        />
      </Row>
    </View>
  );
}

// ---------------- Gramática ----------------

export function GrammarTipActivity({ act, onDone }: ActivityProps<'grammar_tip'>) {
  return (
    <View style={{ gap: space.md }}>
      <Chip label="Cómo funciona" icon="construct-outline" bg={colors.accentSoft} fg={colors.accentText} />
      <Txt v="h2">{act.title_es}</Txt>
      <Txt v="lead">{act.body_es}</Txt>
      <View style={{ gap: space.sm }}>
        {act.examples.map((e, i) => (
          <Card key={i} onPress={() => speak(e.en)}>
            <Row>
              <Icon name="volume-medium-outline" color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Txt v="bodyBold">{e.en}</Txt>
                <Txt v="small">{e.es}</Txt>
              </View>
            </Row>
          </Card>
        ))}
      </View>
      <Button testID="activity-next" title="Entendido" onPress={onDone} />
    </View>
  );
}

// ---------------- Preguntas con opciones (escucha y toca, sonidos gemelos, opción múltiple) ----------------

type QItem = { promptEs?: string; say?: string; en?: string; options: string[]; answer: number; explanation?: string };

function QuizRunner({
  items,
  title,
  icon,
  area,
  record,
  onDone,
  big,
}: {
  items: QItem[];
  title: string;
  icon: Parameters<typeof Icon>[0]['name'];
  area: SkillArea;
  record: Recorder;
  onDone: () => void;
  big?: boolean;
}) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const q = items[i];
  if (!q) return <Button title="Continuar" onPress={onDone} />;
  const done = pick !== null;
  const ok = pick === q.answer;
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon={icon}>{title}</Title>
        <Counter i={i} n={items.length} />
      </Row>
      {q.promptEs ? <Txt v="lead">{q.promptEs}</Txt> : null}
      {q.say ? <Speaker key={`${i}-${q.say}`} text={q.say} auto /> : null}
      {q.en ? <EnglishCard text={q.en} /> : null}
      <View style={[{ gap: space.sm }, big && { flexDirection: 'row', flexWrap: 'wrap' }]}>
        {q.options.map((o, k) => (
          <View key={k} style={big ? { flexBasis: '47%', flexGrow: 1 } : undefined}>
            <OptionButton
              testID={`opt-${k}`}
              big={big}
              label={o}
              state={!done ? 'idle' : k === q.answer ? 'correct' : k === pick ? 'wrong' : 'dim'}
              onPress={
                done
                  ? undefined
                  : () => {
                      setPick(k);
                      const right = k === q.answer;
                      tap(right ? 'success' : 'error');
                      record(area, right, { item: i, choice: k });
                    }
              }
            />
          </View>
        ))}
      </View>
      {done ? (
        <>
          <Feedback ok={ok} detail={!ok ? q.explanation ?? `Era: ${q.options[q.answer]}` : q.explanation} />
          <Button
            testID="activity-next"
            title="Siguiente"
            onPress={() => {
              setPick(null);
              if (i + 1 < items.length) setI(i + 1);
              else onDone();
            }}
          />
        </>
      ) : null}
    </View>
  );
}

export function ListenTapActivity({ act, record, onDone }: ActivityProps<'listen_tap'>) {
  return (
    <QuizRunner
      title="Escucha y toca"
      icon="headset-outline"
      area="listen"
      record={record}
      onDone={onDone}
      big
      items={act.items.map((it) => ({ promptEs: '¿Qué escuchaste?', say: it.say, options: it.options, answer: it.answer }))}
    />
  );
}

export function TwinSoundsActivity({ act, record, onDone }: ActivityProps<'twin_sounds'>) {
  return (
    <QuizRunner
      title="Sonidos gemelos"
      icon="ear-outline"
      area="listen"
      record={record}
      onDone={onDone}
      big
      items={act.items.map((it) => ({
        promptEs: 'Escucha con atención. ¿Cuál es?',
        say: it.say,
        options: [it.a, it.b],
        answer: normalize(it.say).join(' ') === normalize(it.a).join(' ') ? 0 : 1,
      }))}
    />
  );
}

export function ChoiceActivity({ act, record, onDone }: ActivityProps<'choice'>) {
  return (
    <QuizRunner
      title={act.title_es ?? 'Elige la respuesta'}
      icon="checkmark-done-outline"
      area="read"
      record={record}
      onDone={onDone}
      items={act.items.map((it) => ({
        promptEs: it.prompt_es,
        en: it.en,
        options: it.options,
        answer: it.answer,
        explanation: it.explanation_es,
      }))}
    />
  );
}

// ---------------- Memoria con sonido ----------------

export function MemoryActivity({ act, record, onDone }: ActivityProps<'memory'>) {
  const pairs = act.pairs.slice(0, 6);
  const cards = useMemo(
    () =>
      shuffle(
        pairs.flatMap((p, k) => [
          { id: `${k}-en`, pair: k, text: p.en, en: true },
          { id: `${k}-es`, pair: k, text: p.es, en: false },
        ]),
        pairs.length + 3,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [act],
  );
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [misses, setMisses] = useState(0);
  const allDone = matched.length === pairs.length;

  const flip = (c: (typeof cards)[number]) => {
    if (open.includes(c.id) || matched.includes(c.pair) || open.length === 2) return;
    if (c.en) speak(c.text);
    const now = [...open, c.id];
    setOpen(now);
    if (now.length === 2) {
      const [a, b] = now.map((id) => cards.find((x) => x.id === id)!);
      const ok = a.pair === b.pair;
      record('read', ok);
      tap(ok ? 'success' : 'error');
      setTimeout(
        () => {
          if (ok) setMatched((m) => [...m, a.pair]);
          else setMisses((n) => n + 1);
          setOpen([]);
        },
        ok ? 300 : 900,
      );
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Title icon="grid-outline">Memoria con sonido</Title>
      <Txt color={colors.inkSoft}>Encuentra cada palabra en inglés con su pareja en español.</Txt>
      <View style={styles.grid}>
        {cards.map((c) => {
          const isOpen = open.includes(c.id) || matched.includes(c.pair);
          const isMatched = matched.includes(c.pair);
          return (
            <Pressable
              key={c.id}
              testID={`mem-${c.id}`}
              onPress={() => flip(c)}
              style={[
                styles.memCard,
                isOpen && { backgroundColor: c.en ? colors.primarySoft : colors.accentSoft, borderColor: colors.borderStrong },
                isMatched && { backgroundColor: colors.successSoft, borderColor: colors.success },
              ]}>
              {isOpen ? (
                <Txt v="bodyBold" center>
                  {c.text}
                </Txt>
              ) : (
                <Icon name={c.en ? 'volume-high-outline' : 'help'} color={colors.muted} size={26} />
              )}
            </Pressable>
          );
        })}
      </View>
      {allDone ? (
        <>
          <Feedback ok title="¡Todas las parejas!" detail={misses ? `Con ${misses} intentos de más.` : 'Sin errores.'} />
          <Button testID="activity-next" title="Continuar" onPress={onDone} />
        </>
      ) : (
        <Txt v="small" center>
          {matched.length} de {pairs.length} parejas
        </Txt>
      )}
    </View>
  );
}

// ---------------- Ordena la frase ----------------

function tokens(en: string): string[] {
  return en.replace(/\s+/g, ' ').trim().split(' ');
}

export function OrderSentenceActivity({ act, record, onDone }: ActivityProps<'order_sentence'>) {
  const [i, setI] = useState(0);
  const it = act.items[i];
  const pool = useMemo(() => (it ? shuffle(tokens(it.en).map((w, k) => ({ w, k })), i + 7) : []), [it, i]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [checked, setChecked] = useState<boolean | null>(null);
  if (!it) return <Button title="Continuar" onPress={onDone} />;
  const built = chosen.map((k) => pool.find((p) => p.k === k)!.w).join(' ');
  const full = chosen.length === pool.length;

  const check = () => {
    const ok = normalize(built).join(' ') === normalize(it.en).join(' ');
    setChecked(ok);
    record('write', ok, { item: i, answer: built });
    tap(ok ? 'success' : 'error');
    speak(it.en);
  };

  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon="swap-horizontal-outline">Ordena la frase</Title>
        <Counter i={i} n={act.items.length} />
      </Row>
      <Hint icon="chatbox-ellipses-outline">{it.es}</Hint>
      <View style={styles.answerBox}>
        {chosen.length === 0 ? <Txt color={colors.muted}>Toca las palabras en orden…</Txt> : null}
        {chosen.map((k) => (
          <Pressable
            key={k}
            disabled={checked !== null}
            onPress={() => setChosen(chosen.filter((x) => x !== k))}
            style={[styles.word, styles.wordChosen]}>
            <Txt v="bodyBold" color={colors.white}>
              {pool.find((p) => p.k === k)!.w}
            </Txt>
          </Pressable>
        ))}
      </View>
      <View style={styles.wordPool}>
        {pool.map((p) => {
          const used = chosen.includes(p.k);
          return (
            <Pressable
              key={p.k}
              testID={`word-${p.k}`}
              disabled={used || checked !== null}
              onPress={() => {
                tap();
                setChosen([...chosen, p.k]);
              }}
              style={[styles.word, used && { opacity: 0.25 }]}>
              <Txt v="bodyBold">{p.w}</Txt>
            </Pressable>
          );
        })}
      </View>
      {checked === null ? (
        <Button testID="activity-check" title="Revisar" disabled={!full} onPress={check} />
      ) : (
        <>
          <Feedback ok={checked} detail={checked ? it.en : `Así: ${it.en}`} />
          <Button
            testID="activity-next"
            title="Siguiente"
            onPress={() => {
              setChosen([]);
              setChecked(null);
              if (i + 1 < act.items.length) setI(i + 1);
              else onDone();
            }}
          />
        </>
      )}
    </View>
  );
}

// ---------------- Dictado relámpago ----------------

export function DictationActivity({ act, record, onDone, spanish }: ActivityProps<'dictation'>) {
  const [i, setI] = useState(0);
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ score: number } | null>(null);
  const it = act.items[i];
  if (!it) return <Button title="Continuar" onPress={onDone} />;
  const check = () => {
    const { score } = matchScore(it.en, text);
    const ok = score >= 0.85;
    setResult({ score });
    record('write', ok, { item: i, answer: text, score });
    tap(ok ? 'success' : 'error');
  };
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon="pencil-outline">Dictado relámpago</Title>
        <Counter i={i} n={act.items.length} />
      </Row>
      <Txt v="lead">Escucha y escribe lo que oyes.</Txt>
      <Speaker key={i} text={it.en} auto />
      {spanish ? <Txt v="small" center>({it.es})</Txt> : null}
      <TextInput
        testID="dictation-input"
        value={text}
        onChangeText={setText}
        editable={!result}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Escribe en inglés…"
        placeholderTextColor={colors.muted}
        style={styles.textArea}
      />
      {!result ? (
        <Button testID="activity-check" title="Revisar" disabled={!text.trim()} onPress={check} />
      ) : (
        <>
          <Feedback
            ok={result.score >= 0.85}
            title={result.score >= 0.85 ? '¡Muy bien!' : `Llevas ${Math.round(result.score * 100)}%`}
            detail={it.en}
          />
          <Button
            testID="activity-next"
            title="Siguiente"
            onPress={() => {
              setText('');
              setResult(null);
              if (i + 1 < act.items.length) setI(i + 1);
              else onDone();
            }}
          />
        </>
      )}
    </View>
  );
}

// ---------------- Repite y gana ----------------

export function RepeatActivity({ act, record, onDone, spanish }: ActivityProps<'repeat'>) {
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ score: number; missing: string[]; said: string } | null>(null);
  const listen = useListen();
  const it = act.items[i];
  if (!it) return <Button title="Continuar" onPress={onDone} />;

  const evaluate = (said: string) => {
    const m = matchScore(it.en, said);
    setRes({ ...m, said });
    const ok = m.score >= 0.7;
    record('speak', ok, { item: i, said, score: m.score });
    tap(ok ? 'success' : 'error');
  };
  const next = () => {
    setRes(null);
    if (i + 1 < act.items.length) setI(i + 1);
    else onDone();
  };

  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon="mic-outline">Repite y gana</Title>
        <Counter i={i} n={act.items.length} />
      </Row>
      <EnglishCard text={it.en} sub={spanish ? it.es : undefined} />
      <Speaker key={i} text={it.en} auto />
      {!res ? (
        <>
          <MicButton
            state={listen.state}
            onPress={() => (listen.state === 'listening' ? listen.stop() : listen.start((t) => evaluate(t)))}
          />
          {listen.transcript ? <Txt center color={colors.muted}>“{listen.transcript}”</Txt> : null}
          {listen.error ? <Hint icon="mic-off-outline">{listen.error}</Hint> : null}
          <Button title="Ahora no puedo hablar" kind="ghost" onPress={next} />
        </>
      ) : (
        <>
          <Feedback
            ok={res.score >= 0.7}
            title={res.score >= 0.9 ? '¡Perfecto!' : res.score >= 0.7 ? '¡Bien dicho!' : 'Intentemos otra vez'}
            detail={
              res.said
                ? `Escuché: “${res.said}”${res.missing.length ? `. Faltó: ${res.missing.join(', ')}` : ''}`
                : 'No escuché nada.'
            }
          />
          <Row>
            <Button title="Repetir" kind="secondary" onPress={() => setRes(null)} />
            <Button testID="activity-next" style={{ flex: 1 }} title="Siguiente" onPress={next} />
          </Row>
        </>
      )}
    </View>
  );
}

// ---------------- Detective de errores ----------------

export function ErrorDetectiveActivity({ act, record, onDone }: ActivityProps<'error_detective'>) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const it = act.items[i];
  const words = it ? tokens(it.sentence) : [];
  if (!it) return <Button title="Continuar" onPress={onDone} />;
  const wrongWords = new Set(normalize(it.wrong));
  const isWrong = (k: number) => normalize(words[k]).some((w) => wrongWords.has(w));
  const done = pick !== null;
  const ok = done && isWrong(pick);
  return (
    <View style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Title icon="search-outline">Detective de errores</Title>
        <Counter i={i} n={act.items.length} />
      </Row>
      <Txt v="lead">Toca la palabra que está mal.</Txt>
      <View style={styles.wordPool}>
        {words.map((w, k) => (
          <Pressable
            key={k}
            testID={`word-${k}`}
            disabled={done}
            onPress={() => {
              setPick(k);
              const right = isWrong(k);
              record('read', right, { item: i, word: w });
              tap(right ? 'success' : 'error');
            }}
            style={[
              styles.word,
              done && isWrong(k) && { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
              done && pick === k && !isWrong(k) && { borderColor: colors.accent },
            ]}>
            <Txt v="bodyBold">{w}</Txt>
          </Pressable>
        ))}
      </View>
      {done ? (
        <>
          <Feedback
            ok={ok}
            title={ok ? '¡Lo encontraste!' : 'El error estaba en otra parte'}
            detail={`${it.wrong} → ${it.right}. ${it.explanation_es}`}
          />
          <Button
            testID="activity-next"
            title="Siguiente"
            onPress={() => {
              setPick(null);
              if (i + 1 < act.items.length) setI(i + 1);
              else onDone();
            }}
          />
        </>
      ) : null}
    </View>
  );
}

// ---------------- Escribir ----------------

export function WriteActivity({ act, record, onDone, level }: ActivityProps<'write'>) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState<{ comment: string; corrected?: string; ok: boolean; offline?: boolean } | null>(null);
  const count = normalize(text).length;
  const enough = count >= act.min_words;

  const submit = async () => {
    setBusy(true);
    try {
      const r = await writingFeedback(pb.authStore.token, { level, text });
      const ok = r.score >= 0.6;
      record('write', ok, { text, score: r.score, corrections: r.corrections });
      setFb({ comment: r.comment_es, corrected: r.corrected_text, ok });
    } catch {
      // Sin tutor: se compara con el modelo y se cuenta como práctica.
      record('write', true, { text, offline: true });
      setFb({ comment: 'El tutor no está conectado ahora. Compara tu texto con el ejemplo.', ok: true, offline: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Title icon="create-outline">Escribe</Title>
      <Txt v="lead">{act.prompt_es}</Txt>
      <TextInput
        testID="write-input"
        value={text}
        onChangeText={setText}
        editable={!fb}
        multiline
        placeholder="Escribe en inglés…"
        placeholderTextColor={colors.muted}
        style={[styles.textArea, { minHeight: 130, textAlignVertical: 'top' }]}
      />
      <Txt v="small">
        {count} palabras {act.min_words ? `(mínimo ${act.min_words})` : ''}
      </Txt>
      {!fb ? (
        <Button testID="activity-check" title="Enviar" disabled={!enough} loading={busy} onPress={submit} />
      ) : (
        <>
          <Feedback ok={fb.ok} title={fb.ok ? '¡Buen trabajo!' : 'Revisa esto'} detail={fb.comment} />
          {fb.corrected && fb.corrected !== text ? (
            <Card tone="success">
              <Txt v="caption">VERSIÓN CORREGIDA</Txt>
              <Txt>{fb.corrected}</Txt>
            </Card>
          ) : null}
          {act.model_en ? (
            <Card>
              <Txt v="caption">EJEMPLO</Txt>
              <Txt>{act.model_en}</Txt>
            </Card>
          ) : null}
          <Button testID="activity-next" title="Continuar" onPress={onDone} />
        </>
      )}
    </View>
  );
}

// ---------------- Juego de rol ----------------

/** Nombre del personaje: el campo character o, si falta, el que nombra la persona ("You are Helen…"). */
export function characterName(act: { character?: string; persona: string }): string | undefined {
  if (act.character) return act.character;
  const m = /^(?:You (?:are|play)\s+)?([A-Z][a-z]+)/.exec(act.persona.trim());
  return m && m[1] !== 'You' ? m[1] : undefined;
}

export function RoleplayActivity({ act, record, onDone }: ActivityProps<'roleplay'>) {
  const [met, setMet] = useState<number[]>([]);
  const character = characterName(act);
  const all = met.length >= act.goals.length;
  return (
    <View style={{ gap: space.md, minHeight: 560, flex: 1 }}>
      <Title icon="people-outline">{act.title_es ?? (character ? `Habla con ${character}` : 'Juego de rol')}</Title>
      <View style={styles.chatBox}>
        <Chat
          opening={act.opening}
          roleplay={{
            persona: act.persona,
            scenario_es: act.scenario_es,
            goals: act.goals,
            hint_es: act.hint_es,
            character,
          }}
          onGoals={setMet}
        />
      </View>
      <Button
        testID="activity-next"
        title={all ? '¡Misión cumplida! Continuar' : 'Terminar conversación'}
        kind={all ? 'success' : 'secondary'}
        onPress={() => {
          record('speak', all, { goals_met: met });
          stopSpeaking();
          onDone();
        }}
      />
    </View>
  );
}

// ---------------- Cuéntalo 3 veces (fluidez) ----------------

export function SpeakRoundsActivity({ act, record, onDone }: ActivityProps<'speak_rounds'>) {
  const [round, setRound] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const [words, setWords] = useState<number[]>([]);
  const listen = useListen();
  const textRef = useRef('');
  useEffect(() => {
    textRef.current = listen.transcript || textRef.current;
  }, [listen.transcript]);
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) {
      listen.stop();
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, listen]);

  const secs = act.rounds_seconds[round] ?? 30;
  const finished = round >= act.rounds_seconds.length;

  const startRound = () => {
    textRef.current = '';
    setLeft(secs);
    listen.start((t) => {
      const n = normalize(t || textRef.current).length;
      setWords((w) => [...w, n]);
      setLeft(null);
      record('speak', n >= 5, { round, words: n });
      setRound((r) => r + 1);
    });
  };

  return (
    <View style={{ gap: space.md }}>
      <Title icon="timer-outline">Cuéntalo 3 veces</Title>
      <Txt v="lead">{act.prompt_es}</Txt>
      <Card tone="hint">
        <Txt v="caption">FRASES DE APOYO</Txt>
        {act.support_en.map((s, k) => (
          <Txt key={k} onPress={() => speak(s)}>
            • {s}
          </Txt>
        ))}
      </Card>
      <Row style={{ justifyContent: 'center' }}>
        {act.rounds_seconds.map((s, k) => (
          <Chip
            key={k}
            label={`${s}s${words[k] !== undefined ? ` · ${words[k]} palabras` : ''}`}
            bg={k < round ? colors.successSoft : k === round ? colors.accentSoft : colors.sunken}
            fg={k < round ? colors.successText : k === round ? colors.accentText : colors.muted}
          />
        ))}
      </Row>
      {!finished ? (
        <>
          <Txt v="display" center color={colors.accent}>
            {left ?? secs}s
          </Txt>
          <MicButton state={listen.state} onPress={() => (listen.state === 'listening' ? listen.stop() : startRound())} />
          {listen.transcript ? <Txt center color={colors.muted}>“{listen.transcript}”</Txt> : null}
          {listen.error ? <Hint icon="mic-off-outline">{listen.error}</Hint> : null}
          <Txt v="small" center>
            Ronda {round + 1}: cuenta lo mismo, cada vez más rápido.
          </Txt>
          <Button title="Saltar" kind="ghost" onPress={onDone} />
        </>
      ) : (
        <>
          <Feedback ok title="¡Lo contaste 3 veces!" detail="Cada ronda más rápida entrena tu fluidez." />
          <Button testID="activity-next" title="Continuar" onPress={onDone} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: '100%',
    aspectRatio: 1.6,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.sunken,
  },
  seg: {
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.sunken,
  },
  segOn: { backgroundColor: colors.primary },
  line: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  lineOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  example: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: space.md,
    alignSelf: 'stretch',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  memCard: {
    flexBasis: '31%',
    flexGrow: 1,
    aspectRatio: 1.1,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  answerBox: {
    minHeight: 72,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    padding: space.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    alignItems: 'center',
  },
  wordPool: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  word: {
    paddingHorizontal: space.md,
    paddingVertical: 10,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  wordChosen: { backgroundColor: colors.primary, borderColor: colors.primary },
  textArea: {
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: space.md,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
  },
  chatBox: {
    flex: 1,
    minHeight: 480,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.bg,
  },
});

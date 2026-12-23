import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { EnglishCard, Feedback, OptionButton, Speaker } from '@/components/learn';
import { Button, Chip, IconButton, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { pb } from '@/lib/pocketbase';
import { useApp } from '@/lib/store';
import { stopSpeaking } from '@/lib/speech';
import { initialMastery, SKILLS, SUBLEVELS } from '@/method';
import { answer, isFinished, nextItem, progress as placementProgress, result, startPlacement } from '@/method/placement';
import type { PlacementItem, PlacementState, SelfAssessment } from '@/method/types';
import { colors, space } from '@/theme/tokens';

const AREA_LABEL: Record<string, string> = {
  vocabulary: 'Vocabulario',
  grammar: 'Gramática',
  listening: 'Escuchar',
  reading: 'Leer',
};

export default function PlacementTest() {
  const { self } = useLocalSearchParams<{ self?: string }>();
  const { update, queue, user } = useApp();
  const [state, setState] = useState<PlacementState>(() =>
    startPlacement({ selfAssessment: (self as SelfAssessment | undefined) ?? undefined }),
  );
  const item = useMemo<PlacementItem | null>(() => nextItem(state), [state]);
  const [choice, setChoice] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const started = useRef(Date.now());
  const count = state.answers.length;

  const finish = (s: PlacementState) => {
    stopSpeaking();
    const r = result(s);
    const learnerIdx = SUBLEVELS.indexOf(r.startSublevel);
    const seeded = Object.fromEntries(
      SKILLS.map((sk) => [
        sk.code,
        { p: initialMastery(SUBLEVELS.indexOf(sk.sublevel), learnerIdx), attempts: 0, errors: [] as string[] },
      ]),
    );
    update((p) => ({
      ...p,
      mastery: { ...seeded, ...p.mastery },
      placement: {
        level: r.level,
        sublevel: r.sublevel,
        startSublevel: r.startSublevel,
        byArea: Object.fromEntries(
          Object.entries(r.byArea).map(([k, v]) => [k, { sublevel: v.sublevel, answered: v.answered, correct: v.correct }]),
        ),
        date: new Date().toISOString(),
      },
    }));
    queue('placement_results', { level: r.startLevel, by_area: r.byArea, answers: r.answers });
    if (user) pb.collection('users').update(user.id, { level: r.startLevel }).catch(() => {});
    router.replace('/placement/result');
  };

  const confirm = (c: number) => {
    if (!item) return;
    setChoice(c);
    setShown(true);
  };

  const next = () => {
    if (!item || choice === null) return;
    const s = answer(state, item.id, choice, Date.now() - started.current);
    setChoice(null);
    setShown(false);
    started.current = Date.now();
    if (isFinished(s)) finish(s);
    else setState(s);
  };

  if (!item) {
    return (
      <Screen>
        <Txt v="h2">Preparando tu resultado…</Txt>
        <Button title="Ver resultado" onPress={() => finish(state)} />
      </Screen>
    );
  }

  // "No sé" se registra como una opción que no existe (siempre incorrecta).
  const DONT_KNOW = -1;
  return (
    <Screen
      footer={
        shown ? (
          <Button testID="placement-next" title="Siguiente" onPress={next} />
        ) : (
          <Button testID="placement-dontknow" title="No sé" kind="secondary" onPress={() => confirm(DONT_KNOW)} />
        )
      }>
      <Row>
        <IconButton
          name="close"
          label="Salir de la prueba"
          onPress={() => {
            stopSpeaking();
            router.back();
          }}
        />
        <View style={{ flex: 1 }}>
          <ProgressBar value={placementProgress(state)} />
        </View>
      </Row>
      <Row>
        <Chip label={AREA_LABEL[item.area] ?? item.area} bg={colors.primarySoft} fg={colors.primary} />
        <Txt v="caption">Pregunta {count + 1}</Txt>
      </Row>
      <Txt v="h3">{item.prompt_es}</Txt>
      {item.say_en ? <Speaker key={item.id} text={item.say_en} auto /> : null}
      {item.text_en ? <EnglishCard text={item.text_en} /> : null}
      <View style={{ gap: space.sm }}>
        {item.options.map((o, i) => (
          <OptionButton
            key={`${item.id}-${i}`}
            testID={`opt-${i}`}
            label={o}
            state={shown ? (i === choice ? 'selected' : 'dim') : 'idle'}
            onPress={shown ? undefined : () => confirm(i)}
          />
        ))}
      </View>
      {shown ? <Feedback ok title="Respuesta guardada" detail="Las respuestas se revisan al final." /> : null}
    </Screen>
  );
}

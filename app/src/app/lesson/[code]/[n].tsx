import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ComponentType } from 'react';
import { View } from 'react-native';

import { Button, Card, Chip, IconButton, ProgressBar, Row, Screen, SkillChip, Txt } from '@/components/ui';
import type { Activity } from '@/content/types';
import * as A from '@/features/activities';
import type { Level } from '@/lib/ai';
import { getLesson, lessonMinutes } from '@/lib/curriculum';
import { addCards, addStudy, markLessonDone, recordAttempt, type SkillArea } from '@/lib/progress';
import { stopSpeaking } from '@/lib/speech';
import { useApp } from '@/lib/store';
import { spanishSupportFor } from '@/method/levels';
import type { Sublevel } from '@/method/types';
import { colors, space } from '@/theme/tokens';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Partial<Record<Activity['type'], ComponentType<any>>> = {
  story: A.StoryActivity,
  vocab_intro: A.VocabIntroActivity,
  grammar_tip: A.GrammarTipActivity,
  listen_tap: A.ListenTapActivity,
  twin_sounds: A.TwinSoundsActivity,
  choice: A.ChoiceActivity,
  memory: A.MemoryActivity,
  order_sentence: A.OrderSentenceActivity,
  dictation: A.DictationActivity,
  repeat: A.RepeatActivity,
  error_detective: A.ErrorDetectiveActivity,
  write: A.WriteActivity,
  roleplay: A.RoleplayActivity,
  speak_rounds: A.SpeakRoundsActivity,
};

export default function LessonScreen() {
  const { code, n } = useLocalSearchParams<{ code: string; n: string }>();
  const found = getLesson(code, Number(n));
  const { progress, update, queue } = useApp();
  const [idx, setIdx] = useState(0);
  const [stats, setStats] = useState<Record<SkillArea, { ok: number; total: number }>>({
    listen: { ok: 0, total: 0 },
    speak: { ok: 0, total: 0 },
    read: { ok: 0, total: 0 },
    write: { ok: 0, total: 0 },
  });
  const startedAt = useRef(Date.now());
  const [finished, setFinished] = useState(false);

  const activities = useMemo(
    () => (found ? found.lesson.activities.filter((a) => REGISTRY[a.type]) : []),
    [found],
  );
  const sub = (progress.placement?.startSublevel ?? 'A1.1') as Sublevel;
  const spanish = ['full', 'explanations'].includes(spanishSupportFor(sub));
  const level = (found?.unit.level ?? 'A1') as Level;

  if (!found) {
    return (
      <Screen>
        <Txt v="h2">No encontré esta lección.</Txt>
        <Button title="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }
  const { unit, lesson } = found;
  const act = activities[idx];

  const record = (area: SkillArea, correct: boolean, detail?: Record<string, unknown>) => {
    setStats((s) => ({ ...s, [area]: { ok: s[area].ok + (correct ? 1 : 0), total: s[area].total + 1 } }));
    update((p) => recordAttempt(p, { area, correct, skills: act?.skills }));
    queue('attempts', {
      correct,
      score: correct ? 1 : 0,
      answer: { unit: unit.code, lesson: lesson.n, activity: idx, type: act?.type, skills: act?.skills, ...detail },
      client_time: new Date().toISOString(),
    });
  };

  const next = () => {
    stopSpeaking();
    if (act?.type === 'vocab_intro') {
      const entries = unit.vocab.filter((v) => act.terms.some((t) => t.toLowerCase() === v.term.toLowerCase()));
      update((p) => addCards(p, unit.code, entries));
    }
    if (idx + 1 < activities.length) setIdx(idx + 1);
    else {
      const minutes = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
      const totals = Object.values(stats).reduce((a, s) => ({ ok: a.ok + s.ok, total: a.total + s.total }), { ok: 0, total: 0 });
      const xp = 10 + totals.ok * 2;
      update((p) => addStudy(markLessonDone(p, unit.code, lesson.n), Math.min(minutes, lessonMinutes(lesson) * 2), xp));
      setFinished(true);
    }
  };

  if (finished) return <LessonSummary stats={stats} unitCode={unit.code} title={lesson.title_es} />;

  const Comp = act ? REGISTRY[act.type] : undefined;
  return (
    <Screen edges={['top', 'bottom']}>
      <Row>
        <IconButton
          name="close"
          label="Salir de la lección"
          onPress={() => {
            stopSpeaking();
            router.back();
          }}
        />
        <View style={{ flex: 1 }}>
          <ProgressBar value={idx / Math.max(1, activities.length)} />
        </View>
        <Txt v="caption">
          {idx + 1}/{activities.length}
        </Txt>
      </Row>
      <Txt v="small">
        {unit.title_en} · Lección {lesson.n}: {lesson.title_es}
      </Txt>
      {Comp && act ? (
        <Comp key={`${idx}-${act.type}`} act={act} unit={unit} record={record} onDone={next} spanish={spanish} level={level} />
      ) : (
        <Button title="Continuar" onPress={next} />
      )}
    </Screen>
  );
}

function LessonSummary({
  stats,
  unitCode,
  title,
}: {
  stats: Record<SkillArea, { ok: number; total: number }>;
  unitCode: string;
  title: string;
}) {
  const totals = Object.values(stats).reduce((a, s) => ({ ok: a.ok + s.ok, total: a.total + s.total }), { ok: 0, total: 0 });
  const pct = totals.total ? Math.round((totals.ok / totals.total) * 100) : 100;
  return (
    <Screen
      footer={
        <>
          <Button testID="summary-home" title="Volver al inicio" onPress={() => router.replace('/home')} />
          <Button
            title="Ver la unidad"
            kind="secondary"
            onPress={() => router.replace({ pathname: '/unit/[code]', params: { code: unitCode } })}
          />
        </>
      }>
      <View style={{ alignItems: 'center', gap: space.sm, marginTop: space.xl }}>
        <Txt style={{ fontSize: 64, lineHeight: 76 }}>🎉</Txt>
        <Txt v="h1" center>
          ¡Lección terminada!
        </Txt>
        <Txt center color={colors.inkSoft}>
          {title}
        </Txt>
      </View>
      <Card tone="success" style={{ alignItems: 'center' }}>
        <Txt v="display" color={colors.successText}>
          {pct}%
        </Txt>
        <Txt>
          {totals.ok} de {totals.total} respuestas bien
        </Txt>
        <Chip label={`+${10 + totals.ok * 2} puntos`} icon="star" bg={colors.surface} fg={colors.accentText} />
      </Card>
      <View style={{ gap: space.sm }}>
        {(Object.keys(stats) as SkillArea[])
          .filter((k) => stats[k].total)
          .map((k) => (
            <Row key={k} style={{ justifyContent: 'space-between' }}>
              <SkillChip skill={k} />
              <Txt v="bodyBold">
                {stats[k].ok}/{stats[k].total}
              </Txt>
            </Row>
          ))}
      </View>
      <Txt v="small" center>
        Las palabras nuevas ya están en tu repaso.
      </Txt>
    </Screen>
  );
}

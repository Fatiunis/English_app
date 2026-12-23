import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Chip, Icon, IconButton, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { getUnit, lessonMinutes, unitProgress } from '@/lib/curriculum';
import { speak } from '@/lib/speech';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

export default function UnitScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const unit = getUnit(code);
  const { progress } = useApp();
  if (!unit) {
    return (
      <Screen>
        <Txt v="h2">No encontré esta unidad.</Txt>
        <Button title="Volver" onPress={() => router.back()} />
      </Screen>
    );
  }
  const done = new Set(progress.lessonsDone[unit.code] ?? []);
  const firstPending = unit.lessons.find((l) => !done.has(l.n));
  return (
    <Screen>
      <Row>
        <IconButton name="arrow-back" label="Volver" onPress={() => router.back()} />
        <Chip label={`${unit.sublevel} · Unidad ${unit.order}`} bg={colors.primarySoft} fg={colors.primary} />
      </Row>
      <Txt v="h1">{unit.title_en}</Txt>
      <Txt v="lead" color={colors.inkSoft}>
        {unit.title_es}
      </Txt>
      {unit.summary_es ? <Txt>{unit.summary_es}</Txt> : null}
      <ProgressBar value={unitProgress(progress, unit)} />

      <Card tone="hint">
        <Txt v="caption">AL TERMINAR PODRÁS…</Txt>
        {unit.can_do.map((c, i) => (
          <Row key={i} gap={6}>
            <Icon name="checkmark-circle-outline" size={18} color={colors.success} />
            <Txt style={{ flex: 1 }}>{c}</Txt>
          </Row>
        ))}
      </Card>

      <Txt v="h3">Lecciones</Txt>
      <View style={{ gap: space.sm }}>
        {unit.lessons.map((l) => {
          const isDone = done.has(l.n);
          const isNext = firstPending?.n === l.n;
          return (
            <Card
              key={l.n}
              tone={isNext ? 'primary' : 'surface'}
              testID={`lesson-${l.n}`}
              onPress={() => router.push({ pathname: '/lesson/[code]/[n]', params: { code: unit.code, n: String(l.n) } })}>
              <Row>
                <Icon
                  name={isDone ? 'checkmark-circle' : isNext ? 'play-circle' : 'ellipse-outline'}
                  color={isDone ? colors.success : isNext ? colors.primary : colors.muted}
                  size={28}
                />
                <View style={{ flex: 1 }}>
                  <Txt v="bodyBold">
                    {l.n}. {l.title_es}
                  </Txt>
                  <Txt v="small">
                    {l.activities.length} actividades · {lessonMinutes(l)} min
                  </Txt>
                </View>
                <Icon name="chevron-forward" color={colors.muted} />
              </Row>
            </Card>
          );
        })}
      </View>

      {unit.cast?.length ? (
        <>
          <Txt v="h3">Personajes</Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {unit.cast.map((c) => (
              <Chip key={c.name} label={`${c.name} · ${c.role_es}`} />
            ))}
          </Row>
        </>
      ) : null}

      <Txt v="h3">Vocabulario</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {unit.vocab.map((v) => (
          <Card key={v.term} onPress={() => speak(v.term)} style={{ paddingVertical: space.sm, paddingHorizontal: space.md }}>
            <Txt v="bodyBold">
              {v.emoji ? `${v.emoji} ` : ''}
              {v.term}
            </Txt>
            <Txt v="small">{v.es}</Txt>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

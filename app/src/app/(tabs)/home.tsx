import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Chip, Hint, Icon, IconButton, ProgressBar, Row, Screen, Spacer, Txt } from '@/components/ui';
import { isUnitDone, lessonMinutes, nextLesson, pathFor, unitProgress } from '@/lib/curriculum';
import { currentStreak, dayKey, dueCards } from '@/lib/progress';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

const STRAND_LABEL: Record<string, string> = {
  input: 'Escuchar y leer',
  output: 'Hablar y escribir',
  form: 'Palabras y gramática',
  fluency: 'Fluidez',
};

export default function Home() {
  const { user, progress } = useApp();
  const streak = currentStreak(progress);
  const today = progress.minutesByDay[dayKey()] ?? 0;
  const goal = progress.dailyGoalMinutes;
  const next = nextLesson(progress);
  const due = dueCards(progress).length;
  const { units, aheadOfContent } = pathFor(progress);
  const strands = next ? [...new Set(next.lesson.activities.map((a) => a.strand).filter(Boolean))] : [];

  return (
    <Screen edges={['top']}>
      <Row>
        <View style={{ flex: 1 }}>
          <Txt v="small">{greeting()}</Txt>
          <Txt v="h1" numberOfLines={1}>
            {user?.name || 'Hola'}
          </Txt>
        </View>
        <Chip label={`${streak} ${streak === 1 ? 'día' : 'días'}`} icon="flame" fg={colors.white} bg={colors.accent} />
        <IconButton name="person-circle-outline" label="Mi perfil" onPress={() => router.push('/profile')} />
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="bodyBold">Meta de hoy</Txt>
          <Txt v="small">
            {Math.min(today, goal)} de {goal} min
          </Txt>
        </Row>
        <ProgressBar value={today / goal} color={today >= goal ? colors.success : colors.primary} />
        {today >= goal ? <Txt v="small" color={colors.successText}>¡Cumpliste tu meta de hoy! 🎉</Txt> : null}
      </Card>

      {next ? (
        <Card tone="primary" style={{ gap: space.md }}>
          <Row>
            <Chip label={`${next.unit.sublevel} · Unidad ${next.unit.order}`} bg={colors.surface} fg={colors.primary} />
            <Spacer />
            <Row gap={4}>
              <Icon name="time-outline" size={16} color={colors.inkSoft} />
              <Txt v="small">{lessonMinutes(next.lesson)} min</Txt>
            </Row>
          </Row>
          <Txt v="caption">SESIÓN DE HOY</Txt>
          <Txt v="h2">{next.lesson.title_es}</Txt>
          <Txt color={colors.inkSoft}>
            {next.unit.title_en} · {next.unit.title_es}
          </Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {strands.map((s) => (
              <Chip key={s} label={STRAND_LABEL[s as string] ?? String(s)} bg={colors.surface} />
            ))}
          </Row>
          <Button
            testID="start-lesson"
            title="Empezar"
            icon="play"
            onPress={() => router.push({ pathname: '/lesson/[code]/[n]', params: { code: next.unit.code, n: String(next.lesson.n) } })}
          />
        </Card>
      ) : (
        <Card tone="success">
          <Txt v="h3">¡Terminaste todas las unidades disponibles!</Txt>
          <Txt>Sigue con el repaso y el tutor mientras llegan las siguientes.</Txt>
        </Card>
      )}

      <Row gap={space.md}>
        <Card style={{ flex: 1 }} onPress={() => router.push('/review')} testID="home-review">
          <Icon name="albums" color={colors.accent} />
          <Txt v="bodyBold">Repasar</Txt>
          <Txt v="small">{due ? `${due} palabras para hoy` : 'Al día ✔'}</Txt>
        </Card>
        <Card style={{ flex: 1 }} onPress={() => router.push('/tutor')} testID="home-tutor">
          <Icon name="chatbubbles" color={colors.primary} />
          <Txt v="bodyBold">Hablar con Max</Txt>
          <Txt v="small">Conversación libre</Txt>
        </Card>
      </Row>

      {aheadOfContent ? (
        <Hint icon="construct-outline">Tu nivel es {progress.placement?.startSublevel}. Sus unidades llegan pronto; mientras, estas te sirven de repaso.</Hint>
      ) : null}

      <Txt v="h3">Tu ruta</Txt>
      <View style={{ gap: space.sm }}>
        {units.map((u) => {
          const pct = unitProgress(progress, u);
          const done = isUnitDone(progress, u);
          return (
            <Card key={u.code} onPress={() => router.push({ pathname: '/unit/[code]', params: { code: u.code } })}>
              <Row>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: done ? colors.success : pct > 0 ? colors.primary : colors.sunken,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  {done ? (
                    <Icon name="checkmark" color={colors.white} />
                  ) : (
                    <Txt v="bodyBold" color={pct > 0 ? colors.white : colors.inkSoft}>
                      {u.order}
                    </Txt>
                  )}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="bodyBold">{u.title_en}</Txt>
                  <Txt v="small">{u.title_es}</Txt>
                  <ProgressBar value={pct} height={6} />
                </View>
                <Icon name="chevron-forward" color={colors.muted} />
              </Row>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

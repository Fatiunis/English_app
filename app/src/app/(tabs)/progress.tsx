import { View } from 'react-native';

import { Card, Chip, Hint, Icon, ProgressBar, Row, Screen, SkillChip, Txt } from '@/components/ui';
import { UNITS } from '@/content';
import { isUnitDone } from '@/lib/curriculum';
import { currentStreak, dayKey, type SkillArea } from '@/lib/progress';
import { useApp } from '@/lib/store';
import { colors, radius, space } from '@/theme/tokens';

const DAYS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function lastDays(n: number) {
  const out: Date[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
  return out;
}

export default function ProgressTab() {
  const { progress } = useApp();
  const streak = currentStreak(progress);
  const week = lastDays(7);
  const maxMin = Math.max(progress.dailyGoalMinutes, ...week.map((d) => progress.minutesByDay[dayKey(d)] ?? 0));
  const canDo = UNITS.filter((u) => isUnitDone(progress, u)).flatMap((u) => u.can_do);
  const nextCanDo = UNITS.find((u) => !isUnitDone(progress, u))?.can_do ?? [];
  const totalMin = Object.values(progress.minutesByDay).reduce((a, b) => a + b, 0);
  const lessons = Object.values(progress.lessonsDone).reduce((a, l) => a + l.length, 0);

  return (
    <Screen edges={['top']}>
      <Txt v="h1">Tu progreso</Txt>
      <Row gap={space.sm}>
        <Card tone="accent" style={{ flex: 1 }}>
          <Icon name="flame" color={colors.accent} />
          <Txt v="h2">{streak}</Txt>
          <Txt v="small">días seguidos (récord {progress.streak.best})</Txt>
        </Card>
        <Card tone="primary" style={{ flex: 1 }}>
          <Icon name="star" color={colors.primary} />
          <Txt v="h2">{progress.xp}</Txt>
          <Txt v="small">puntos</Txt>
        </Card>
      </Row>
      <Row gap={space.sm}>
        <Card style={{ flex: 1 }}>
          <Txt v="h3">{lessons}</Txt>
          <Txt v="small">lecciones</Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt v="h3">{totalMin}</Txt>
          <Txt v="small">minutos</Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt v="h3">{Object.keys(progress.cards).length}</Txt>
          <Txt v="small">palabras</Txt>
        </Card>
      </Row>

      <Card>
        <Txt v="bodyBold">Esta semana</Txt>
        <Row style={{ alignItems: 'flex-end', height: 110, justifyContent: 'space-between' }}>
          {week.map((d) => {
            const m = progress.minutesByDay[dayKey(d)] ?? 0;
            const h = Math.max(6, (m / maxMin) * 80);
            return (
              <View key={dayKey(d)} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
                <Txt v="caption">{m || ''}</Txt>
                <View
                  style={{
                    width: 22,
                    height: h,
                    borderRadius: radius.sm,
                    backgroundColor: m >= progress.dailyGoalMinutes ? colors.success : m ? colors.primary : colors.border,
                  }}
                />
                <Txt v="caption">{DAYS[d.getDay()]}</Txt>
              </View>
            );
          })}
        </Row>
      </Card>

      <Txt v="h3">Habilidades</Txt>
      <View style={{ gap: space.md }}>
        {(Object.keys(progress.skillStats) as SkillArea[]).map((k) => {
          const st = progress.skillStats[k];
          const pct = st.attempts ? st.correct / st.attempts : 0;
          return (
            <View key={k} style={{ gap: 6 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <SkillChip skill={k} />
                <Txt v="small">{st.attempts ? `${Math.round(pct * 100)}% de ${st.attempts}` : 'Sin práctica aún'}</Txt>
              </Row>
              <ProgressBar value={pct} />
            </View>
          );
        })}
      </View>

      <Txt v="h3">Ya puedo…</Txt>
      {canDo.length ? (
        <Card tone="success">
          {canDo.map((c, i) => (
            <Row key={i} gap={6}>
              <Icon name="checkmark-circle" size={18} color={colors.success} />
              <Txt style={{ flex: 1 }}>{c}</Txt>
            </Row>
          ))}
        </Card>
      ) : (
        <Hint>Termina tu primera unidad para ver aquí lo que ya puedes hacer en inglés.</Hint>
      )}
      {nextCanDo.length ? (
        <Card>
          <Txt v="caption">PRÓXIMAMENTE</Txt>
          {nextCanDo.map((c, i) => (
            <Row key={i} gap={6}>
              <Icon name="ellipse-outline" size={16} color={colors.muted} />
              <Txt style={{ flex: 1 }} color={colors.inkSoft}>
                {c}
              </Txt>
            </Row>
          ))}
        </Card>
      ) : null}

      <Txt v="h3">Errores que más se repiten</Txt>
      {progress.errors.length ? (
        <View style={{ gap: space.sm }}>
          {progress.errors.slice(0, 8).map((e, i) => (
            <Card key={i} style={{ gap: 4 }}>
              <Row>
                <Txt style={{ textDecorationLine: 'line-through' }} color={colors.danger}>
                  {e.example}
                </Txt>
                <Icon name="arrow-forward" size={16} color={colors.muted} />
                <Txt v="bodyBold" color={colors.successText}>
                  {e.correction}
                </Txt>
              </Row>
              {e.explanation_es ? <Txt v="small">{e.explanation_es}</Txt> : null}
              {e.tag ? <Chip label={e.tag} /> : null}
            </Card>
          ))}
        </View>
      ) : (
        <Hint>Cuando hables o escribas con Max, aquí verás lo que conviene reforzar.</Hint>
      )}
      {progress.placement ? (
        <Txt v="small" center>
          Nivel de partida: {progress.placement.startSublevel} (prueba del {progress.placement.date.slice(0, 10)})
        </Txt>
      ) : null}
    </Screen>
  );
}

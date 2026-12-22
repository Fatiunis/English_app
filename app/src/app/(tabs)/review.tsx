import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { Speaker } from '@/components/learn';
import { Button, Card, Chip, Hint, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { addStudy, dueCards, reviewCard, type ReviewGrade, type VocabCard } from '@/lib/progress';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

const GRADES: { g: ReviewGrade; label: string; kind: 'secondary' | 'primary' | 'success' | 'accent' }[] = [
  { g: 'again', label: 'Otra vez', kind: 'accent' },
  { g: 'hard', label: 'Difícil', kind: 'secondary' },
  { g: 'good', label: 'Bien', kind: 'primary' },
  { g: 'easy', label: 'Fácil', kind: 'success' },
];

export default function Review() {
  const { progress, update } = useApp();
  const [queueTerms, setQueueTerms] = useState<string[] | null>(null);
  const [pos, setPos] = useState(0);
  const [shown, setShown] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const due = useMemo(() => dueCards(progress), [progress]);
  const total = Object.keys(progress.cards).length;

  const start = (cards: VocabCard[]) => {
    setQueueTerms(cards.slice(0, 20).map((c) => c.term));
    setPos(0);
    setShown(false);
    setDoneCount(0);
  };

  if (queueTerms && pos < queueTerms.length) {
    const card = progress.cards[queueTerms[pos]];
    const grade = (g: ReviewGrade) => {
      update((p) => reviewCard(p, card.term, g));
      setShown(false);
      setDoneCount((n) => n + 1);
      if (pos + 1 >= queueTerms.length) update((p) => addStudy(p, Math.max(1, Math.round(queueTerms.length / 4)), queueTerms.length));
      setPos(pos + 1);
    };
    return (
      <Screen
        edges={['top']}
        footer={
          shown ? (
            <Row gap={6}>
              {GRADES.map((x) => (
                <Button key={x.g} testID={`grade-${x.g}`} title={x.label} kind={x.kind} onPress={() => grade(x.g)} style={{ flex: 1, paddingHorizontal: 4 }} />
              ))}
            </Row>
          ) : (
            <Button testID="review-show" title="Mostrar respuesta" onPress={() => setShown(true)} />
          )
        }>
        <Row>
          <View style={{ flex: 1 }}>
            <ProgressBar value={pos / queueTerms.length} color={colors.accent} />
          </View>
          <Txt v="caption">
            {pos + 1}/{queueTerms.length}
          </Txt>
        </Row>
        <Card style={{ alignItems: 'center', paddingVertical: space.xxl, gap: space.md }}>
          {card.emoji ? <Txt style={{ fontSize: 56, lineHeight: 66 }}>{card.emoji}</Txt> : null}
          <Txt v="display" center>
            {card.term}
          </Txt>
          <Speaker key={card.term} text={card.term} auto size="sm" />
          {shown ? (
            <>
              <Txt v="h3" color={colors.primary}>
                {card.es}
              </Txt>
              {card.example ? <Txt center color={colors.inkSoft}>{card.example}</Txt> : null}
            </>
          ) : (
            <Txt v="small">¿Qué significa? Piénsalo y luego toca “Mostrar”.</Txt>
          )}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <Txt v="h1">Repasar</Txt>
      {queueTerms ? (
        <Card tone="success">
          <Txt v="h3">¡Repaso terminado! 🎉</Txt>
          <Txt>Repasaste {doneCount} palabras. Las que marcaste “Otra vez” vuelven pronto.</Txt>
        </Card>
      ) : null}
      <Card tone={due.length ? 'accent' : 'success'}>
        <Txt v="display" color={due.length ? colors.accentText : colors.successText}>
          {due.length}
        </Txt>
        <Txt v="bodyBold">{due.length === 1 ? 'palabra para hoy' : 'palabras para hoy'}</Txt>
        <Txt v="small">Tienes {total} palabras en tu colección.</Txt>
        {due.length ? <Button testID="review-start" title="Empezar repaso" icon="play" onPress={() => start(due)} /> : null}
      </Card>
      {!due.length && total ? (
        <Button
          title="Practicar de todos modos"
          kind="secondary"
          onPress={() => start([...Object.values(progress.cards)].sort(() => Math.random() - 0.5))}
        />
      ) : null}
      {!total ? <Hint>Las palabras nuevas de cada lección aparecen aquí para repasarlas justo antes de olvidarlas.</Hint> : null}
      <Hint icon="information-circle-outline">
        La app usa repetición espaciada (FSRS): cada palabra vuelve cuando estás a punto de olvidarla. Sé honesto al
        calificarte.
      </Hint>
      <Row style={{ flexWrap: 'wrap' }}>
        {Object.values(progress.cards)
          .slice(0, 40)
          .map((c) => (
            <Chip key={c.term} label={c.term} />
          ))}
      </Row>
    </Screen>
  );
}

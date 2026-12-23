import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Hint, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { pathFor, SUBLEVELS } from '@/lib/curriculum';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

const AREAS: { key: string; label: string; color: string }[] = [
  { key: 'listening', label: 'Escuchar', color: colors.primary },
  { key: 'reading', label: 'Leer', color: '#4F5B3A' },
  { key: 'vocabulary', label: 'Vocabulario', color: colors.accent },
  { key: 'grammar', label: 'Gramática', color: '#8A5320' },
];

const LEVEL_TEXT: Record<string, string> = {
  A1: 'Principiante: empiezas con lo básico para presentarte y entender frases cortas.',
  A2: 'Básico: entiendes frases comunes y puedes hablar de tu vida diaria.',
  B1: 'Intermedio: te defiendes en viajes, trabajo y conversaciones sencillas.',
  B2: 'Intermedio alto: hablas con fluidez de muchos temas.',
  C1: 'Avanzado: entiendes textos largos y te expresas con naturalidad.',
};

export default function PlacementResult() {
  const { progress } = useApp();
  const pl = progress.placement;
  if (!pl) {
    return (
      <Screen>
        <Txt v="h2">Aún no tienes resultado.</Txt>
        <Button title="Hacer la prueba" onPress={() => router.replace('/placement')} />
      </Screen>
    );
  }
  const { aheadOfContent } = pathFor(progress);
  return (
    <Screen footer={<Button testID="result-continue" title="Ir a mi primera lección" icon="arrow-forward" onPress={() => router.replace('/home')} />}>
      <Txt v="caption">TU PUNTO DE PARTIDA</Txt>
      <Card tone="primary" style={{ alignItems: 'center', paddingVertical: space.xl }}>
        <Txt v="display" color={colors.primary} style={{ fontSize: 56, lineHeight: 62 }}>
          {pl.startSublevel}
        </Txt>
        <Txt center>{LEVEL_TEXT[pl.startSublevel.slice(0, 2)] ?? ''}</Txt>
      </Card>
      <Txt v="h3">Por habilidad</Txt>
      <View style={{ gap: space.md }}>
        {AREAS.map((a) => {
          const v = pl.byArea[a.key];
          if (!v) return null;
          const idx = Math.max(0, SUBLEVELS.indexOf(v.sublevel as (typeof SUBLEVELS)[number]));
          return (
            <View key={a.key} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt v="bodyBold">{a.label}</Txt>
                <Txt v="small">{v.sublevel}</Txt>
              </Row>
              <ProgressBar value={(idx + 1) / SUBLEVELS.length} color={a.color} />
            </View>
          );
        })}
      </View>
      <Hint>
        Empiezas medio paso abajo de tu nivel para que ganes confianza. La app sube la dificultad sola según cómo te vaya.
      </Hint>
      {aheadOfContent ? (
        <Hint icon="construct-outline">
          Las unidades de tu nivel están en preparación. Mientras tanto puedes practicar con el tutor Max y con las
          unidades disponibles como repaso.
        </Hint>
      ) : null}
    </Screen>
  );
}

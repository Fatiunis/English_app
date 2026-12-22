import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OptionButton } from '@/components/learn';
import { Button, Card, Hint, Icon, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

const SELF = [
  { id: 'never', label: 'Nunca he estudiado inglés' },
  { id: 'basic', label: 'Sé lo básico: saludos, números, frases cortas' },
  { id: 'intermediate', label: 'Puedo tener conversaciones sencillas' },
  { id: 'advanced', label: 'Me defiendo bien, quiero pulir' },
] as const;

export default function PlacementIntro() {
  const { user } = useApp();
  const [self, setSelf] = useState<string | null>(null);
  return (
    <Screen
      footer={
        <Button
          testID="placement-start"
          title="Empezar la prueba"
          icon="play"
          disabled={!self}
          onPress={() => router.push({ pathname: '/placement/test', params: { self: self ?? 'basic' } })}
        />
      }>
      <Txt v="h1">Hola{user?.name ? `, ${user.name}` : ''} 👋</Txt>
      <Txt v="lead" color={colors.inkSoft}>
        Antes de empezar, una prueba corta para saber desde dónde arrancas. No es un examen: no se gana ni se pierde.
      </Txt>
      <Card tone="primary">
        <Row>
          <Icon name="time-outline" color={colors.primary} />
          <Txt v="bodyBold">Unos 15 a 25 minutos</Txt>
        </Row>
        <Row>
          <Icon name="headset-outline" color={colors.primary} />
          <Txt>Usa audífonos o sube el volumen</Txt>
        </Row>
        <Row>
          <Icon name="help-circle-outline" color={colors.primary} />
          <Txt>Si no sabes, toca “No sé”. Así la prueba es más exacta.</Txt>
        </Row>
      </Card>
      <Txt v="h3">¿Cuánto inglés sabes?</Txt>
      <View style={{ gap: space.sm }}>
        {SELF.map((o) => (
          <OptionButton
            key={o.id}
            testID={`self-${o.id}`}
            label={o.label}
            state={self === o.id ? 'selected' : 'idle'}
            onPress={() => setSelf(o.id)}
          />
        ))}
      </View>
      <Hint>Las preguntas se adaptan: si aciertas suben de nivel, si fallas bajan.</Hint>
    </Screen>
  );
}

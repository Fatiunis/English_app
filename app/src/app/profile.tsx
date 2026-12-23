import { router } from 'expo-router';
import { View } from 'react-native';

import { OptionButton } from '@/components/learn';
import { ServerField } from '@/components/ServerField';
import { Button, Card, IconButton, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

const GOALS = [10, 15, 20, 30];

export default function Profile() {
  const { user, progress, update, signOut } = useApp();
  const isAdmin = user?.role === 'admin';
  return (
    <Screen>
      <Row>
        <IconButton name="arrow-back" label="Volver" onPress={() => router.back()} />
        <Txt v="h2">Mi perfil</Txt>
      </Row>
      <Card>
        <Txt v="h3">{user?.name || 'Sin nombre'}</Txt>
        <Txt v="small">{user?.email}</Txt>
        {progress.placement ? <Txt v="small">Nivel de partida: {progress.placement.startSublevel}</Txt> : null}
      </Card>
      <Txt v="h3">Meta diaria</Txt>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {GOALS.map((g) => (
          <View key={g} style={{ flex: 1 }}>
            <OptionButton
              label={`${g} min`}
              state={progress.dailyGoalMinutes === g ? 'selected' : 'idle'}
              onPress={() => update((p) => ({ ...p, dailyGoalMinutes: g }))}
            />
          </View>
        ))}
      </View>
      {isAdmin ? (
        <Card tone="primary" onPress={() => router.push('/admin')} testID="open-admin">
          <Txt v="bodyBold">Panel de Diego</Txt>
          <Txt v="small">Avance de todos los alumnos (sin sus conversaciones).</Txt>
        </Card>
      ) : null}
      <Button
        title="Repetir la prueba de nivel"
        kind="secondary"
        icon="refresh"
        onPress={() => {
          update((p) => ({ ...p, placement: undefined }));
          router.replace('/placement');
        }}
      />
      <ServerField />
      <Button
        testID="sign-out"
        title="Cerrar sesión"
        kind="ghost"
        icon="log-out-outline"
        onPress={() => {
          signOut();
          router.replace('/welcome');
        }}
      />
      <Txt v="caption" center color={colors.muted}>
        Tu progreso se guarda en este teléfono y se respalda en el servidor cuando hay internet.
      </Txt>
    </Screen>
  );
}

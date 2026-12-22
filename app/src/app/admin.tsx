import { router } from 'expo-router';
import type { RecordModel } from 'pocketbase';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Card, Chip, Hint, IconButton, Row, Screen, Txt } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { pb } from '@/lib/pocketbase';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

type Row_ = { user: RecordModel; level?: string; attempts: number; correct: number; last?: string };

/** Panel de Diego: avance de cada alumno. Las conversaciones con el tutor no se pueden leer (reglas del servidor). */
export default function Admin() {
  const { user } = useApp();
  const [rows, setRows] = useState<Row_[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const users = await pb.collection('users').getFullList({ sort: 'name' });
        const since = new Date(Date.now() - 7 * 86400000).toISOString().replace('T', ' ');
        const out: Row_[] = [];
        for (const u of users) {
          const att = await pb
            .collection('attempts')
            .getList(1, 200, { filter: pb.filter('user = {:u} && created >= {:s}', { u: u.id, s: since }), sort: '-created' });
          const placement = await pb
            .collection('placement_results')
            .getList(1, 1, { filter: pb.filter('user = {:u}', { u: u.id }), sort: '-created' });
          out.push({
            user: u,
            level: placement.items[0]?.level ?? u.level,
            attempts: att.totalItems,
            correct: att.items.filter((a) => a.correct).length,
            last: att.items[0]?.created,
          });
        }
        setRows(out);
      } catch (e) {
        setError(friendlyError(e));
      }
    })();
  }, []);

  if (user?.role !== 'admin') {
    return (
      <Screen>
        <Txt>Solo Diego puede ver este panel.</Txt>
      </Screen>
    );
  }
  return (
    <Screen>
      <Row>
        <IconButton name="arrow-back" label="Volver" onPress={() => router.back()} />
        <Txt v="h2">Panel de Diego</Txt>
      </Row>
      <Hint icon="lock-closed-outline">Ves el avance de cada alumno, nunca sus conversaciones con el tutor.</Hint>
      {error ? <Txt color={colors.danger}>{error}</Txt> : null}
      {!rows && !error ? <ActivityIndicator color={colors.primary} /> : null}
      <View style={{ gap: space.sm }}>
        {rows?.map((r) => (
          <Card key={r.user.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="bodyBold">{r.user.name || r.user.email}</Txt>
              {r.level ? <Chip label={r.level} bg={colors.primarySoft} fg={colors.primary} /> : null}
            </Row>
            <Txt v="small">
              Últimos 7 días: {r.attempts} ejercicios
              {r.attempts ? `, ${Math.round((r.correct / Math.min(r.attempts, 200)) * 100)}% bien` : ''}
            </Txt>
            <Txt v="small">{r.last ? `Última actividad: ${r.last.slice(0, 16)}` : 'Sin actividad reciente'}</Txt>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

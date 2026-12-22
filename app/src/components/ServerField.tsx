import { useState } from 'react';
import { View } from 'react-native';

import { getServerUrl, hasBuiltInServerUrl, setServerUrl } from '@/lib/config';
import { colors, space } from '@/theme/tokens';

import { Field, Row, Txt } from './ui';

/** Campo "Dirección del servidor" (la PC de Diego publicada con Tailscale). */
export function ServerField() {
  const [open, setOpen] = useState(!hasBuiltInServerUrl());
  const [url, setUrl] = useState(getServerUrl());
  if (!open) {
    return (
      <Txt v="small" color={colors.primary} onPress={() => setOpen(true)}>
        Cambiar dirección del servidor
      </Txt>
    );
  }
  return (
    <View style={{ gap: space.xs }}>
      <Field
        testID="server-url"
        label="Dirección del servidor"
        value={url}
        onChangeText={(t) => {
          setUrl(t);
          if (t.trim()) setServerUrl(t);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        placeholder="https://pc-diego.tu-red.ts.net"
      />
      <Row>
        <Txt v="small">Te la da Diego junto con tu código.</Txt>
      </Row>
    </View>
  );
}


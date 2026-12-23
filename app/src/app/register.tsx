import { router } from 'expo-router';
import { useState } from 'react';

import { ServerField } from '@/components/ServerField';
import { Button, Field, Hint, IconButton, Screen, Txt } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { redeemInvite } from '@/lib/pocketbase';
import { colors } from '@/theme/tokens';

export default function Register() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ok = code.trim().length >= 6 && name.trim() && email.includes('@') && password.length >= 8;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await redeemInvite({ code: code.trim(), name: name.trim(), email: email.trim().toLowerCase(), password });
      router.replace('/placement');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen footer={<Button testID="register-submit" title="Crear mi cuenta" onPress={submit} loading={busy} disabled={!ok} />}>
      <IconButton name="arrow-back" label="Volver" onPress={() => router.back()} />
      <Txt v="h1">Crea tu cuenta</Txt>
      <Txt color={colors.inkSoft}>Usa el código que te dio Diego. Solo sirve una vez.</Txt>
      <Field testID="reg-code" label="Código de invitación" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false} />
      <Field testID="reg-name" label="¿Cómo te llamas?" value={name} onChangeText={setName} autoComplete="name" />
      <Field
        testID="reg-email"
        label="Correo"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field
        testID="reg-password"
        label="Contraseña (mínimo 8 letras o números)"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      {error ? <Hint icon="alert-circle-outline">{error}</Hint> : null}
      <ServerField />
    </Screen>
  );
}

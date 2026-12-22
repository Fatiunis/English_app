import { router } from 'expo-router';
import { useState } from 'react';

import { ServerField } from '@/components/ServerField';
import { Button, Field, Hint, IconButton, Screen, Txt } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { signIn } from '@/lib/pocketbase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim().toLowerCase(), password);
      router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      footer={
        <Button
          testID="login-submit"
          title="Entrar"
          onPress={submit}
          loading={busy}
          disabled={!email || password.length < 8}
        />
      }>
      <IconButton name="arrow-back" label="Volver" onPress={() => router.back()} />
      <Txt v="h1">Qué gusto verte</Txt>
      <Field
        testID="login-email"
        label="Correo"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <Field
        testID="login-password"
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        onSubmitEditing={submit}
      />
      {error ? <Hint icon="alert-circle-outline">{error}</Hint> : null}
      <ServerField />
    </Screen>
  );
}

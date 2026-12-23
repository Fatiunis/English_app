import { Redirect } from 'expo-router';

import { useApp } from '@/lib/store';

/** Decide a dónde va el alumno al abrir la app. */
export default function Index() {
  const { user, progress } = useApp();
  if (!user) return <Redirect href="/welcome" />;
  if (!progress.placement) return <Redirect href="/placement" />;
  return <Redirect href="/home" />;
}

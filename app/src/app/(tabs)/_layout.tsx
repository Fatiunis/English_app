import { Redirect, Tabs } from 'expo-router';

import { Icon, type IconName } from '@/components/ui';
import { useApp } from '@/lib/store';
import { colors, fonts } from '@/theme/tokens';

const TABS: { name: string; title: string; icon: IconName; iconOn: IconName }[] = [
  { name: 'home', title: 'Inicio', icon: 'home-outline', iconOn: 'home' },
  { name: 'review', title: 'Repasar', icon: 'albums-outline', iconOn: 'albums' },
  { name: 'tutor', title: 'Tutor', icon: 'chatbubbles-outline', iconOn: 'chatbubbles' },
  { name: 'progress', title: 'Progreso', icon: 'stats-chart-outline', iconOn: 'stats-chart' },
];

export default function TabsLayout() {
  const { user, progress } = useApp();
  if (!user) return <Redirect href="/welcome" />;
  if (!progress.placement) return <Redirect href="/placement" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 68,
          paddingTop: 6,
          paddingBottom: 10,
        },
        tabBarLabelStyle: { fontFamily: fonts.bodyBold, fontSize: 12 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarButtonTestID: `tab-${t.name}`,
            tabBarIcon: ({ focused, color }) => <Icon name={focused ? t.iconOn : t.icon} color={color as string} size={24} />,
          }}
        />
      ))}
    </Tabs>
  );
}

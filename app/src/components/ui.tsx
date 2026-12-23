import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, radius, sizes, skillColors, space, type, type SkillKey } from '@/theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color = colors.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} />;
}

type TxtVariant = keyof typeof type;
export function Txt({
  v = 'body',
  style,
  children,
  center,
  color,
  numberOfLines,
  onPress,
}: {
  v?: TxtVariant;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  center?: boolean;
  color?: string;
  numberOfLines?: number;
  onPress?: () => void;
}) {
  return (
    <Text
      onPress={onPress}
      numberOfLines={numberOfLines}
      style={[type[v], center && { textAlign: 'center' }, color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

export function tap(kind: 'light' | 'success' | 'error' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'error') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  else Haptics.selectionAsync().catch(() => {});
}

/** Pantalla con fondo marfil, área segura y scroll opcional. */
export function Screen({
  children,
  scroll = true,
  padded = true,
  footer,
  style,
  edges = ['top', 'bottom'],
}: {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  footer?: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  const inner = padded ? { padding: space.lg, gap: space.lg } : null;
  return (
    <SafeAreaView style={s.screen} edges={edges}>
      <View style={s.center}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[inner, { paddingBottom: space.xxl }, style]}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, inner, style]}>{children}</View>
        )}
        {footer ? <View style={s.footer}>{footer}</View> : null}
      </View>
    </SafeAreaView>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'accent' | 'ghost' | 'success';
export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  style,
  testID,
}: {
  title: string;
  onPress?: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const palette = {
    primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.white, border: colors.primary },
    accent: { bg: colors.accent, pressed: colors.accentText, fg: colors.white, border: colors.accent },
    success: { bg: colors.success, pressed: colors.successText, fg: colors.white, border: colors.success },
    secondary: { bg: colors.surface, pressed: colors.sunken, fg: colors.ink, border: colors.borderStrong },
    ghost: { bg: 'transparent', pressed: colors.sunken, fg: colors.primary, border: 'transparent' },
  }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off }}
      disabled={off}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: pressed ? palette.pressed : palette.bg, borderColor: palette.border },
        off && { opacity: 0.45 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={palette.fg} size={20} /> : null}
          <Text style={[s.buttonText, { color: palette.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({
  children,
  style,
  onPress,
  tone = 'surface',
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tone?: 'surface' | 'hint' | 'primary' | 'accent' | 'success' | 'sunken';
  testID?: string;
}) {
  const bg = {
    surface: colors.surface,
    hint: colors.hintBg,
    primary: colors.primarySoft,
    accent: colors.accentSoft,
    success: colors.successSoft,
    sunken: colors.sunken,
  }[tone];
  const base = [s.card, { backgroundColor: bg }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}>
      {children}
    </Pressable>
  );
}

export function Chip({
  label,
  icon,
  fg = colors.inkSoft,
  bg = colors.sunken,
}: {
  label: string;
  icon?: IconName;
  fg?: string;
  bg?: string;
}) {
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text style={[type.caption, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function SkillChip({ skill }: { skill: SkillKey }) {
  const c = skillColors[skill];
  return <Chip label={c.label} icon={c.icon as IconName} fg={c.fg} bg={c.bg} />;
}

export function ProgressBar({ value, color = colors.primary, height = 10 }: { value: number; color?: string; height?: number }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
      style={[s.track, { height, borderRadius: height }]}>
      <View style={{ width: `${pct}%`, height, borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

/** Caja de ayuda en español (se retira con el nivel). */
export function Hint({ children, icon = 'bulb-outline' }: { children: ReactNode; icon?: IconName }) {
  return (
    <View style={s.hint}>
      <Icon name={icon} size={20} color={colors.accentText} />
      <View style={{ flex: 1 }}>{typeof children === 'string' ? <Txt>{children}</Txt> : children}</View>
    </View>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: space.xs }}>
      <Txt v="small" color={colors.inkSoft}>
        {label}
      </Txt>
      <TextInput placeholderTextColor={colors.muted} style={[s.input, style]} {...rest} />
    </View>
  );
}

export function IconButton({
  name,
  onPress,
  label,
  color = colors.ink,
  bg = colors.surface,
  size = 44,
  testID,
}: {
  testID?: string;
  name: IconName;
  onPress: () => void;
  label: string;
  color?: string;
  bg?: string;
  size?: number;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        s.iconBtn,
        { width: size, height: size, backgroundColor: bg },
        pressed && { opacity: 0.7 },
      ]}>
      <Icon name={name} color={color} size={size * 0.5} />
    </Pressable>
  );
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Spacer() {
  return <View style={{ flex: 1 }} />;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, width: '100%', maxWidth: sizes.maxWidth, alignSelf: 'center' },
  footer: { paddingHorizontal: space.lg, paddingBottom: space.lg, paddingTop: space.sm, gap: space.sm },
  button: {
    minHeight: sizes.button,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  buttonText: { fontFamily: fonts.bodyBlack, fontSize: 17 },
  card: {
    borderRadius: radius.lg,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  track: { backgroundColor: colors.border, overflow: 'hidden', width: '100%' },
  hint: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: colors.hintBg,
    borderRadius: radius.md,
    padding: space.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.caramel,
  },
  input: {
    minHeight: 52,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  iconBtn: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
});

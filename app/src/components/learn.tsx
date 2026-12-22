/** Piezas compartidas por la prueba de nivel, las lecciones y los juegos. */
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { speak, type ListenState } from '@/lib/speech';
import { colors, fonts, radius, sizes, space } from '@/theme/tokens';

import { Icon, IconButton, Row, tap, Txt } from './ui';

export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

export function OptionButton({
  label,
  state = 'idle',
  onPress,
  testID,
  big,
}: {
  label: string;
  state?: OptionState;
  onPress?: () => void;
  testID?: string;
  big?: boolean;
}) {
  const st = {
    idle: { bg: colors.surface, border: colors.borderStrong, fg: colors.ink },
    selected: { bg: colors.primarySoft, border: colors.primary, fg: colors.ink },
    correct: { bg: colors.successSoft, border: colors.success, fg: colors.successText },
    wrong: { bg: colors.dangerSoft, border: colors.danger, fg: colors.danger },
    dim: { bg: colors.surface, border: colors.border, fg: colors.muted },
  }[state];
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: state === 'selected' }}
      disabled={!onPress}
      onPress={() => {
        tap();
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.option,
        big && { minHeight: 72 },
        { backgroundColor: st.bg, borderColor: st.border },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}>
      <Text style={[styles.optionText, big && { fontSize: 20 }, { color: st.fg }]}>{label}</Text>
      {state === 'correct' ? <Icon name="checkmark-circle" color={colors.success} /> : null}
      {state === 'wrong' ? <Icon name="close-circle" color={colors.danger} /> : null}
    </Pressable>
  );
}

/** Botón grande para escuchar, con opción lenta. */
export function Speaker({ text, auto, size = 'lg' }: { text: string; auto?: boolean; size?: 'lg' | 'sm' }) {
  useEffect(() => {
    if (auto) speak(text);
  }, [auto, text]);
  if (size === 'sm') {
    return (
      <IconButton
        name="volume-high"
        label={`Escuchar: ${text}`}
        color={colors.primary}
        bg={colors.primarySoft}
        size={40}
        onPress={() => speak(text)}
      />
    );
  }
  return (
    <Row gap={space.md} style={{ justifyContent: 'center' }}>
      <Pressable
        testID="speaker"
        accessibilityRole="button"
        accessibilityLabel="Escuchar"
        onPress={() => {
          tap();
          speak(text);
        }}
        style={({ pressed }) => [styles.speaker, pressed && { backgroundColor: colors.primaryPressed }]}>
        <Icon name="volume-high" color={colors.white} size={38} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Escuchar despacio"
        onPress={() => {
          tap();
          speak(text, { slow: true });
        }}
        style={({ pressed }) => [styles.slow, pressed && { opacity: 0.7 }]}>
        <Text style={styles.slowText}>🐢 0.7×</Text>
      </Pressable>
    </Row>
  );
}

/** Micrófono terracota que late mientras escucha. */
export function MicButton({ state, onPress, testID }: { state: ListenState; onPress: () => void; testID?: string }) {
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (state !== 'listening') {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [state, pulse]);
  const listening = state === 'listening';
  return (
    <View style={{ alignItems: 'center', gap: space.sm }}>
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Pressable
          testID={testID ?? 'mic'}
          accessibilityRole="button"
          accessibilityLabel={listening ? 'Dejar de escuchar' : 'Hablar'}
          onPress={() => {
            tap();
            onPress();
          }}
          style={({ pressed }) => [
            styles.mic,
            listening && { backgroundColor: colors.accentText },
            pressed && { opacity: 0.85 },
          ]}>
          <Icon name={listening ? 'stop' : 'mic'} color={colors.white} size={38} />
        </Pressable>
      </Animated.View>
      <Txt v="small">{listening ? 'Te escucho… toca para terminar' : 'Toca y habla'}</Txt>
    </View>
  );
}

/** Franja inferior que dice si la respuesta fue correcta. */
export function Feedback({ ok, title, detail }: { ok: boolean; title?: string; detail?: string }) {
  return (
    <View style={[styles.feedback, { backgroundColor: ok ? colors.successSoft : colors.accentSoft }]}>
      <Row>
        <Icon name={ok ? 'checkmark-circle' : 'refresh-circle'} color={ok ? colors.success : colors.accentText} size={26} />
        <Txt v="h3" color={ok ? colors.successText : colors.accentText}>
          {title ?? (ok ? '¡Muy bien!' : 'Casi')}
        </Txt>
      </Row>
      {detail ? <Txt>{detail}</Txt> : null}
    </View>
  );
}

export function EnglishCard({ text, sub }: { text: string; sub?: string }) {
  return (
    <View style={styles.enCard}>
      <Txt v="h2" style={{ fontFamily: fonts.titleSemi }}>
        {text}
      </Txt>
      {sub ? <Txt color={colors.muted}>{sub}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: sizes.button,
    borderRadius: radius.md,
    borderWidth: 2,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  optionText: { fontFamily: fonts.bodyBold, fontSize: 17, flexShrink: 1 },
  speaker: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slow: {
    height: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    justifyContent: 'center',
  },
  slowText: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  mic: {
    width: sizes.mic,
    height: sizes.mic,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: { borderRadius: radius.lg, padding: space.lg, gap: space.xs },
  enCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
    gap: space.xs,
    alignItems: 'center',
  },
});

/** Conversación con el tutor (libre o juego de rol), por voz o escrita. */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AIError, tutorReply, type Correction, type Level, type TutorTurn } from '@/lib/ai';
import { pb } from '@/lib/pocketbase';
import { addError } from '@/lib/progress';
import { speak, useListen } from '@/lib/speech';
import { useApp } from '@/lib/store';
import { colors, fonts, radius, space } from '@/theme/tokens';

import { MicButton } from './learn';
import { Card, Icon, IconButton, Row, Txt } from './ui';

type Msg = TutorTurn & { corrections?: Correction[] };

export type ChatProps = {
  opening: string;
  /** Juego de rol: personaje, situación y metas. Sin esto es conversación libre con Max. */
  roleplay?: { persona: string; scenario_es: string; goals: string[]; hint_es?: string; character?: string };
  tutorName?: string;
  onGoals?: (met: number[]) => void;
  testID?: string;
};

export function Chat({ opening, roleplay, tutorName = 'Max', onGoals }: ChatProps) {
  const { progress, update } = useApp();
  const level = ((progress.placement?.startSublevel ?? 'A1').slice(0, 2) as Level) || 'A1';
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'tutor', text: opening }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [met, setMet] = useState<number[]>([]);
  const [typing, setTyping] = useState(false);
  const listen = useListen();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    speak(opening);
  }, [opening]);

  const send = async (raw: string) => {
    const said = raw.trim();
    if (!said || busy) return;
    setText('');
    listen.setTranscript('');
    const history: Msg[] = [...msgs, { role: 'user', text: said }];
    setMsgs(history);
    setBusy(true);
    setError(null);
    try {
      const frequent = [...new Set(progress.errors.slice(0, 20).map((e) => e.tag).filter(Boolean))].slice(0, 5);
      const res = await tutorReply(pb.authStore.token, {
        level,
        history: history.slice(-20).map(({ role, text: t }) => ({ role, text: t })),
        profile: { frequent_errors: frequent },
        roleplay: roleplay
          ? { persona: roleplay.persona, scenario: roleplay.scenario_es, goals: roleplay.goals.slice(0, 6) }
          : undefined,
      });
      const withCorr = [...history];
      withCorr[withCorr.length - 1] = { ...withCorr[withCorr.length - 1], corrections: res.corrections };
      setMsgs([...withCorr, { role: 'tutor', text: res.reply }]);
      speak(res.reply);
      if (res.corrections.length) {
        update((p) =>
          res.corrections.reduce(
            (acc, c) =>
              addError(acc, { tag: c.tag, example: c.original, correction: c.corrected, explanation_es: c.explanation_es }),
            p,
          ),
        );
      }
      if (res.goals_met?.length) {
        const all = [...new Set([...met, ...res.goals_met])].sort();
        setMet(all);
        onGoals?.(all);
      }
    } catch (e) {
      setMsgs(history);
      setError(
        e instanceof AIError && e.status === 401
          ? 'Tu sesión venció. Sal y vuelve a entrar.'
          : 'El tutor no está disponible ahora (¿la PC de Diego está encendida?). Intenta en un rato.',
      );
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };

  const onMic = () => {
    if (listen.state === 'listening') listen.stop();
    else listen.start((t) => t && send(t));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {roleplay ? (
        <Card tone="hint" style={{ marginHorizontal: space.lg, marginBottom: space.sm }}>
          <Row>
            <Icon name="flag" color={colors.accentText} size={18} />
            <Txt v="bodyBold">Tu misión</Txt>
          </Row>
          <Txt v="small" color={colors.inkSoft}>
            {roleplay.scenario_es}
          </Txt>
          {roleplay.goals.map((g, i) => (
            <Row key={i} gap={6}>
              <Icon
                name={met.includes(i) ? 'checkbox' : 'square-outline'}
                size={20}
                color={met.includes(i) ? colors.success : colors.muted}
              />
              <Txt style={met.includes(i) ? { textDecorationLine: 'line-through', color: colors.muted } : null}>{g}</Txt>
            </Row>
          ))}
        </Card>
      ) : null}
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.lg, gap: space.md }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {msgs.map((m, i) => (
          <Bubble key={i} msg={m} name={roleplay?.character ?? tutorName} />
        ))}
        {busy ? <Txt v="small">{roleplay?.character ?? tutorName} está escribiendo…</Txt> : null}
        {listen.state === 'listening' && listen.transcript ? (
          <View style={[styles.bubble, styles.user, { opacity: 0.6 }]}>
            <Txt color={colors.white}>{listen.transcript}</Txt>
          </View>
        ) : null}
        {error ? <Txt color={colors.danger}>{error}</Txt> : null}
        {listen.error ? <Txt color={colors.danger}>{listen.error}</Txt> : null}
        {roleplay?.hint_es ? (
          <Txt v="small" color={colors.muted}>
            💡 {roleplay.hint_es}
          </Txt>
        ) : null}
      </ScrollView>
      <View style={styles.inputBar}>
        {typing ? (
          <Row>
            <TextInput
              testID="chat-input"
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder="Escribe en inglés…"
              placeholderTextColor={colors.muted}
              onSubmitEditing={() => send(text)}
              returnKeyType="send"
              autoFocus
            />
            <IconButton name="send" label="Enviar" color={colors.white} bg={colors.primary} onPress={() => send(text)} />
            <IconButton name="mic" label="Hablar" color={colors.accent} onPress={() => setTyping(false)} />
          </Row>
        ) : (
          <Row style={{ justifyContent: 'center' }} gap={space.xl}>
            <View style={{ width: 44 }} />
            <MicButton state={listen.state} onPress={onMic} />
            <IconButton testID="chat-keyboard" name="create-outline" label="Escribir" onPress={() => setTyping(true)} />
          </Row>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function Bubble({ msg, name }: { msg: Msg; name: string }) {
  const tutor = msg.role === 'tutor';
  return (
    <View style={{ gap: 6, alignItems: tutor ? 'flex-start' : 'flex-end' }}>
      {tutor ? <Txt v="caption">{name}</Txt> : null}
      <View style={[styles.bubble, tutor ? styles.tutor : styles.user]}>
        <Txt color={tutor ? colors.ink : colors.white}>{msg.text}</Txt>
        {tutor ? (
          <Icon name="volume-medium-outline" size={18} color={colors.primary} />
        ) : null}
      </View>
      {tutor ? (
        <Txt v="small" color={colors.primary} onPress={() => speak(msg.text)}>
          Escuchar otra vez
        </Txt>
      ) : null}
      {msg.corrections?.map((c, i) => (
        <View key={i} style={styles.recast}>
          <Txt v="small" color={colors.inkSoft}>
            Mejor dicho:
          </Txt>
          <Txt v="bodyBold">{c.corrected}</Txt>
          {c.explanation_es ? <Txt v="small">{c.explanation_es}</Txt> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: '85%',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'flex-end',
  },
  tutor: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 6 },
  user: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  recast: {
    maxWidth: '85%',
    backgroundColor: colors.recast,
    borderRadius: radius.md,
    padding: space.md,
    gap: 2,
  },
  inputBar: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    paddingHorizontal: space.lg,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.bg,
  },
});

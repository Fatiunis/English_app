import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chat } from '@/components/Chat';
import { Button, Card, Hint, Row, Txt } from '@/components/ui';
import { colors, space } from '@/theme/tokens';

const TOPICS = [
  { id: 'free', label: 'Conversación libre', opening: "Hi! I'm Max, your English tutor. How are you today?" },
  { id: 'day', label: 'Mi día', opening: "Hi! Tell me about your day. What did you do this morning?" },
  { id: 'family', label: 'Mi familia', opening: 'Hello! Do you have a big family? Tell me about them.' },
  { id: 'food', label: 'Comida', opening: "Hi! I'm hungry. What is your favorite food?" },
  { id: 'work', label: 'Trabajo o estudios', opening: 'Hello! What do you do? Do you work or study?' },
  { id: 'travel', label: 'Viajes', opening: 'Hi! Do you like to travel? Where do you want to go?' },
];

export default function Tutor() {
  const [topic, setTopic] = useState<(typeof TOPICS)[number] | null>(null);
  if (topic) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <Row style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, justifyContent: 'space-between' }}>
          <Txt v="h3">Max · {topic.label}</Txt>
          <Button title="Terminar" kind="ghost" onPress={() => setTopic(null)} />
        </Row>
        <Chat key={topic.id} opening={topic.opening} />
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ padding: space.lg, gap: space.lg }}>
        <Txt v="h1">Habla con Max</Txt>
        <Txt color={colors.inkSoft}>
          Tu tutor personal. Habla con el micrófono o escribe. Max te responde a tu nivel y te muestra cómo decirlo mejor.
        </Txt>
        <View style={{ gap: space.sm }}>
          {TOPICS.map((t) => (
            <Card key={t.id} onPress={() => setTopic(t)} testID={`topic-${t.id}`}>
              <Txt v="bodyBold">{t.label}</Txt>
              <Txt v="small">{t.opening}</Txt>
            </Card>
          ))}
        </View>
        <Hint>Max corrige máximo 3 cosas por mensaje para no abrumarte. Tus conversaciones son privadas: ni Diego las ve.</Hint>
      </View>
    </SafeAreaView>
  );
}

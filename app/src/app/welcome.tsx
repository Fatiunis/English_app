import { router } from 'expo-router';
import { View } from 'react-native';

import { BrandArt, Logo } from '@/components/Brand';
import { Button, Row, Screen, SkillChip, Txt } from '@/components/ui';
import { colors, space } from '@/theme/tokens';

export default function Welcome() {
  return (
    <Screen
      footer={
        <>
          <Button testID="go-register" title="Tengo un código de invitación" onPress={() => router.push('/register')} />
          <Button testID="go-login" title="Ya tengo cuenta" kind="secondary" onPress={() => router.push('/login')} />
        </>
      }>
      <Row>
        <Logo />
        <Txt v="h3">Aprende Inglés</Txt>
      </Row>
      <View style={{ alignItems: 'center', marginTop: space.lg }}>
        <BrandArt />
      </View>
      <Txt v="display">Aprende inglés como aprendiste español</Txt>
      <Txt v="lead" color={colors.inkSoft}>
        Escuchando historias, hablando con tu tutor Max y practicando un poquito cada día.
      </Txt>
      <Row style={{ flexWrap: 'wrap' }}>
        <SkillChip skill="listen" />
        <SkillChip skill="speak" />
        <SkillChip skill="read" />
        <SkillChip skill="write" />
      </Row>
    </Screen>
  );
}

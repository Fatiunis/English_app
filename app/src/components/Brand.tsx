import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** Ilustración de bienvenida: burbujas de conversación con la paleta de la app. */
export function BrandArt({ size = 220 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 220 220" accessibilityLabel="Ilustración de dos burbujas de conversación">
      <Circle cx="110" cy="110" r="104" fill={colors.sunken} />
      <Circle cx="168" cy="52" r="20" fill={colors.sage} />
      <Circle cx="44" cy="170" r="14" fill={colors.caramel} />
      <Rect x="34" y="58" width="110" height="64" rx="22" fill={colors.primary} />
      <Path d="M58 118 L52 140 L78 120 Z" fill={colors.primary} />
      <Rect x="52" y="78" width="60" height="9" rx="4.5" fill={colors.white} opacity={0.9} />
      <Rect x="52" y="94" width="40" height="9" rx="4.5" fill={colors.white} opacity={0.6} />
      <Rect x="86" y="118" width="100" height="56" rx="22" fill={colors.accent} />
      <Path d="M166 170 L176 190 L150 172 Z" fill={colors.accent} />
      <Circle cx="112" cy="146" r="6" fill={colors.white} />
      <Circle cx="136" cy="146" r="6" fill={colors.white} />
      <Circle cx="160" cy="146" r="6" fill={colors.white} />
    </Svg>
  );
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect x="2" y="4" width="26" height="20" rx="8" fill={colors.primary} />
      <Rect x="12" y="16" width="26" height="20" rx="8" fill={colors.accent} />
      <Circle cx="20" cy="26" r="2" fill={colors.white} />
      <Circle cx="25" cy="26" r="2" fill={colors.white} />
      <Circle cx="30" cy="26" r="2" fill={colors.white} />
    </Svg>
  );
}

/**
 * Tokens de diseño. Paleta elegida por Diego (tierra + mar), contraste AA verificado
 * por el hilo de interfaz. Para cambiar el look de toda la app basta con editar este archivo.
 */
export const colors = {
  bg: '#F7F1E8', // marfil
  surface: '#FFFCF7',
  sunken: '#F0E2D6',
  border: '#E6D9CA',
  borderStrong: '#D3C1AE',
  ink: '#48260F', // chocolate
  inkSoft: '#6E5038',
  muted: '#7A5A40',
  primary: '#3E6B6F', // verde azulado (texto blanco encima)
  primaryPressed: '#2F5457',
  primarySoft: '#E3ECE8',
  accent: '#B15F2B', // terracota: voz, micrófono, racha (blanco encima)
  accentText: '#96481B',
  accentSoft: '#F6E3D6',
  hintBg: '#FBF0E6', // ayudas en español
  success: '#5C6B3F',
  successText: '#3F4A2C',
  successSoft: '#E8EADF',
  danger: '#9E3B22',
  dangerSoft: '#F6DED6',
  recast: '#F3E1CF',
  caramel: '#C37845', // solo decorativo
  sage: '#A9BCAE', // solo decorativo
  white: '#FFFFFF',
} as const;

export type SkillKey = 'listen' | 'speak' | 'read' | 'write';

/** Colores por habilidad: siempre se usan junto con icono y texto. */
export const skillColors: Record<SkillKey, { fg: string; bg: string; label: string; icon: string }> = {
  listen: { fg: '#3E6B6F', bg: '#E3ECE8', label: 'Escuchar', icon: 'headset' },
  speak: { fg: '#96481B', bg: '#F6E3D6', label: 'Hablar', icon: 'mic' },
  read: { fg: '#4F5B3A', bg: '#E8EADF', label: 'Leer', icon: 'book' },
  write: { fg: '#8A5320', bg: '#F5E6D3', label: 'Escribir', icon: 'create' },
};

export const radius = { sm: 12, md: 16, lg: 20, xl: 24, pill: 999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const fonts = {
  title: 'BricolageGrotesque_700Bold',
  titleSemi: 'BricolageGrotesque_600SemiBold',
  body: 'Nunito_400Regular',
  bodySemi: 'Nunito_600SemiBold',
  bodyBold: 'Nunito_700Bold',
  bodyBlack: 'Nunito_800ExtraBold',
} as const;

export const type = {
  display: { fontFamily: fonts.title, fontSize: 34, lineHeight: 40, color: colors.ink },
  h1: { fontFamily: fonts.title, fontSize: 28, lineHeight: 34, color: colors.ink },
  h2: { fontFamily: fonts.title, fontSize: 24, lineHeight: 30, color: colors.ink },
  h3: { fontFamily: fonts.titleSemi, fontSize: 20, lineHeight: 26, color: colors.ink },
  lead: { fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 25, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink },
  bodyBold: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23, color: colors.ink },
  small: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20, color: colors.muted },
  caption: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, color: colors.muted },
} as const;

export const sizes = { button: 54, mic: 84, touch: 44, maxWidth: 560 } as const;

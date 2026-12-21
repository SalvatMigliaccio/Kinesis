/**
 * Tema dai design token dei mockup (docs/mockup/design-tokens.json, RNF-USA-11).
 */
export const colors = {
  primary: '#0B57D0',
  primaryBright: '#1A73E8',
  primaryContainer: '#D3E3FD',
  primarySoft: '#A8C7FA',
  surface: '#FFFFFF',
  background: '#F0F5FE',
  text: '#1F1F1F',
  textSecondary: '#3C4043',
  textMuted: '#5F6368',
  border: '#DADCE0',
  divider: '#EEF1F5',
  nowLine: '#EA4335',
  danger: '#B3261E',
  dangerContainer: '#FCE8E6',
  primaryText: '#FFFFFF',
  status: {
    scheduled: { bg: '#E8EAED', fg: '#3C4043' },
    next: { bg: '#D3E3FD', fg: '#0B57D0' },
    paid: { bg: '#E6F4EA', fg: '#137333' },
    toCollect: { bg: '#FEF7E0', fg: '#8A4B00' },
  },
} as const;

export const radius = {
  chip: 12,
  input: 12,
  button: 22,
  card: 24,
  dialog: 28,
  sm: 8,
  md: 12,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  screen: 24,
  card: 20,
  gap: 16,
} as const;

/** 48 dp su Android, 44 pt su iOS (C-08): si usa il valore più grande. */
export const MIN_TOUCH = 48;

export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const font = { small: 13, label: 14, body: 15, heading: 20, title: 26, hero: 28 } as const;

/** Larghezze per il layout responsive (docs/09-architettura.md §11.2). */
export const breakpoints = { tablet: 600, wide: 900 } as const;

export const SIDEBAR_WIDTH = 240;

/** Spazio in fondo alle pagine quando c'è il pulsante "+" (senza menu laterale). */
export const FAB_CLEARANCE = 88;

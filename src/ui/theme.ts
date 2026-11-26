export const colors = {
  background: '#F7F8FA',
  surface: '#FFFFFF',
  text: '#1B1F24',
  textMuted: '#5B6573',
  primary: '#1F6FEB',
  primaryText: '#FFFFFF',
  danger: '#C62828',
  border: '#D5DAE1',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;

export const radius = { sm: 6, md: 10 } as const;

/** Area toccabile minima (RNF-USA-03). */
export const MIN_TOUCH = 48;

export const font = { body: 16, label: 14, title: 24, heading: 20 } as const;

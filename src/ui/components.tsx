import { MaterialIcons } from '@expo/vector-icons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import {
  breakpoints,
  colors,
  FAB_CLEARANCE,
  font,
  fontFamily,
  MIN_TOUCH,
  radius,
  spacing,
} from './theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const { width } = useWindowDimensions();
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.screenContent,
        width < breakpoints.tablet && { padding: 12 },
        width < breakpoints.wide && { paddingBottom: FAB_CLEARANCE },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.heading} accessibilityRole="header">
      {children}
    </Text>
  );
}

export function Body({
  children,
  muted,
  small,
}: {
  children: ReactNode;
  muted?: boolean;
  small?: boolean;
}) {
  return (
    <Text style={[styles.body, muted && styles.muted, small && styles.small]}>{children}</Text>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <Text style={[styles.small, styles.error]}>{children}</Text>;
}

export function WarningText({ children }: { children: ReactNode }) {
  return <Text style={[styles.small, styles.warning]}>{children}</Text>;
}

export type IconName = ComponentProps<typeof MaterialIcons>['name'];

/** Riquadro bianco; `outline` per i riquadri dentro un altro pannello bianco. */
export function Card({
  children,
  style,
  outline,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  outline?: boolean;
}) {
  return <View style={[styles.card, outline && styles.cardOutline, style]}>{children}</View>;
}

/** Intestazione di pagina: titolo, riga di spiegazione e azioni a destra. */
export function PageHeader({
  title,
  aside,
  subtitle,
  children,
}: {
  title: string;
  /** Testo breve accanto al titolo, es. "42 attivi". */
  aside?: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderText}>
        <View style={styles.pageTitleRow}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {aside ? <Text style={styles.pageAside}>{aside}</Text> : null}
        </View>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Scelta unica in un contenitore a pillola (vista del calendario, periodo dei report). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text style={[styles.segmentLabel, on && styles.segmentLabelOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  color = colors.textSecondary,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed]}
    >
      <MaterialIcons name={icon} size={24} color={color} />
    </Pressable>
  );
}

/** Ricerca a pillola con la lente; `filled` su pannelli bianchi. */
export function SearchField({
  label,
  filled,
  style,
  ...input
}: Omit<TextInputProps, 'style'> & {
  label: string;
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.search,
        filled && styles.searchFilled,
        focused && { borderColor: colors.primary },
        style,
      ]}
    >
      <MaterialIcons name="search" size={20} color={colors.textMuted} />
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        autoComplete="off"
        {...input}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.searchInput}
      />
    </View>
  );
}

/** Numero in evidenza con la sua etichetta (riepiloghi). */
export function StatTile({
  label,
  value,
  sub,
  tone = 'soft',
  dense,
}: {
  label: string;
  value: string;
  sub?: string | undefined;
  tone?: 'soft' | 'white' | 'primary';
  /** Per quattro riquadri affiancati in una scheda. */
  dense?: boolean;
}) {
  const primary = tone === 'primary';
  return (
    <View
      style={[
        styles.stat,
        dense && styles.statDense,
        tone === 'white' && styles.statWhite,
        primary && { backgroundColor: colors.primary },
      ]}
    >
      <Text style={[styles.statLabel, primary && { color: colors.primaryContainer }]}>{label}</Text>
      <Text
        numberOfLines={1}
        style={[
          styles.statValue,
          dense && styles.statValueDense,
          primary && { color: colors.primaryText },
        ]}
      >
        {value}
      </Text>
      {sub ? (
        <Text style={[styles.statLabel, primary && { color: colors.primaryContainer }]}>{sub}</Text>
      ) : null}
    </View>
  );
}

/** Interruttore dell'app: uguale su Android e nell'anteprima web. */
export function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      hitSlop={11}
      style={[styles.toggle, value && styles.toggleOn, disabled && styles.disabled]}
    >
      <View style={styles.toggleThumb} />
    </Pressable>
  );
}

export function Row({
  children,
  gap = spacing.sm,
  wrap,
}: {
  children: ReactNode;
  gap?: number;
  wrap?: boolean;
}) {
  return <View style={[styles.row, { gap }, wrap && styles.wrap]}>{children}</View>;
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'tonal' | 'danger' | 'text';
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  /** Meno larga, per le azioni nelle intestazioni. */
  compact?: boolean;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  busy,
  icon,
  compact,
}: ButtonProps) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={compact ? 3 : 0}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor: v.bg, borderColor: v.border },
        (disabled || busy) && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon}
          <Text style={[styles.buttonLabel, compact && styles.buttonLabelCompact, { color: v.fg }]}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { bg: colors.primary, fg: colors.primaryText, border: colors.primary },
  secondary: { bg: colors.surface, fg: colors.primary, border: colors.border },
  tonal: { bg: colors.primaryContainer, fg: colors.primary, border: colors.primaryContainer },
  danger: { bg: colors.surface, fg: colors.danger, border: colors.border },
  text: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
} as const;

/** Pulsante a due tempi per le azioni distruttive senza dialoghi (funziona anche sul web). */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  variant = 'danger',
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  variant?: ButtonProps['variant'];
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <Button label={label} variant={variant} onPress={() => setArmed(true)} />;
  return (
    <Row>
      <Button
        label={confirmLabel}
        variant="primary"
        onPress={() => {
          setArmed(false);
          onConfirm();
        }}
      />
      <Button label="Annulla" variant="text" onPress={() => setArmed(false)} />
    </Row>
  );
}

export function Chip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipOn : styles.chipOff]}
    >
      <Text style={[styles.chipLabel, { color: selected ? colors.primary : colors.textSecondary }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  error,
  warning,
  hint,
  ...input
}: TextInputProps & {
  label: string;
  error?: string | undefined;
  warning?: string | undefined;
  hint?: string | undefined;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          error ? styles.inputError : null,
          input.multiline ? styles.multiline : null,
        ]}
        {...input}
      />
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : warning ? (
        <WarningText>{warning}</WarningText>
      ) : hint ? (
        <Body small muted>
          {hint}
        </Body>
      ) : null}
    </View>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.flex}>
        <Text style={styles.body}>{label}</Text>
        {hint ? (
          <Body small muted>
            {hint}
          </Body>
        ) : null}
      </View>
      <Toggle label={label} value={value} onChange={onChange} />
    </View>
  );
}

export function Avatar({
  text,
  selected,
  size = 40,
}: {
  text: string;
  selected?: boolean;
  size?: number;
}) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2 },
        { backgroundColor: selected ? colors.primary : '#E8F0FE' },
      ]}
    >
      <Text
        style={[
          styles.avatarText,
          { fontSize: Math.round(size * 0.35) },
          { color: selected ? colors.primaryText : colors.primary },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.empty}>
      <Heading>{title}</Heading>
      {body ? <Body muted>{body}</Body> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.background },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.screen,
    gap: spacing.gap,
  },
  screenContent: { padding: spacing.screen, gap: spacing.gap },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: font.title,
    color: colors.text,
    letterSpacing: -0.2,
  },
  heading: { fontFamily: fontFamily.semibold, fontSize: 18, color: colors.text },
  body: { fontFamily: fontFamily.regular, fontSize: font.body, color: colors.text, lineHeight: 22 },
  small: { fontSize: font.small, lineHeight: 18 },
  muted: { color: colors.textMuted },
  error: { fontFamily: fontFamily.medium, color: colors.danger },
  warning: { fontFamily: fontFamily.medium, color: colors.status.toCollect.fg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.card,
    gap: spacing.md,
  },
  cardOutline: { borderWidth: 1, borderColor: colors.border, borderRadius: 20 },
  pageHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
  },
  pageHeaderText: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 4 },
  pageTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  pageAside: { fontFamily: fontFamily.regular, fontSize: font.label, color: colors.textMuted },
  pageSubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    lineHeight: 20,
    color: colors.textMuted,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segment: { height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center' },
  segmentOn: { backgroundColor: colors.primaryContainer },
  segmentLabel: {
    fontFamily: fontFamily.medium,
    fontSize: font.label,
    color: colors.textSecondary,
  },
  segmentLabelOn: { fontFamily: fontFamily.semibold, color: colors.primary },
  iconButton: {
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    borderRadius: MIN_TOUCH / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: { backgroundColor: colors.primaryContainer },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: MIN_TOUCH,
    paddingHorizontal: 16,
    borderRadius: MIN_TOUCH / 2,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchFilled: { backgroundColor: colors.background, borderColor: colors.background },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    // Il bordo del contenitore segnala già il focus.
    outlineWidth: 0,
    fontFamily: fontFamily.regular,
    fontSize: font.label,
    color: colors.text,
  },
  stat: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.background,
    gap: 3,
  },
  statDense: { flexBasis: 120, paddingVertical: 10, paddingHorizontal: 12 },
  statValueDense: { fontSize: 17 },
  statWhite: { backgroundColor: colors.surface },
  statLabel: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  statValue: { fontFamily: fontFamily.bold, fontSize: 20, color: colors.text },
  toggle: {
    width: 44,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: 'center',
    alignItems: 'flex-start',
    backgroundColor: '#BDC1C6',
  },
  toggleOn: { backgroundColor: colors.primary, alignItems: 'flex-end' },
  toggleThumb: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  flex: { flex: 1 },
  button: {
    minHeight: MIN_TOUCH,
    borderRadius: radius.button,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: { minHeight: 42, paddingHorizontal: 16 },
  buttonLabelCompact: { fontSize: font.label },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonLabel: { fontFamily: fontFamily.semibold, fontSize: font.body },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  chip: {
    minHeight: 36,
    borderRadius: 18,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primaryContainer },
  chipOff: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipLabel: { fontFamily: fontFamily.medium, fontSize: font.label },
  field: { gap: 6 },
  label: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.textSecondary },
  input: {
    minHeight: MIN_TOUCH,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontFamily: fontFamily.regular,
    fontSize: font.body,
    color: colors.text,
  },
  inputError: { borderColor: colors.danger },
  multiline: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  avatar: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fontFamily.semibold, fontSize: font.label },
  empty: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
});

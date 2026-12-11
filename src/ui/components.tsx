import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { colors, font, fontFamily, MIN_TOUCH, radius, spacing } from './theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  if (!scroll) return <View style={styles.screen}>{children}</View>;
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.screenContent}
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

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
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
}

export function Button({ label, onPress, variant = 'primary', disabled, busy, icon }: ButtonProps) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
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
          <Text style={[styles.buttonLabel, { color: v.fg }]}>{label}</Text>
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
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.surface}
      />
    </View>
  );
}

export function Avatar({ text, selected }: { text: string; selected?: boolean }) {
  return (
    <View style={[styles.avatar, { backgroundColor: selected ? colors.primary : '#E8F0FE' }]}>
      <Text style={[styles.avatarText, { color: selected ? colors.primaryText : colors.primary }]}>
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
  heading: { fontFamily: fontFamily.semibold, fontSize: font.heading, color: colors.text },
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
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  buttonLabel: { fontFamily: fontFamily.semibold, fontSize: font.body },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  chip: {
    minHeight: 36,
    borderRadius: radius.chip,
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: fontFamily.semibold, fontSize: font.label },
  empty: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
});

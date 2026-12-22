/**
 * Guscio di navigazione dei mockup (`Main`, `HomeTelefono`): menu laterale da 240 px su tablet in
 * orizzontale, barra in basso a 5 voci con pulsante "+" su schermi stretti (RF-HOM-01 CA6–CA7).
 */
import { MaterialIcons } from '@expo/vector-icons';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { exportBackupToFile } from '../../application/backupActions';
import { refreshDriveAccount, saveBackupToDrive } from '../../application/driveBackup';
import { daysSince } from '../../domain/backup';
import { formatLocalDateShort, instantToLocalDate } from '../../domain/time';
import { it } from '../../i18n/it';
import {
  colors,
  font,
  fontFamily,
  MIN_TOUCH,
  radius,
  SIDEBAR_WIDTH,
  spacing,
} from '../../ui/theme';
import { healthTone, useBackupStatus, useDrive } from '../backup/BackupCard';
import { AppLogo } from '../shared/AppLogo';
import { useLayout } from '../shared/useLayout';
import { usePersonTerm } from '../shared/usePersonTerm';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface NavItem {
  href: Href;
  match: string;
  label: string;
  icon: IconName;
}

const NAV: NavItem[] = [
  { href: '/', match: '/', label: it.nav.home, icon: 'home' },
  { href: '/calendar', match: '/calendar', label: it.nav.calendar, icon: 'calendar-today' },
  { href: '/patients', match: '/patients', label: it.nav.patients, icon: 'people-outline' },
  { href: '/treatments', match: '/treatments', label: it.nav.treatments, icon: 'medical-services' },
  { href: '/reports', match: '/reports', label: it.nav.reports, icon: 'insert-chart-outlined' },
];

const SETTINGS: NavItem = {
  href: '/settings',
  match: '/settings',
  label: it.nav.settings,
  icon: 'settings',
};

function isActive(pathname: string, item: NavItem): boolean {
  return item.match === '/'
    ? pathname === '/'
    : pathname === item.match || pathname.startsWith(`${item.match}/`);
}

function SideItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      onPress={() => router.navigate(item.href)}
      style={[styles.sideItem, active && styles.sideItemActive]}
    >
      <MaterialIcons
        name={item.icon}
        size={20}
        color={active ? colors.primary : colors.textSecondary}
      />
      <Text style={[styles.sideLabel, active && styles.sideLabelActive]}>{item.label}</Text>
    </Pressable>
  );
}

/**
 * Stato del backup in fondo al menu (mockup): data dell'ultimo e "Scarica backup", oppure
 * "Salva su Drive" se l'account Google è collegato (C-12: sempre un tocco dell'utente).
 */
function BackupBox() {
  const status = useBackupStatus();
  const tone = healthTone(status.health);
  const drive = useDrive();
  const toDrive = drive.status === 'connected';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void refreshDriveAccount();
  }, []);
  function run() {
    setBusy(true);
    setError(null);
    const done = toDrive
      ? saveBackupToDrive().then((r) => {
          if (!r.ok) setError(it.backup.drive.errors[r.code]);
        })
      : exportBackupToFile().then(() => {});
    void done.catch(() => setError(it.backup.drive.errors.generic)).finally(() => setBusy(false));
  }
  return (
    <View style={[styles.backupBox, status.health !== 'ok' && { backgroundColor: tone.bg }]}>
      <Text style={styles.backupLabel}>{it.home.backupLast}</Text>
      <Text style={[styles.backupValue, status.health !== 'ok' && { color: tone.fg }]}>
        {status.lastAt
          ? it.home.backupDays(
              formatLocalDateShort(instantToLocalDate(status.lastAt)),
              daysSince(status.lastAt, new Date()),
            )
          : it.home.backupNever}
      </Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={run} hitSlop={6}>
        <Text style={styles.backupLink}>
          {busy ? it.backup.downloading : toDrive ? it.home.backupToDrive : it.home.backupNow}
        </Text>
      </Pressable>
      {error ? <Text style={[styles.backupLabel, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

function Sidebar({ pathname, nav }: { pathname: string; nav: NavItem[] }) {
  return (
    <View style={styles.sidebar} accessibilityRole="menu" accessibilityLabel={it.nav.menu}>
      <View style={styles.brand}>
        <AppLogo size={40} />
        <Text style={styles.brandText}>{it.app.name}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          router.navigate({ pathname: '/calendar', params: { new: String(Date.now()) } })
        }
        style={({ pressed }) => [styles.newButton, pressed && styles.pressed]}
      >
        <MaterialIcons name="add" size={20} color={colors.primary} />
        <Text style={styles.newButtonText}>{it.nav.newAppointment}</Text>
      </Pressable>
      {nav.map((item) => (
        <SideItem key={item.match} item={item} pathname={pathname} />
      ))}
      <View style={styles.flex} />
      <BackupBox />
      <SideItem item={SETTINGS} pathname={pathname} />
    </View>
  );
}

function BottomBar({ pathname, nav }: { pathname: string; nav: NavItem[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 6) }]}
      accessibilityRole="tablist"
    >
      {nav.map((item) => {
        const active = isActive(pathname, item);
        return (
          <Pressable
            key={item.match}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.label}
            onPress={() => router.navigate(item.href)}
            style={styles.tab}
          >
            <View style={[styles.tabPill, active && styles.tabPillActive]}>
              <MaterialIcons
                name={item.icon}
                size={22}
                color={active ? colors.primary : colors.textSecondary}
              />
            </View>
            <Text style={[styles.tabLabel, active && styles.sideLabelActive]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { wide } = useLayout();
  const term = usePersonTerm();
  const nav = NAV.map((item) =>
    item.match === '/patients' ? { ...item, label: term.plural } : item,
  );
  // Un solo albero per le due disposizioni: ruotando il tablet la schermata resta montata e non si
  // perde quello che si sta compilando.
  return (
    <View style={wide ? styles.wideRoot : styles.narrowRoot}>
      {wide ? <Sidebar pathname={pathname} nav={nav} /> : null}
      <View style={styles.content}>{children}</View>
      {wide ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={it.nav.newAppointment}
          onPress={() =>
            router.navigate({ pathname: '/calendar', params: { new: String(Date.now()) } })
          }
          style={styles.fab}
        >
          <MaterialIcons name="add" size={28} color={colors.primary} />
        </Pressable>
      )}
      {wide ? null : <BottomBar pathname={pathname} nav={nav} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wideRoot: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  narrowRoot: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1 },
  sidebar: {
    width: SIDEBAR_WIDTH,
    paddingVertical: 20,
    paddingHorizontal: 16,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: '#E1E7F0',
    gap: 6,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
  backupBox: {
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.background,
    gap: 2,
  },
  backupLabel: { fontFamily: fontFamily.regular, fontSize: 12, color: colors.textMuted },
  backupValue: { fontFamily: fontFamily.semibold, fontSize: 14, color: colors.text },
  backupLink: {
    marginTop: 4,
    fontFamily: fontFamily.semibold,
    fontSize: 13,
    color: colors.primary,
  },
  brandText: { fontFamily: fontFamily.bold, fontSize: 20, color: colors.text },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: colors.primaryContainer,
  },
  newButtonText: { fontFamily: fontFamily.semibold, fontSize: font.label, color: colors.primary },
  pressed: { opacity: 0.85 },
  sideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: radius.button,
  },
  sideItemActive: { backgroundColor: colors.primaryContainer },
  sideLabel: { fontFamily: fontFamily.medium, fontSize: font.label, color: colors.textSecondary },
  sideLabelActive: { fontFamily: fontFamily.semibold, color: colors.primary },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 6,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: MIN_TOUCH },
  tabPill: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: { backgroundColor: colors.primaryContainer },
  tabLabel: { fontFamily: fontFamily.medium, fontSize: 11, color: colors.textSecondary },
  fab: {
    position: 'absolute',
    right: spacing.md,
    bottom: 84,
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#3C4043',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    zIndex: 10,
  },
});

import type { ReactNode } from 'react';

import { appContext } from '../../application/runtime';
import { isOnboardingDone } from '../../application/settings';
import { useDbQuery } from '../shared/useDbQuery';
import { OnboardingScreen } from './OnboardingScreen';

/** Mostra il primo avvio guidato finché non è completato, poi l'app. */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const done = useDbQuery(['setting'], () => isOnboardingDone(appContext()), []);
  return done ? <>{children}</> : <OnboardingScreen />;
}

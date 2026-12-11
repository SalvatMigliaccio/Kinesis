import { appContext } from '../../application/runtime';
import { getPersonTerm } from '../../application/settings';
import { personTermLabels } from '../../i18n/it';
import { useDbQuery } from './useDbQuery';

/** Etichette "Pazienti / Clienti / Assistiti" scelte nel profilo (RF-IMP-09 CA2). */
export function usePersonTerm() {
  const term = useDbQuery(['setting'], () => getPersonTerm(appContext()), []);
  return personTermLabels[term];
}

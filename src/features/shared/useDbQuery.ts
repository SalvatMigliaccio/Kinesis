import { useMemo } from 'react';
import { useStore } from 'zustand';

import type { TableName } from '../../application/context';
import { appContext, dataVersionStore } from '../../application/runtime';
import type { Db } from '../../data/types';

/**
 * Lettura sincrona dal database, ripetuta quando cambiano le tabelle indicate o le dipendenze.
 * Le letture di expo-sqlite sono sincrone e veloci sugli intervalli usati dalle schermate.
 */
export function useDbQuery<T>(
  tables: readonly TableName[],
  read: (db: Db) => T,
  deps: readonly (string | number | boolean | null | undefined)[],
): T {
  const versions = useStore(dataVersionStore, (v) => tables.map((t) => v[t]).join('.'));
  // Chiave stabile delle dipendenze: la lista di useMemo deve essere un array letterale.
  const depKey = deps.map((d) => String(d)).join('\u0000');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `read` cambia a ogni render ma dipende solo da `deps`
  return useMemo(() => read(appContext().db), [versions, depKey]);
}

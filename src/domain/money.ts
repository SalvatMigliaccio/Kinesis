/**
 * Importi in centesimi di euro (RNF-INT-05): mai numeri a virgola mobile nei calcoli.
 */

export type Cents = number;

/**
 * `4550` → `"45,50 €"`, `123450` → `"1.234,50 €"` (formato italiano, RNF-USA-05).
 * Formattazione manuale: `Intl` in italiano non raggruppa le migliaia sotto 10.000 e il supporto
 * di `useGrouping: 'always'` su Hermes non è garantito.
 */
export function formatEuro(cents: Cents): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const euros = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${euros},${String(abs % 100).padStart(2, '0')}\u00a0€`;
}

/**
 * Interpreta un importo scritto dall'utente: `45`, `45,5`, `45,50`, `1.234,50`, `1234.5`, `€ 12`.
 * Restituisce i centesimi, oppure `null` se il testo non è un importo valido (al massimo 2 decimali,
 * non negativo).
 */
export function parseEuro(input: string): Cents | null {
  const s = input.replace(/€/g, '').replace(/\s/g, '');
  if (s === '') return null;
  let normalized: string;
  if (s.includes(',')) {
    // Formato italiano: punti come separatori delle migliaia, virgola decimale.
    if (!/^\d{1,3}(\.\d{3})*(,\d{0,2})?$|^\d+(,\d{0,2})?$/.test(s)) return null;
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" senza virgola: separatore delle migliaia.
    normalized = s.replace(/\./g, '');
  } else {
    if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
    normalized = s;
  }
  const [intPart = '0', decPart = ''] = normalized.split('.');
  const cents = Number(intPart) * 100 + Number(decPart.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Divide un totale in `n` parti intere il più possibile uguali; il resto va sull'ultima (RF-PIA-07). */
export function splitEvenly(total: Cents, n: number): Cents[] {
  if (!Number.isInteger(n) || n < 1) throw new Error('Numero di parti non valido');
  if (!Number.isSafeInteger(total) || total < 0) throw new Error('Totale non valido');
  const base = Math.floor(total / n);
  const parts = Array.from({ length: n }, () => base);
  parts[n - 1] = total - base * (n - 1);
  return parts;
}

export function sum(values: readonly Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}

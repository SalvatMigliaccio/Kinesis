/**
 * Ordinamento alfabetico italiano (accenti, maiuscole). Un solo `Intl.Collator` condiviso:
 * `localeCompare(b, 'it')` ricrea le regole a ogni confronto ed è molto più lento sugli elenchi
 * lunghi (resoconti ed export di un anno, RNF-PERF-04).
 */
const collator = new Intl.Collator('it');

export const compareItalian = (a: string, b: string): number => collator.compare(a, b);

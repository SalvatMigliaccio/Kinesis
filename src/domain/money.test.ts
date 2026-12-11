import * as fc from 'fast-check';

import { formatEuro, parseEuro, splitEvenly, sum } from './money';

describe('parseEuro', () => {
  it.each([
    ['45', 4500],
    ['45,5', 4550],
    ['45,50', 4550],
    ['1.234,50', 123450],
    ['1234,5', 123450],
    ['1.234', 123400],
    ['12.5', 1250],
    ['€ 12', 1200],
    [' 0,99 ', 99],
  ])('%s → %i', (input, cents) => {
    expect(parseEuro(input)).toBe(cents);
  });

  it.each(['', 'abc', '-5', '1,234', '12,345', '1.23.4', '4,5,6'])('rifiuta %s', (input) => {
    expect(parseEuro(input)).toBeNull();
  });
});

describe('formatEuro', () => {
  it('usa il formato italiano', () => {
    const plain = (cents: number) => formatEuro(cents).replace(/\u00a0/g, ' ');
    expect(plain(123450)).toBe('1.234,50 €');
    expect(plain(4550)).toBe('45,50 €');
    expect(plain(5)).toBe('0,05 €');
    expect(plain(123456789)).toBe('1.234.567,89 €');
    expect(plain(-2500)).toBe('-25,00 €');
  });
});

describe('splitEvenly', () => {
  it('mette il resto sull’ultima parte', () => {
    expect(splitEvenly(10000, 3)).toEqual([3333, 3333, 3334]);
  });

  it('la somma delle parti è sempre il totale', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 1, max: 24 }),
        (total, n) => {
          const parts = splitEvenly(total, n);
          return parts.length === n && sum(parts) === total && parts.every((p) => p >= 0);
        },
      ),
    );
  });
});

import {
  buildSearchKey,
  checkTaxCode,
  displayName,
  formatPhone,
  hasErrors,
  initials,
  isValidEmail,
  matchesSearch,
  normalizePhone,
  normalizeText,
  validatePatient,
} from './patients';

describe('ricerca', () => {
  const key = buildSearchKey({
    firstName: 'Nicolò',
    lastName: 'Rossi',
    phoneE164: '+393331234567',
    taxCode: 'RSSNCL80A01F839X',
  });

  it('normalizza accenti e maiuscole', () => {
    expect(normalizeText('  Nicolò   D’Amico ')).toBe('nicolo d amico');
  });

  it('trova con parole in qualsiasi ordine, accenti, telefono e codice fiscale', () => {
    expect(matchesSearch(key, 'nicolo')).toBe(true);
    expect(matchesSearch(key, 'Mario Ros')).toBe(false);
    expect(matchesSearch(key, 'Nic Ros')).toBe(true);
    expect(matchesSearch(key, 'ross nicol')).toBe(true);
    expect(matchesSearch(key, '333123')).toBe(true);
    expect(matchesSearch(key, 'rssncl')).toBe(true);
  });

  it('nome visualizzato e iniziali', () => {
    expect(displayName({ firstName: 'Marco', lastName: 'Esposito' })).toBe('Esposito Marco');
    expect(initials({ firstName: 'Marco', lastName: 'Esposito' })).toBe('ME');
  });
});

describe('codice fiscale', () => {
  it.each([
    ['RSSMRA80A01H501U', 'ok'],
    ['rssmra80a01h501u', 'ok'],
    ['RSSMRA80A01H501A', 'checksum'],
    ['RSSMRA80A01H50', 'format'],
    ['', 'empty'],
  ])('%s → %s', (cf, result) => {
    expect(checkTaxCode(cf)).toBe(result);
  });

  it('accetta l’omocodia (cifre sostituite da lettere) se il controllo torna', () => {
    // RSSMRA80A01H501U con l'ultima cifra omocodica (1 → M): il carattere di controllo cambia.
    expect(checkTaxCode('RSSMRA80A01H50MM')).toBe('ok');
    expect(checkTaxCode('RSSMRA80A01H50MF')).toBe('checksum');
  });
});

describe('telefono ed email', () => {
  it.each([
    ['333 000 1234', '+393330001234'],
    ['+39 333-000-1234', '+393330001234'],
    ['0039 333 0001234', '+393330001234'],
    ['+41 79 123 45 67', '+41791234567'],
    ['', null],
    ['12', undefined],
    ['abc', undefined],
  ])('%s → %s', (raw, e164) => {
    expect(normalizePhone(raw)).toBe(e164);
  });

  it('formatta i numeri italiani', () => {
    expect(formatPhone('+393330001234')).toBe('+39 333 000 1234');
  });

  it('email', () => {
    expect(isValidEmail('marco@email.it')).toBe(true);
    expect(isValidEmail('')).toBe(true);
    expect(isValidEmail('marco@')).toBe(false);
  });
});

describe('validatePatient', () => {
  it('nome e cognome obbligatori; telefono non valido è un errore', () => {
    const v = validatePatient({ firstName: ' ', lastName: '', phone: '12' });
    expect(v.errors).toEqual({
      firstName: 'first_name_required',
      lastName: 'last_name_required',
      phone: 'phone_invalid',
    });
    expect(hasErrors(v)).toBe(true);
  });

  it('codice fiscale ed email sbagliati sono solo avvisi', () => {
    const v = validatePatient({
      firstName: 'Mario',
      lastName: 'Rossi',
      taxCode: 'RSSMRA80A01H501A',
      email: 'x@',
    });
    expect(hasErrors(v)).toBe(false);
    expect(v.warnings).toEqual({ taxCode: 'tax_code_checksum', email: 'email_invalid' });
  });
});

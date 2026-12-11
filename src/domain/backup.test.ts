import { backupFileName, backupHealth, daysSince } from './backup';

describe('stato del backup', () => {
  const now = new Date('2026-12-11T12:00:00Z');
  it('verde, giallo, rosso e mai', () => {
    expect(backupHealth(null, now)).toBe('never');
    expect(backupHealth('2026-12-08T12:00:00Z', now)).toBe('ok');
    expect(backupHealth('2026-12-01T12:00:00Z', now)).toBe('due');
    expect(backupHealth('2026-11-20T12:00:00Z', now)).toBe('overdue');
    expect(backupHealth('2026-12-10T12:00:00Z', now, 1)).toBe('due');
  });

  it('giorni trascorsi e nome del file', () => {
    expect(daysSince('2026-12-08T13:00:00Z', now)).toBe(2);
    expect(backupFileName(new Date(2026, 11, 11, 9, 5))).toBe(
      'kinesis-backup-2026-12-11-0905.kbak',
    );
  });
});

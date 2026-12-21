import { longItalianDate, reminderDays, reminderText, whatsappLink } from './reminders';
import { addDays } from './time';

describe('promemoria WhatsApp', () => {
  it('testo in italiano con giorno, data e ora locali', () => {
    expect(longItalianDate('2026-11-24')).toBe('martedì 24 novembre');
    // 09:30 UTC del 24 novembre = 10:30 in Italia.
    expect(reminderText(' Mario ', '2026-11-24T09:30:00Z')).toBe(
      "Buongiorno Mario, le ricordo l'appuntamento di martedì 24 novembre alle 10:30. Se non riesce a venire mi avvisi, grazie! A presto.",
    );
  });

  it('link wa.me con testo codificato, niente link senza numero', () => {
    expect(whatsappLink('+39 333 000 1234', 'Ciao è ok')).toBe(
      'https://wa.me/393330001234?text=Ciao%20%C3%A8%20ok',
    );
    expect(whatsappLink(null, 'x')).toBeNull();
    expect(whatsappLink('+393330001234')).toBe('https://wa.me/393330001234');
  });

  it('giorni dei promemoria con il fine settimana nascosto', () => {
    const weekend = [0, 6];
    // Mercoledì 23/12/2026 → giovedì.
    expect(reminderDays('2026-12-23', weekend, addDays)).toEqual(['2026-12-24']);
    // Giovedì → venerdì e lunedì (sabato e domenica nascosti).
    expect(reminderDays('2026-12-24', weekend, addDays)).toEqual(['2026-12-25', '2026-12-28']);
    // Venerdì → lunedì.
    expect(reminderDays('2026-12-25', weekend, addDays)).toEqual(['2026-12-28']);
    // Nessun giorno nascosto: solo domani.
    expect(reminderDays('2026-12-25', [], addDays)).toEqual(['2026-12-26']);
  });
});

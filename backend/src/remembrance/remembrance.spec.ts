import { isAnniversary } from './remembrance.service.js';

describe('isAnniversary', () => {
  it('is the same day and month, from a year on', () => {
    expect(isAnniversary('2025-12-14', '2026-12-14')).toBe(true);
    expect(isAnniversary('2025-12-14', '2025-12-14')).toBe(false);
    expect(isAnniversary('2025-12-14', '2026-12-15')).toBe(false);
    expect(isAnniversary('1990-03-01', '2026-03-01')).toBe(true);
  });

  it('remembers 29 February on 28 February in other years', () => {
    expect(isAnniversary('2024-02-29', '2025-02-28')).toBe(true);
    expect(isAnniversary('2024-02-29', '2028-02-28')).toBe(false);
    expect(isAnniversary('2024-02-29', '2028-02-29')).toBe(true);
  });
});

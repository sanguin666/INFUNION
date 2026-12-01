import { describe, expect, it } from 'vitest';
import { siteLabel, telUrl } from './contact';

describe('telUrl', () => {
  it('dials the digits of a number written with spaces', () => {
    expect(telUrl('641 47 80 27')).toBe('tel:641478027');
  });

  it('keeps the + of an international number', () => {
    expect(telUrl('+34 (963) 00-00-00')).toBe('tel:+34963000000');
  });
});

describe('siteLabel', () => {
  it('shows a website the way people say it', () => {
    expect(siteLabel('https://meditaenvalencia.org')).toBe('meditaenvalencia.org');
    expect(siteLabel('http://www.example.org/')).toBe('example.org');
    expect(siteLabel('https://example.org/es/inicio')).toBe('example.org/es/inicio');
  });
});

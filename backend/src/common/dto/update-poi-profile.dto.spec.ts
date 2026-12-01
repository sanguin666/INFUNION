import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdatePoiProfileDto } from './update-poi-profile.dto.js';

const check = (body: object) => {
  const dto = plainToInstance(UpdatePoiProfileDto, body);
  return { dto, errors: validateSync(dto).map((e) => e.property) };
};

// The community's phone and website (Seb, 1 Dec 2026).
describe('UpdatePoiProfileDto', () => {
  it('puts https:// in front of a website typed without it', () => {
    const { dto, errors } = check({ website: ' meditaenvalencia.org ' });
    expect(errors).toEqual([]);
    expect(dto.website).toBe('https://meditaenvalencia.org');
  });

  it('keeps a website that already has its scheme', () => {
    expect(check({ website: 'http://example.org/path' }).dto.website).toBe('http://example.org/path');
  });

  it('turns blank phone and website into null, which clears them', () => {
    const { dto, errors } = check({ phone: '  ', website: '' });
    expect(errors).toEqual([]);
    expect(dto.phone).toBeNull();
    expect(dto.website).toBeNull();
  });

  it('accepts a phone as people write it', () => {
    expect(check({ phone: '641 47 80 27' }).errors).toEqual([]);
    expect(check({ phone: '+34 (963) 00-00-00' }).errors).toEqual([]);
  });

  it('refuses what is not a phone or a web address', () => {
    expect(check({ phone: 'call us' }).errors).toEqual(['phone']);
    expect(check({ website: 'not a site' }).errors).toEqual(['website']);
  });
});

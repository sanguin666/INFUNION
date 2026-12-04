import sharp from 'sharp';
import { buildManifest, renderIcon, shortName, webAppOrigin } from './web-app-identity.js';
import { PoiTheme } from '../common/enums/poi-theme.enum.js';

describe('web app identity', () => {
  it('only accepts https origins, or localhost', () => {
    expect(webAppOrigin('https://web.infunion.app/some/path')).toBe('https://web.infunion.app');
    expect(webAppOrigin('http://localhost:8081')).toBe('http://localhost:8081');
    expect(webAppOrigin('http://evil.example')).toBeNull();
    expect(webAppOrigin('javascript:alert(1)')).toBeNull();
    expect(webAppOrigin(undefined)).toBeNull();
  });

  it('keeps short names whole and cuts long ones at a word', () => {
    expect(shortName('KMC Valencia')).toBe('KMC Valencia');
    expect(shortName('Casa del Mar Norte')).toBe('Casa del Mar');
    expect(shortName('Supercalifragilistic')).toBe('Supercalifra');
  });

  it('builds a manifest that opens on the community', () => {
    const m = buildManifest(
      { id: 'abc', name: 'KMC Valencia', theme: PoiTheme.PURPLE, description: 'Meditation' },
      'https://web.infunion.app',
      'https://api.infunion.app',
    );
    expect(m.start_url).toBe('https://web.infunion.app/?community=abc');
    expect(m.id).toBe(m.start_url);
    expect(m.scope).toBe('https://web.infunion.app/');
    expect(m.icons[0].src).toBe('https://api.infunion.app/pois/abc/app-icon/192.png');
    expect(m.icons[2].purpose).toBe('maskable');
  });

  it('draws initials without a logo and fits a logo when there is one', async () => {
    const plain = await renderIcon({ name: 'Crecer Juntos', theme: PoiTheme.PURPLE }, null, 192, false);
    expect((await sharp(plain).metadata()).width).toBe(192);
    const logo = await sharp({ create: { width: 300, height: 100, channels: 3, background: '#ff0000' } }).png().toBuffer();
    const icon = await renderIcon({ name: 'X', theme: PoiTheme.OCEAN }, logo, 512, true);
    const meta = await sharp(icon).metadata();
    expect([meta.width, meta.height]).toEqual([512, 512]);
    const broken = await renderIcon({ name: 'X', theme: PoiTheme.OCEAN }, Buffer.from('not an image'), 180, false);
    expect((await sharp(broken).metadata()).width).toBe(180);
  });
});

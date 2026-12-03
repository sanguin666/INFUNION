import sharp from 'sharp';
import { ACCENTS, esc, initials } from '../community-site/site-render.js';
import type { Poi } from './entities/poi.entity.js';

/**
 * Each community's own home-screen icon and name for the installable web
 * app (#374, Seb's backlog 1 Dec 2026). web.infunion.app is one site, so
 * by default every installed copy said "infunion" with infunion's icon.
 * When the app opens on a community it points the page at this manifest,
 * so "Install the app" (Android) and "Add to Home Screen" (iPhone) put
 * the community's own logo and name on the phone, and the installed app
 * opens straight on that community.
 */

export const ICON_SIZES = [180, 192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number];

/**
 * The web app's own address, as the page sent it. Only https addresses
 * (and localhost while developing) are accepted; the browser itself
 * refuses a start address on another site than the page, so a wrong one
 * can only break the install, never send anyone elsewhere.
 */
export function webAppOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const local = url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (url.protocol !== 'https:' && !local) return null;
  return url.origin;
}

/** A home-screen label: phones show about 12 characters under an icon. */
export function shortName(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length <= 12) return clean;
  // Whole words up to 12 characters ("Casa del Mar Norte" -> "Casa del
  // Mar") read better than a cut word, when they say enough.
  const words = clean.split(' ');
  let out = '';
  for (const word of words) {
    const next = out ? `${out} ${word}` : word;
    if (next.length > 12) break;
    out = next;
  }
  return out.length >= 4 ? out : clean.slice(0, 12);
}

export function accentOf(poi: Pick<Poi, 'theme'>): string {
  return (ACCENTS[poi.theme] ?? ACCENTS.purple).primary;
}

export function buildManifest(poi: Pick<Poi, 'id' | 'name' | 'theme' | 'description'>, origin: string, apiBase: string) {
  const icon = (size: IconSize, purpose: 'any' | 'maskable') => ({
    src: `${apiBase}/pois/${poi.id}/app-icon/${size}${purpose === 'maskable' ? '-maskable' : ''}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  });
  return {
    // Its own id, so several communities can each be installed once.
    id: `${origin}/?community=${poi.id}`,
    name: poi.name,
    short_name: shortName(poi.name),
    description: (poi.description ?? '').slice(0, 300) || undefined,
    start_url: `${origin}/?community=${poi.id}`,
    scope: `${origin}/`,
    display: 'standalone',
    orientation: 'portrait',
    background_color: accentOf(poi),
    theme_color: '#F6F5F9',
    icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')],
  };
}

/**
 * The icon: the community's logo centred on white, or its initials on its
 * colour when it has none (as in the app's header). A maskable icon keeps
 * everything inside the middle 80 %, since Android may cut it to a circle.
 */
export async function renderIcon(
  poi: Pick<Poi, 'name' | 'theme'>,
  logo: Buffer | null,
  size: number,
  maskable: boolean,
): Promise<Buffer> {
  const accent = accentOf(poi);
  if (logo) {
    try {
      const inner = Math.round(size * (maskable ? 0.62 : 0.8));
      const resized = await sharp(logo, { failOn: 'none' })
        .resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .png()
        .toBuffer();
      return await sharp({ create: { width: size, height: size, channels: 4, background: '#FFFFFF' } })
        .composite([{ input: resized, gravity: 'centre' }])
        .png()
        .toBuffer();
    } catch {
      // An image sharp can't read: fall back to the initials.
    }
  }
  const text = initials(poi.name) || poi.name.charAt(0).toUpperCase() || '·';
  const fontSize = Math.round(size * (text.length > 2 ? 0.3 : 0.38) * (maskable ? 0.85 : 1));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${accent}"/><text x="50%" y="50%" dy="0.35em" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" font-weight="700" fill="#ffffff" text-anchor="middle">${esc(text)}</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

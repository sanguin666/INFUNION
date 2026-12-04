import { Platform } from 'react-native';
import { extractPoiToken } from '../qr';

/**
 * The community a link asked the web app to open (Seb, 4 Dec 2026).
 *
 * Until the phone apps are on the App Store and Google Play, a community's
 * website and the landing send people to `web.infunion.app/?token=<code>`,
 * the same code its QR flyer carries. The app opens that community as if
 * the code had been scanned.
 *
 * Read once at start-up, then taken off the address so that a reload, or
 * the link saved to the home screen, doesn't open it again over wherever
 * the person has gone since. Does nothing on a phone build.
 */
let pending: string | null = readOnce();

function readOnce(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const { search } = window.location;
  if (!search) return null;
  const params = new URLSearchParams(search);
  // The dashboard's phone frame has its own address (`?preview=`).
  if (params.has('preview')) return null;
  const raw = params.get('token');
  if (raw === null) return null;
  // Same check as a scanned code: something that looks like one of ours.
  const token = extractPoiToken(raw);
  params.delete('token');
  const rest = params.toString();
  try {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  } catch {
    // An address that can't be rewritten only means a reload opens it again.
  }
  return token;
}

/** The linked community's code, handed out once. */
export function takeLinkToken(): string | null {
  const token = pending;
  pending = null;
  return token;
}

/** Whether a link is still waiting to be opened, without taking it. */
export function hasLinkToken(): boolean {
  return pending !== null;
}

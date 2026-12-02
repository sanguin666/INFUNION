import { Platform } from 'react-native';
import { apiGet } from '../api/client';

/**
 * Notifications in the installed web app (PWA, Seb, 2 Dec 2026): Chrome,
 * Edge and Firefox in any browser, and on an iPhone (iOS 16.4+) once the
 * app is on the home screen. The browser's push subscription becomes this
 * device's push token, `WebPush[...]`, which the backend keeps next to the
 * phones' Expo tokens and sends to the same way.
 *
 * The service worker (public/sw.js) shows each notification and, on a
 * tap, opens the app or hands it the target. It only runs in the
 * production build, so nothing here works in development.
 */

export type WebPermission = 'granted' | 'undetermined' | 'denied' | 'unsupported';

type Target = { poiId: string; screen: string; id: string };

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

function inPreview(): boolean {
  return new URLSearchParams(window.location.search).has('preview');
}

/** Whether this browser can receive notifications now. */
export const webPushSupported =
  isWeb &&
  !__DEV__ &&
  !inPreview() &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

/**
 * An iPhone in a Safari tab: notifications only come once the app is on
 * the home screen, so the app says that instead.
 */
export const webPushNeedsInstall =
  isWeb && !webPushSupported && /iPhone|iPad|iPod/.test(navigator.userAgent);

/**
 * Brave turns web push off for every site until the person switches on
 * "Use Google services for push messaging" (brave://settings/privacy), and
 * then answers a subscription with "push service error" (Seb, 2 Dec 2026).
 */
export const onBrave = isWeb && !!(navigator as Navigator & { brave?: unknown }).brave;

export function webPermissionState(): WebPermission {
  if (!webPushSupported) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return Notification.permission === 'denied' ? 'denied' : 'undetermined';
}

/**
 * Browsers only ask from a tap (Safari refuses otherwise, Chrome hides the
 * question): at start-up the app doesn't ask, the Notifications screen's
 * "Turn on" button does.
 */
export async function askWebPermission(): Promise<WebPermission> {
  if (!webPushSupported) return 'unsupported';
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  if (activation && !activation.isActive) return webPermissionState();
  await Notification.requestPermission();
  return webPermissionState();
}

function keyBytes(base64url: string): Uint8Array {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function base64url(text: string): string {
  // The subscription is plain ASCII JSON.
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** This browser's push token, subscribing it first if needed. */
export async function webPushToken(): Promise<string> {
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const { publicKey } = await apiGet<{ publicKey: string }>('/devices/web-push-key');
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey) as BufferSource,
    });
  }
  const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  return `WebPush[${base64url(JSON.stringify({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }))}]`;
}

function asTarget(value: unknown): Target | null {
  const data = value as Partial<Target> | null;
  if (!data?.poiId || !data.screen || !data.id) return null;
  return { poiId: data.poiId, screen: data.screen, id: data.id };
}

/**
 * Taps on notifications: the one that opened the app (`?push=` in the
 * address, set by the service worker) and those arriving while it is open
 * (a message from the service worker).
 */
export function onWebNotificationTapped(callback: (target: Target) => void): () => void {
  if (!webPushSupported) return () => undefined;
  const params = new URLSearchParams(window.location.search);
  const launched = params.get('push');
  if (launched) {
    try {
      const target = asTarget(JSON.parse(launched));
      if (target) setTimeout(() => callback(target), 0);
    } catch {
      // Not ours.
    }
    params.delete('push');
    const rest = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
  }
  const listener = (event: MessageEvent) => {
    if ((event.data as { type?: string } | null)?.type !== 'push-tap') return;
    const target = asTarget((event.data as { target?: unknown }).target);
    if (target) callback(target);
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}

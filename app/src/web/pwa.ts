import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * The browser version of the app as an installable app (PWA, Seb, 1 Dec
 * 2026): people can put it on their home screen without going through a
 * store. The manifest, icons and service worker live in `app/public/`
 * and are copied as they are into the web build; this file registers the
 * service worker and drives the "Install the app" row in More.
 *
 * Everything here does nothing on a phone build.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

let deferredPrompt: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Inside the dashboard's phone frame (`?preview=`) nothing is installed. */
function inPreview(): boolean {
  return new URLSearchParams(window.location.search).has('preview');
}

/** Opened from the home screen rather than in a browser tab. */
export function isStandalone(): boolean {
  if (!isWeb) return false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** iPhone or iPad, where only Safari's Share menu can install. */
export function isIos(): boolean {
  if (!isWeb) return false;
  const ua = window.navigator.userAgent;
  // iPadOS reports itself as a Mac, but a Mac has no touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/**
 * Called once at start-up. Registers the service worker that keeps the
 * app's screens on the phone, so it opens without a connection, and
 * keeps the browser's install offer for the "Install the app" button.
 */
export function installPwa(): void {
  if (!isWeb || inPreview()) return;

  window.addEventListener('beforeinstallprompt', (event) => {
    // Hold the browser's own banner back: the More tab offers it instead.
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });

  // Not in development: a cached bundle would hide the code being edited.
  if (!__DEV__ && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // The app works the same without it, only not offline.
      });
    });
  }
}

/**
 * Whether to show "Install the app", and how: with the browser's own
 * install window when it offered one (Chrome, Edge, Samsung Internet on
 * Android), otherwise with the steps to follow (Safari on iPhone).
 */
export function usePwaInstall() {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((v) => v + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const available = isWeb && !inPreview() && !installed && !isStandalone();
  return {
    available,
    canPrompt: deferredPrompt !== null,
    ios: isIos(),
    async prompt(): Promise<boolean> {
      const event = deferredPrompt;
      if (!event) return false;
      deferredPrompt = null;
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') installed = true;
      notify();
      return outcome === 'accepted';
    },
  };
}

/**
 * The colour of the phone's status bar in the installed app: the page's
 * own background, so the bar melts into the screen the way it does in
 * the Android app.
 */
export function setThemeColor(color: string): void {
  if (!isWeb || typeof document === 'undefined') return;
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', color);
}

/**
 * The community the installed app was made for (#374): its home-screen
 * icon opens `/?community=<id>`. Read once at start-up, then taken out
 * of the address so a reload or a shared link doesn't keep forcing it.
 */
let startCommunity: string | null | undefined;
export function takeStartCommunity(): string | null {
  if (startCommunity !== undefined) {
    const value = startCommunity;
    startCommunity = null;
    return value;
  }
  startCommunity = null;
  if (!isWeb || inPreview()) return null;
  const params = new URLSearchParams(window.location.search);
  const id = params.get('community');
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  params.delete('community');
  const rest = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
  return id;
}

const DEFAULT_IDENTITY = {
  manifest: '/manifest.webmanifest',
  icon: '/icons/apple-touch-icon.png',
  title: 'infunion',
};

function setHead(selector: string, create: () => HTMLElement, attribute: string, value: string): void {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
}

/**
 * Puts the community open on screen on the home-screen icon and name
 * (#374): "Install the app" on Android and "Add to Home Screen" on iPhone
 * then install that community, with its logo, opening straight on it.
 * Null (outside a community) goes back to infunion's own.
 */
export function setHomeScreenIdentity(poi: { id: string; name: string } | null, apiBaseUrl: string): void {
  if (!isWeb || typeof document === 'undefined' || inPreview()) return;
  const api = apiBaseUrl.replace(/\/$/, '');
  const identity = poi
    ? {
        manifest: `${api}/pois/${poi.id}/web-manifest?origin=${encodeURIComponent(window.location.origin)}`,
        icon: `${api}/pois/${poi.id}/app-icon/180.png`,
        title: poi.name,
      }
    : DEFAULT_IDENTITY;
  const link = (rel: string) => () => {
    const element = document.createElement('link');
    element.setAttribute('rel', rel);
    return element;
  };
  setHead('link[rel="manifest"]', link('manifest'), 'href', identity.manifest);
  setHead('link[rel="apple-touch-icon"]', link('apple-touch-icon'), 'href', identity.icon);
  setHead(
    'meta[name="apple-mobile-web-app-title"]',
    () => {
      const meta = document.createElement('meta');
      meta.setAttribute('name', 'apple-mobile-web-app-title');
      return meta;
    },
    'content',
    identity.title,
  );
}

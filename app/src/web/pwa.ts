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

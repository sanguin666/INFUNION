import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import {
  followFromPhone,
  registerPushToken,
  removePushToken,
  reportPushProblem,
  unfollowFromPhone,
} from '../api/notifications';
import { setDeviceToken } from '../api/client';

/**
 * Push notifications on this phone: asking permission, handing the
 * phone's Expo push token to the backend, and forgetting it on sign out.
 *
 * Only real phones take part. The web build (the admin's live preview,
 * the browser version) has no push, and every function here quietly does
 * nothing there.
 */

export type PushTarget = {
  poiId: string;
  screen: 'announcement' | 'request' | 'event' | 'livestream' | 'readings' | 'messages';
  id: string;
};

export type PermissionState = 'granted' | 'undetermined' | 'denied' | 'unsupported';

const supported = Platform.OS !== 'web';
// Whether this build can receive notifications at all (not the web one).
export const pushSupported = supported;

// A notification arriving while the app is open still shows as a banner:
// otherwise someone looking at the home page would never see it.
if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// The token this phone registered, remembered so signing out can hand it
// back to the backend.
let registeredToken: string | null = null;
// Set when notifications are allowed but this phone could not register,
// so the Notifications screen can say so rather than show switches that
// lead nowhere (Seb, 1 Dec 2026).
let lastFailure: string | null = null;

/** Allowed, but this phone could not sign up for notifications. */
export function registrationFailed(): boolean {
  return lastFailure !== null;
}

/** Whether this phone handed its token to the backend since the app started. */
export function isRegistered(): boolean {
  return registeredToken !== null;
}

export async function getPermissionState(): Promise<PermissionState> {
  if (!supported) return 'unsupported';
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return 'granted';
  return canAskAgain ? 'undetermined' : 'denied';
}

/**
 * Asks the phone for permission if it hasn't been refused for good, then
 * registers. Returns whether notifications can now arrive. When Android
 * no longer asks, the only way back is the phone's own settings; the
 * Notifications screen offers that.
 */
export async function enablePush(language: string): Promise<PermissionState> {
  if (!supported) return 'unsupported';
  if (Platform.OS === 'android') {
    // Android 8+ needs a channel before it shows anything, and 13+ only
    // shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'infunion',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  let state = await getPermissionState();
  if (state === 'undetermined') {
    const { status } = await Notifications.requestPermissionsAsync();
    state = status === 'granted' ? 'granted' : await getPermissionState();
  }
  if (state === 'granted') await registerThisPhone(language);
  return state;
}

/** Registers again without asking: every launch, and on a language change. */
export async function refreshPush(language: string): Promise<void> {
  if ((await getPermissionState()) === 'granted') await registerThisPhone(language);
}

export async function disablePushForSignOut(): Promise<void> {
  const token = registeredToken;
  registeredToken = null;
  if (token) await removePushToken(token).catch(() => undefined);
  setDeviceToken(null);
}

/**
 * Without an account (Seb, 9 Nov 2026): this phone follows a community,
 * registering first when notifications are allowed but it hasn't yet.
 * False when the phone can't receive them.
 */
export async function followAsGuest(poiId: string, language: string): Promise<boolean> {
  if (!supported) return false;
  if (!registeredToken) {
    if ((await getPermissionState()) !== 'granted') return false;
    await registerThisPhone(language);
  }
  if (!registeredToken) return false;
  await followFromPhone(poiId);
  return true;
}

export async function unfollowAsGuest(poiId: string): Promise<void> {
  if (registeredToken) await unfollowFromPhone(poiId);
}

export function openPhoneSettings(): void {
  void Linking.openSettings();
}

async function registerThisPhone(language: string): Promise<void> {
  let step = 'token';
  try {
    const projectId =
      (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ??
      Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    step = 'save';
    setDeviceToken(token);
    await registerPushToken(token, language, Intl.DateTimeFormat().resolvedOptions().timeZone, projectId);
    registeredToken = token;
    lastFailure = null;
  } catch (error) {
    // No Firebase setup in this build, Google Play services missing, no
    // network: the app works the same, just without notifications. It
    // used to fail in silence; now the backend hears why, for Technical
    // health, and the Notifications screen offers to try again.
    const reason = `${Platform.OS} ${step}: ${error instanceof Error ? error.message : String(error)}`;
    console.warn('Push registration failed', reason);
    const first = lastFailure !== reason;
    lastFailure = reason;
    if (first) void reportPushProblem(reason.slice(0, 300)).catch(() => undefined);
  }
}

/** What a tapped notification asks to open, if it is one of ours. */
export function targetOf(response: Notifications.NotificationResponse | null): PushTarget | null {
  const data = response?.notification.request.content.data as Partial<PushTarget> | undefined;
  if (!data?.poiId || !data.screen || !data.id) return null;
  return { poiId: data.poiId, screen: data.screen, id: data.id };
}

/**
 * Calls back with each notification tapped, including the one that
 * launched the app from closed. Returns the unsubscribe.
 */
export function onNotificationTapped(callback: (target: PushTarget) => void): () => void {
  if (!supported) return () => undefined;
  let handled: string | null = null;
  const handle = (response: Notifications.NotificationResponse | null) => {
    const target = targetOf(response);
    const key = response?.notification.request.identifier ?? null;
    // The launching tap can arrive through both routes below.
    if (!target || key === handled) return;
    handled = key;
    callback(target);
  };
  void Notifications.getLastNotificationResponseAsync().then(handle);
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}

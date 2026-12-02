/**
 * A browser's web push subscription kept as a push token (PWA, Seb,
 * 2 Dec 2026), next to the phones' Expo tokens in push_tokens:
 * `WebPush[<base64url of { endpoint, keys }>]`. The same token is what the
 * web app sends as X-Push-Token when used without an account.
 */
export interface WebSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export const EXPO_TOKEN = /^Expo(nent)?PushToken\[[^\]]+\]$/;
export const WEB_TOKEN = /^WebPush\[[A-Za-z0-9_-]+\]$/;
// A subscription is a few hundred characters; leave room, but not much.
export const MAX_TOKEN_LENGTH = 2000;

// Only browsers' own push services: the API never posts to any other
// address a client hands it.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];

function knownPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

export function isWebToken(token: string): boolean {
  return WEB_TOKEN.test(token);
}

export function isPushToken(token: string): boolean {
  return token.length <= MAX_TOKEN_LENGTH && (EXPO_TOKEN.test(token) || WEB_TOKEN.test(token));
}

/** The subscription inside a web token, or null when it isn't a usable one. */
export function readWebToken(token: string): WebSubscription | null {
  if (!isWebToken(token)) return null;
  try {
    const value = JSON.parse(Buffer.from(token.slice(8, -1), 'base64url').toString('utf8')) as WebSubscription;
    if (typeof value?.endpoint !== 'string' || !knownPushService(value.endpoint)) return null;
    if (typeof value.keys?.p256dh !== 'string' || typeof value.keys?.auth !== 'string') return null;
    return { endpoint: value.endpoint, keys: { p256dh: value.keys.p256dh, auth: value.keys.auth } };
  } catch {
    return null;
  }
}

export function webToken(subscription: WebSubscription): string {
  return `WebPush[${Buffer.from(JSON.stringify(subscription), 'utf8').toString('base64url')}]`;
}

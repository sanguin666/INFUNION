import { describe, expect, it } from 'vitest';
import { isPushToken, isWebToken, readWebToken, webToken } from './web-push-token.js';

describe('web push tokens', () => {
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc',
    keys: { p256dh: 'BKey', auth: 'secret' },
  };

  it('round-trips a browser subscription', () => {
    const token = webToken(subscription);
    expect(isWebToken(token)).toBe(true);
    expect(isPushToken(token)).toBe(true);
    expect(readWebToken(token)).toEqual(subscription);
  });

  it('keeps accepting Expo tokens and refuses anything else', () => {
    expect(isPushToken('ExponentPushToken[xyz]')).toBe(true);
    expect(isPushToken('hello')).toBe(false);
    expect(isPushToken(`WebPush[${'a'.repeat(3000)}]`)).toBe(false);
  });

  it('accepts Apple and Mozilla push services, refuses other hosts', () => {
    expect(readWebToken(webToken({ ...subscription, endpoint: 'https://web.push.apple.com/QW' }))).not.toBeNull();
    expect(readWebToken(webToken({ ...subscription, endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/x' }))).not.toBeNull();
    expect(readWebToken(webToken({ ...subscription, endpoint: 'https://internal.example/x' }))).toBeNull();
  });

  it('refuses a subscription that is not https or lacks keys', () => {
    expect(readWebToken(webToken({ ...subscription, endpoint: 'http://evil.example/x' }))).toBeNull();
    expect(readWebToken(`WebPush[${Buffer.from('{"endpoint":"https://x"}').toString('base64url')}]`)).toBeNull();
    expect(readWebToken('WebPush[!!]')).toBeNull();
  });
});

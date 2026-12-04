import { describe, expect, it } from 'vitest';
import { STORE_APPS_LIVE, WEB_APP_URL, joinUrl } from './site-render.js';

describe('joinUrl', () => {
  it('opens the web app on the community until the store apps are out', () => {
    // When the apps are published, STORE_APPS_LIVE turns true (see BACKLOG.md)
    // and this case goes with it.
    expect(STORE_APPS_LIVE).toBe(false);
    expect(joinUrl('DEMO-STMARYS')).toBe(`${WEB_APP_URL}/?token=DEMO-STMARYS`);
  });

  it('escapes the code', () => {
    expect(joinUrl('a b&c')).toContain('?token=a%20b%26c');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));

// The module reads the address once when it loads, so each case loads it
// afresh over its own window.
async function load(href: string) {
  const url = new URL(href);
  const replaceState = vi.fn();
  vi.stubGlobal('window', {
    location: { search: url.search, pathname: url.pathname, hash: url.hash },
    history: { state: null, replaceState },
  });
  vi.resetModules();
  return { ...(await import('./linkToken')), replaceState };
}

afterEach(() => vi.unstubAllGlobals());

describe('link token', () => {
  it('hands out the community code once and takes it off the address', async () => {
    const link = await load('https://web.infunion.app/?token=DEMO-STMARYS');
    expect(link.hasLinkToken()).toBe(true);
    expect(link.takeLinkToken()).toBe('DEMO-STMARYS');
    expect(link.takeLinkToken()).toBeNull();
    expect(link.replaceState).toHaveBeenCalledWith(null, '', '/');
  });

  it('keeps the rest of the address', async () => {
    const link = await load('https://web.infunion.app/?utm=site&token=DEMO-STMARYS#x');
    expect(link.takeLinkToken()).toBe('DEMO-STMARYS');
    expect(link.replaceState).toHaveBeenCalledWith(null, '', '/?utm=site#x');
  });

  it('ignores an address without a code, or with something else in it', async () => {
    expect((await load('https://web.infunion.app/')).takeLinkToken()).toBeNull();
    expect((await load('https://web.infunion.app/?token=<script>')).takeLinkToken()).toBeNull();
  });

  it('leaves the dashboard preview alone', async () => {
    const link = await load('https://web.infunion.app/?preview=abc&token=DEMO-STMARYS');
    expect(link.takeLinkToken()).toBeNull();
    expect(link.replaceState).not.toHaveBeenCalled();
  });
});

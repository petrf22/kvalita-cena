import { describe, expect, it } from 'vitest';
import { buildTechInfo, describeClient } from './tech-info';

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const EDGE_WINDOWS = `${CHROME_WINDOWS} Edg/131.0.2903.70`;
const FIREFOX_LINUX = 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0';
const SAFARI_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const CHROME_ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

describe('describeClient', () => {
  it('prefers userAgentData and skips filler brands', () => {
    expect(
      describeClient({
        userAgent: CHROME_WINDOWS,
        userAgentData: {
          platform: 'Windows',
          brands: [
            { brand: 'Not_A Brand', version: '8' },
            { brand: 'Chromium', version: '131' },
            { brand: 'Google Chrome', version: '131' },
          ],
        },
      }),
    ).toBe('Windows · Chrome 131');
  });

  it('falls back to Chromium when no other brand is known', () => {
    expect(
      describeClient({
        userAgent: '',
        userAgentData: {
          platform: 'Linux',
          brands: [
            { brand: 'Not)A;Brand', version: '99' },
            { brand: 'Chromium', version: '131.0.6778.85' },
          ],
        },
      }),
    ).toBe('Linux · Chromium 131');
  });

  it.each([
    [CHROME_WINDOWS, 'Windows · Chrome 131'],
    [EDGE_WINDOWS, 'Windows · Edge 131'],
    [FIREFOX_LINUX, 'Linux · Firefox 133'],
    [SAFARI_MAC, 'macOS · Safari 17'],
    [SAFARI_IPHONE, 'iOS · Safari 17'],
    [CHROME_ANDROID, 'Android · Chrome 131'],
  ])('reads OS and major browser version from the user agent: %s', (userAgent, expected) => {
    expect(describeClient({ userAgent })).toBe(expected);
  });

  it('returns null when nothing is recognisable', () => {
    expect(describeClient({ userAgent: 'curl/8.5.0' })).toBeNull();
  });

  it('never exceeds the server limit', () => {
    const description = describeClient({
      userAgent: '',
      userAgentData: { platform: 'x'.repeat(80), brands: [] },
    });
    expect(description?.length).toBe(60);
  });
});

describe('buildTechInfo', () => {
  it('sends exactly the previewed fields and no platform', () => {
    expect(buildTechInfo('0.14.1', 'Windows · Chrome 131', 'cs')).toEqual({
      appVersion: '0.14.1',
      os: 'Windows · Chrome 131',
      locale: 'cs',
    });
  });
});

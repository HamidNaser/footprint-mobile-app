/**
 * Feature 042 (T052): the web base address comes from one config value (app.config.js
 * `extra.webBaseUrl`), and the privacy and terms pages are /privacy.html and /terms.html.
 */
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

const Constants = require('expo-constants').default;
const { getWebBaseUrl, privacyPolicyUrl, termsUrl, DEFAULT_WEB_BASE_URL } = require('../web.config');

describe('web.config', () => {
  afterEach(() => { Constants.expoConfig.extra = {}; });

  it('defaults to the address the app already used', () => {
    expect(getWebBaseUrl()).toBe('https://footprint.app');
    expect(DEFAULT_WEB_BASE_URL).toBe('https://footprint.app');
  });

  it('reads extra.webBaseUrl and drops a trailing slash', () => {
    Constants.expoConfig.extra = { webBaseUrl: 'https://web.example.com/' };
    expect(privacyPolicyUrl()).toBe('https://web.example.com/privacy.html');
    expect(termsUrl()).toBe('https://web.example.com/terms.html');
  });

  it('falls back to the default when the value is empty', () => {
    Constants.expoConfig.extra = { webBaseUrl: '' };
    expect(privacyPolicyUrl()).toBe('https://footprint.app/privacy.html');
  });
});

describe('app.config.js extra.webBaseUrl', () => {
  it('is set from FOOTPRINT_WEB_BASE_URL, with the current address as default', () => {
    const cfg = require('../../../app.config.js');
    delete process.env.FOOTPRINT_WEB_BASE_URL;
    expect(cfg({ config: { extra: { eas: { projectId: 'x' } } } }).extra).toEqual({
      eas: { projectId: 'x' }, webBaseUrl: 'https://footprint.app',
    });
    process.env.FOOTPRINT_WEB_BASE_URL = 'https://staging.example.com';
    expect(cfg({ config: {} }).extra.webBaseUrl).toBe('https://staging.example.com');
    delete process.env.FOOTPRINT_WEB_BASE_URL;
  });
});

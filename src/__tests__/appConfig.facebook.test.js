/**
 * 043 T015 -- `app.config.js` adds the Facebook return scheme `fb<id>` from the EAS variable
 * `FACEBOOK_APP_ID` (research R3). Fake id only; the real one is an EAS build setting.
 */
const path = require('path');

const APP_CONFIG_PATH = path.join(__dirname, '..', '..', 'app.config.js');
const appJson = require('../../app.json');

const evaluate = () => {
  jest.resetModules();
  // eslint-disable-next-line global-require, import/no-dynamic-require
  return require(APP_CONFIG_PATH)({ config: { ...appJson.expo } });
};

const ORIGINAL = process.env.FACEBOOK_APP_ID;
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.FACEBOOK_APP_ID;
  else process.env.FACEBOOK_APP_ID = ORIGINAL;
});

describe('app.config.js: Facebook return scheme (043 T015, R3)', () => {
  it('with FACEBOOK_APP_ID set, keeps footprint, adds fb<id>, and exposes the id in extra', () => {
    process.env.FACEBOOK_APP_ID = '1234567890';
    const result = evaluate();
    expect(result.scheme).toEqual(['footprint', 'fb1234567890']);
    expect(result.extra.facebookAppId).toBe('1234567890');
    expect(result.extra.webBaseUrl).toBeDefined();
  });

  it('with it unset, evaluates, adds no fb scheme and no id', () => {
    delete process.env.FACEBOOK_APP_ID;
    let result;
    expect(() => { result = evaluate(); }).not.toThrow();
    expect(result.scheme).toBe('footprint');
    expect(JSON.stringify(result.scheme)).not.toMatch(/fb/);
    expect(result.extra.facebookAppId).toBeUndefined();
  });

  it('treats a blank value as unset', () => {
    process.env.FACEBOOK_APP_ID = '   ';
    const result = evaluate();
    expect(result.scheme).toBe('footprint');
    expect(result.extra.facebookAppId).toBeUndefined();
  });
});

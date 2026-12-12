const FAKE_ID = 'fake-android-client-id.apps.googleusercontent.com';
const VAR = 'EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID';

const load = (os, value) => {
  if (value === undefined) delete process.env[VAR];
  else process.env[VAR] = value;
  let mod;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    mod = require('../oauth.config');
  });
  return mod;
};

describe('oauth.config', () => {
  const original = process.env[VAR];
  afterEach(() => {
    if (original === undefined) delete process.env[VAR];
    else process.env[VAR] = original;
    jest.dontMock('react-native');
  });

  describe('android', () => {
    it('is configured when the variable holds a client id', () => {
      const m = load('android', FAKE_ID);
      expect(m.isGoogleOAuthConfigured()).toBe(true);
      expect(m.getGoogleClientId()).toBe(FAKE_ID);
      expect(m.googleAuthConfig.androidClientId).toBe(FAKE_ID);
    });

    it.each([
      ['unset', undefined],
      ['empty', ''],
      ['a YOUR_ placeholder', 'YOUR_ANDROID_CLIENT_ID.apps.googleusercontent.com'],
    ])('is not configured when the variable is %s', (_name, value) => {
      const m = load('android', value);
      expect(m.isGoogleOAuthConfigured()).toBe(false);
    });

    it('keeps a defined (never undefined) id for the Google hook when unset', () => {
      const m = load('android', undefined);
      expect(typeof m.googleAuthConfig.androidClientId).toBe('string');
    });
  });

  describe('iphone and web are unchanged', () => {
    it('ios uses its own id and is configured whatever the android variable says', () => {
      const m = load('ios', undefined);
      expect(m.isGoogleOAuthConfigured()).toBe(true);
      expect(m.getGoogleClientId()).toBe(m.googleAuthConfig.iosClientId);
      expect(m.googleAuthConfig.iosClientId).toMatch(/^895398829822-gujuid48t7d2lsadve1c427f7adekjac\./);
    });

    it('web uses its own id and is configured', () => {
      const m = load('web', undefined);
      expect(m.isGoogleOAuthConfigured()).toBe(true);
      expect(m.getGoogleClientId()).toBe(m.googleAuthConfig.webClientId);
    });

    it('expo-go id is unchanged', () => {
      const m = load('windows', FAKE_ID);
      expect(m.getGoogleClientId()).toBe(m.googleAuthConfig.expoClientId);
      expect(m.googleAuthConfig.expoClientId).toMatch(/^895398829822-ne770421bk555q45mta1sg97cik90amv\./);
    });
  });
});

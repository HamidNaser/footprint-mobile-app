/**
 * @jest-environment jsdom
 */
// Feature 076 (FR-009): what the phone browser can and cannot do, answered when asked.
const web = require('../browserAbilities.web');
const native = require('../browserAbilities');

const ABILITIES = ['camera', 'library', 'files', 'microphone', 'location', 'storage', 'connection'];

function setEnv({ secure = true, mediaDevices = true, geolocation = true, online = true } = {}) {
  Object.defineProperty(window, 'isSecureContext', { value: secure, configurable: true });
  Object.defineProperty(navigator, 'mediaDevices', {
    value: mediaDevices ? { getUserMedia: jest.fn() } : undefined,
    configurable: true,
  });
  Object.defineProperty(navigator, 'geolocation', {
    value: geolocation ? { getCurrentPosition: jest.fn() } : undefined,
    configurable: true,
  });
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
}

describe('browserAbilities (web)', () => {
  beforeEach(() => {
    setEnv();
    window.localStorage.clear();
  });

  it('answers with the data-model shape for every ability', () => {
    for (const name of ABILITIES) {
      const answer = web.checkAbility(name);
      expect(answer.ability).toBe(name);
      expect(typeof answer.available).toBe('boolean');
      expect(typeof answer.message).toBe('string');
    }
  });

  it('says everything is available on a secure page with a full browser', () => {
    for (const name of ABILITIES) {
      const answer = web.checkAbility(name);
      expect(answer.available).toBe(true);
      expect(answer.message).toBe('');
    }
  });

  it('refuses camera and microphone on a page that is not secure', () => {
    setEnv({ secure: false });
    expect(web.checkAbility('camera')).toEqual({
      ability: 'camera',
      available: false,
      message:
        "Your browser can't use the camera here. You can choose a photo instead, or use the Aqrava app.",
    });
    expect(web.checkAbility('microphone')).toEqual({
      ability: 'microphone',
      available: false,
      message:
        "Your browser can't use the microphone here. You can type your memory instead, or use the Aqrava app.",
    });
  });

  it('refuses camera and microphone when the browser has no getUserMedia', () => {
    setEnv({ mediaDevices: false });
    expect(web.checkAbility('camera').available).toBe(false);
    expect(web.checkAbility('microphone').available).toBe(false);
  });

  it('refuses location when there is no geolocation', () => {
    setEnv({ geolocation: false });
    expect(web.checkAbility('location')).toEqual({
      ability: 'location',
      available: false,
      message:
        "Your browser can't find where you are here. You can type the place in instead, or use the Aqrava app.",
    });
  });

  it('refuses location on a page that is not secure', () => {
    setEnv({ secure: false });
    expect(web.checkAbility('location').available).toBe(false);
  });

  it('refuses storage when a test write to localStorage fails (private mode or full)', () => {
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    try {
      expect(web.checkAbility('storage')).toEqual({
        ability: 'storage',
        available: false,
        message:
          "Your browser can't keep things on this device right now. What you write may be lost when you close this page. Try a normal (not private) window, or use the Aqrava app.",
      });
    } finally {
      spy.mockRestore();
    }
  });

  it('leaves no test key behind after the storage check', () => {
    web.checkAbility('storage');
    expect(window.localStorage.length).toBe(0);
  });

  it('follows navigator.onLine for the connection', () => {
    setEnv({ online: false });
    const offline = web.checkAbility('connection');
    expect(offline).toMatchObject({ ability: 'connection', available: false });
    // Promises only what is true on the web: what is written stays in this browser's storage.
    expect(offline.message).toMatch(/^You're offline\./);
    expect(offline.message).toMatch(/only in this browser/);
    expect(offline.message).not.toMatch(/is sent|will be sent|sent when/i);
    setEnv({ online: true });
    expect(web.checkAbility('connection').available).toBe(true);
  });

  it('computes each time it is asked, never remembering', () => {
    setEnv({ secure: false });
    expect(web.checkAbility('camera').available).toBe(false);
    setEnv({ secure: true });
    expect(web.checkAbility('camera').available).toBe(true);
  });

  it('says how to allow a blocked permission and that the app carries on', () => {
    for (const name of ['camera', 'microphone', 'location']) {
      const answer = web.permissionDeniedMessage(name);
      expect(answer.ability).toBe(name);
      expect(answer.available).toBe(false);
      expect(answer.message).toMatch(/allow/i);
      expect(answer.message).toMatch(/carry on|without/i);
    }
  });

  it('gives an unknown ability a not-available answer rather than throwing', () => {
    const answer = web.checkAbility('teleport');
    expect(answer.available).toBe(false);
    expect(answer.message.length).toBeGreaterThan(0);
  });
});

describe('browserAbilities (native)', () => {
  it('answers available for every ability, installed apps unchanged (FR-014)', () => {
    for (const name of ABILITIES) {
      expect(native.checkAbility(name)).toEqual({ ability: name, available: true, message: '' });
    }
  });

  it('has no permission-denied wording to show (the phone asks in its own way)', () => {
    expect(native.permissionDeniedMessage('camera').message).toBe('');
  });
});

describe('file and import wording (076 T027)', () => {
  it('web says plain messages for an unreadable file and for importing a library', () => {
    expect(web.fileUnreadableMessage()).toMatch(/choose another/i);
    expect(web.importUnavailableMessage()).toMatch(/choose a photo instead/i);
  });
  it('native has the same functions and says nothing', () => {
    expect(native.fileUnreadableMessage()).toBe('');
    expect(native.importUnavailableMessage()).toBe('');
  });
});

describe('recorderPanelMessage (076 T029 fix)', () => {
  it('says to type instead in the browser, and nothing on the installed apps', () => {
    expect(require('../browserAbilities.web').recorderPanelMessage()).toMatch(/type your memory instead/i);
    expect(require('../browserAbilities').recorderPanelMessage()).toBe('');
  });
});

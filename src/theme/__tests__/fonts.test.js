/**
 * 073 T011: Caveat and Playfair Display, loaded with `expo-font` at app start (FR-011; US4).
 *
 * `journalLook.js`'s `JOURNAL_FONT_FAMILIES` hard-codes the two family names this module must
 * register the files under -- `Caveat` and `PlayfairDisplay` -- so `Font.loadAsync`'s key, not
 * the Google-Fonts export name (`Caveat_400Regular`), is what matters here. These tests assert
 * against those exact literals rather than importing `journalLook.js`'s constant, so a change to
 * either file that breaks the contract shows up as a failure in both places, never silently in
 * neither.
 *
 * Each test calls `jest.resetModules()` and re-requires `../fonts` so the module's own loaded/
 * failed state -- which only moves forward in the real app, from "not yet" to "loaded" or
 * "failed" -- starts fresh every time rather than leaking across tests in load order.
 */

const HANDWRITING_FAMILY = 'Caveat';
const ELEGANT_FAMILY = 'PlayfairDisplay';
const BOOKSERIF_FAMILY = 'SourceSerif4';
const DEFAULT_FAMILY = undefined; // journalLook.js's `default`: no fontFamily override.

// `fonts.js` warns to the console (in __DEV__, which jest runs under) on a deliberately simulated
// load failure below -- expected noise from a test that is proving the fallback works, not a
// real problem. Silenced here rather than left to print past every other suite's output.
let warnSpy;
beforeEach(() => {
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warnSpy.mockRestore();
});

/** Fresh `../fonts` plus a fresh, controllable `expo-font` mock underneath it. */
function freshFonts({ loadAsync } = {}) {
  jest.resetModules();
  jest.doMock('expo-font', () => ({
    loadAsync: loadAsync || jest.fn(async () => undefined),
  }));
  // eslint-disable-next-line global-require
  return require('../fonts');
}

describe('fontFamilyFor', () => {
  it('resolves default/serif/monospace to their system families regardless of load state', () => {
    const { fontFamilyFor } = freshFonts();
    expect(fontFamilyFor('default')).toBe(DEFAULT_FAMILY);
    expect(typeof fontFamilyFor('serif')).toBe('string');
    expect(typeof fontFamilyFor('monospace')).toBe('string');
  });

  it('before loadJournalFonts has run, handwriting and elegant fall back to the Default family', () => {
    const { fontFamilyFor } = freshFonts();
    expect(fontFamilyFor('handwriting')).toBe(DEFAULT_FAMILY);
    expect(fontFamilyFor('elegant')).toBe(DEFAULT_FAMILY);
  });

  it('once loadJournalFonts resolves, handwriting and elegant resolve to the bundled families', async () => {
    const { loadJournalFonts, fontFamilyFor } = freshFonts();
    await loadJournalFonts();
    expect(fontFamilyFor('handwriting')).toBe(HANDWRITING_FAMILY);
    expect(fontFamilyFor('elegant')).toBe(ELEGANT_FAMILY);
  });

  it('registers the font files under exactly the family names journalLook.js expects', async () => {
    const loadAsync = jest.fn(async () => undefined);
    const { loadJournalFonts } = freshFonts({ loadAsync });
    await loadJournalFonts();

    const registeredKeys = loadAsync.mock.calls.map((call) => Object.keys(call[0])).flat();
    expect(registeredKeys).toContain(HANDWRITING_FAMILY);
    expect(registeredKeys).toContain(ELEGANT_FAMILY);
    // Never under a Google-Fonts-style export name -- that would mismatch journalLook.js silently.
    expect(registeredKeys).not.toContain('Caveat_400Regular');
    expect(registeredKeys).not.toContain('PlayfairDisplay_400Regular');
  });

  it('after a mocked load failure, handwriting and elegant still fall back to the Default family', async () => {
    const loadAsync = jest.fn(async () => {
      throw new Error('simulated font load failure');
    });
    const { loadJournalFonts, fontFamilyFor } = freshFonts({ loadAsync });
    await loadJournalFonts();
    expect(fontFamilyFor('handwriting')).toBe(DEFAULT_FAMILY);
    expect(fontFamilyFor('elegant')).toBe(DEFAULT_FAMILY);
  });

  it('one font failing to load does not stop the other from loading', async () => {
    const loadAsync = jest.fn(async (map) => {
      if (Object.keys(map)[0] === HANDWRITING_FAMILY) {
        throw new Error('simulated Caveat failure');
      }
      return undefined;
    });
    const { loadJournalFonts, fontFamilyFor } = freshFonts({ loadAsync });
    await loadJournalFonts();
    expect(fontFamilyFor('handwriting')).toBe(DEFAULT_FAMILY);
    expect(fontFamilyFor('elegant')).toBe(ELEGANT_FAMILY);
  });

  it('never throws for a font id the phone does not offer, loaded or not', async () => {
    const { loadJournalFonts, fontFamilyFor } = freshFonts();
    expect(() => fontFamilyFor('nonsense')).not.toThrow();
    expect(fontFamilyFor('nonsense')).toBe(DEFAULT_FAMILY);
    await loadJournalFonts();
    expect(() => fontFamilyFor('nonsense')).not.toThrow();
    expect(fontFamilyFor('nonsense')).toBe(DEFAULT_FAMILY);
  });

  it('never throws for a garbage (non-string) font id', () => {
    const { fontFamilyFor } = freshFonts();
    expect(() => fontFamilyFor(null)).not.toThrow();
    expect(() => fontFamilyFor(undefined)).not.toThrow();
    expect(() => fontFamilyFor(42)).not.toThrow();
    expect(() => fontFamilyFor({})).not.toThrow();
    expect(fontFamilyFor(null)).toBe(DEFAULT_FAMILY);
  });
});

describe('108: bookserif (Source Serif 4)', () => {
  it('registers SourceSerif4_400Regular under the family name SourceSerif4', async () => {
    const loadAsync = jest.fn(async () => undefined);
    const { loadJournalFonts } = freshFonts({ loadAsync });
    await loadJournalFonts();
    const call = loadAsync.mock.calls.map((c) => c[0]).find((m) => Object.keys(m).includes(BOOKSERIF_FAMILY));
    expect(call).toBeDefined();
    expect(call[BOOKSERIF_FAMILY]).toBeTruthy();
    const keys = loadAsync.mock.calls.map((c) => Object.keys(c[0])).flat();
    expect(keys).not.toContain('SourceSerif4_400Regular');
  });

  it('is unavailable until loaded, then available and drawn in SourceSerif4', async () => {
    const { loadJournalFonts, isFontAvailable, fontFamilyFor } = freshFonts();
    expect(isFontAvailable('bookserif')).toBe(false);
    expect(fontFamilyFor('bookserif')).toBe(DEFAULT_FAMILY);
    await loadJournalFonts();
    expect(isFontAvailable('bookserif')).toBe(true);
    expect(fontFamilyFor('bookserif')).toBe(BOOKSERIF_FAMILY);
  });

  it('stays unavailable after a load failure, with the existing warning', async () => {
    const loadAsync = jest.fn(async () => {
      throw new Error('simulated font load failure');
    });
    const { loadJournalFonts, isFontAvailable } = freshFonts({ loadAsync });
    await loadJournalFonts();
    expect(isFontAvailable('bookserif')).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('bookserif could not be loaded'), expect.any(Error),
    );
  });

  it('bumps the fonts version when it lands, so useFontsReady re-renders', async () => {
    const loadAsync = jest.fn(async () => undefined);
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts({ loadAsync });
    const seen = [];
    addFontsLoadedListener((v) => seen.push(v));
    await loadJournalFonts();
    // One announcement per loadable font, derived from how many files were registered so adding
    // a font never breaks this. Book serif is one of them, so at least three.
    expect(loadAsync.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(seen.length).toBe(loadAsync.mock.calls.length);
  });

  it('useFontsReady re-renders a component when bookserif finishes loading', async () => {
    const loadAsync = jest.fn(async () => undefined);
    const { loadJournalFonts, useFontsReady, isFontAvailable } = freshFonts({ loadAsync });
    // eslint-disable-next-line global-require
    const TestRenderer = require('react-test-renderer');
    // eslint-disable-next-line global-require
    const ReactLib = require('react');
    const { act } = TestRenderer;
    const renders = [];
    function Probe() {
      const token = useFontsReady();
      renders.push({ token, bookserif: isFontAvailable('bookserif') });
      return null;
    }

    let tree;
    await act(async () => {
      tree = TestRenderer.create(ReactLib.createElement(Probe));
    });
    expect(renders[renders.length - 1].bookserif).toBe(false);
    const before = renders[renders.length - 1].token;

    await act(async () => {
      await loadJournalFonts();
    });

    const last = renders[renders.length - 1];
    expect(last.bookserif).toBe(true);
    expect(last.token).not.toBe(before);
    tree.unmount();
  });
});

describe('isFontAvailable', () => {
  it('reports true for default/serif/monospace, which need no files, before any load', () => {
    const { isFontAvailable } = freshFonts();
    expect(isFontAvailable('default')).toBe(true);
    expect(isFontAvailable('serif')).toBe(true);
    expect(isFontAvailable('monospace')).toBe(true);
  });

  it('reports false for handwriting/elegant before loadJournalFonts, true once it resolves', async () => {
    const { loadJournalFonts, isFontAvailable } = freshFonts();
    expect(isFontAvailable('handwriting')).toBe(false);
    expect(isFontAvailable('elegant')).toBe(false);
    await loadJournalFonts();
    expect(isFontAvailable('handwriting')).toBe(true);
    expect(isFontAvailable('elegant')).toBe(true);
  });

  it('never throws, and reports false, for an id the phone does not offer', () => {
    const { isFontAvailable } = freshFonts();
    expect(() => isFontAvailable('nonsense')).not.toThrow();
    expect(isFontAvailable('nonsense')).toBe(false);
  });
});

describe('loadJournalFonts', () => {
  it('never throws even when every font fails to load', async () => {
    const loadAsync = jest.fn(async () => {
      throw new Error('simulated failure');
    });
    const { loadJournalFonts } = freshFonts({ loadAsync });
    await expect(loadJournalFonts()).resolves.not.toThrow();
  });
});

// Final review, I2. `loaded` only ever moves forward, and until now nothing could hear it move:
// a screen that rendered while Caveat was still loading asked `isFontAvailable` once, got
// `false`, drew the Default family, and had no reason to ever ask again. Most of the time the
// Hub round trip that brings the look is slower than a local font file, so the look's own
// re-render picked the font up and the gap never showed -- but offline the look resolves from
// AsyncStorage in milliseconds, very likely before the font registers, and then Handwriting and
// Elegant are stuck drawing Default for the rest of the session (FR-011 inverted: the fallback
// is meant to be "until it loads", not "instead of loading").
describe('addFontsLoadedListener (I2)', () => {
  it('fires when a font finishes loading', async () => {
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts();
    const listener = jest.fn();
    addFontsLoadedListener(listener);

    await loadJournalFonts();

    expect(listener).toHaveBeenCalled();
  });

  it('hands over a value that changes, so a React state setter actually re-renders', async () => {
    const { loadJournalFonts, addFontsLoadedListener, fontsVersion } = freshFonts();
    const seen = [];
    addFontsLoadedListener((version) => seen.push(version));
    const before = fontsVersion();

    await loadJournalFonts();

    expect(seen.length).toBeGreaterThan(0);
    expect(seen[seen.length - 1]).not.toBe(before);
    expect(fontsVersion()).toBe(seen[seen.length - 1]);
  });

  it('does not fire for a font that failed -- nothing drawn would change', async () => {
    const loadAsync = jest.fn(async () => {
      throw new Error('simulated failure');
    });
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts({ loadAsync });
    const listener = jest.fn();
    addFontsLoadedListener(listener);

    await loadJournalFonts();

    expect(listener).not.toHaveBeenCalled();
  });

  it('is already-loaded-safe: a second load announces nothing, because nothing changed', async () => {
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts();
    await loadJournalFonts();
    const listener = jest.fn();
    addFontsLoadedListener(listener);

    await loadJournalFonts();

    expect(listener).not.toHaveBeenCalled();
  });

  it('a later failing load never un-loads a font that already registered', async () => {
    // The load state only moves forward, which is what `fontsVersion` and every cached style
    // built from it assume. A second call that fails -- the app is not expected to make one, but
    // `loadJournalFonts` documents itself as safe to call again -- used to write `false` back
    // over a font the platform can perfectly well draw, silently and with no notification.
    let failing = false;
    const loadAsync = jest.fn(async () => {
      if (failing) throw new Error('simulated later failure');
    });
    const { loadJournalFonts, isFontAvailable, fontsVersion } = freshFonts({ loadAsync });
    await loadJournalFonts();
    const afterSuccess = fontsVersion();

    failing = true;
    await loadJournalFonts();

    expect(isFontAvailable('handwriting')).toBe(true);
    expect(isFontAvailable('elegant')).toBe(true);
    expect(fontsVersion()).toBe(afterSuccess);
  });

  it('the unsubscribe function stops further notifications', async () => {
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts();
    const listener = jest.fn();
    addFontsLoadedListener(listener)();

    await loadJournalFonts();

    expect(listener).not.toHaveBeenCalled();
  });

  it('one listener throwing never stops another, and never escapes loadJournalFonts', async () => {
    const { loadJournalFonts, addFontsLoadedListener } = freshFonts();
    const good = jest.fn();
    addFontsLoadedListener(() => { throw new Error('boom'); });
    addFontsLoadedListener(good);

    await expect(loadJournalFonts()).resolves.toBeUndefined();

    expect(good).toHaveBeenCalled();
  });
});

describe('fonts.js import path', () => {
  it('imports Source Serif 4 from its single-weight entry, not the package root (which bundles all 16 weights)', () => {
    const fs = require('fs');
    const path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'fonts.js'), 'utf8');
    expect(src).toMatch(/from '@expo-google-fonts\/source-serif-4\/400Regular'/);
    expect(src).not.toMatch(/from '@expo-google-fonts\/source-serif-4'/);
  });
});

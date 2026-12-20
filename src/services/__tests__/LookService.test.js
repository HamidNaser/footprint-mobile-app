// 073 T007: LookService reads the account's journal look (journalType/backgroundId/font/
// textSize/textColour) from `GET /settings/appearance` via SettingsApi.getAppearance(), caches
// the last successful answer, and never blocks the Journal on a slow or failing network
// (FR-006). The save side -- `saveLook`, through `PUT /settings/appearance/look` -- was added
// in T013 and is covered by its own describe block at the end of this file.
//
// NOT the phone's own White/Dark theme -- that is SettingsService's `theme` (059,
// `@footprint/theme`), explicitly never sent to the server. This is the ACCOUNT's look, read
// from the server -- a separate concept, covered nowhere else.
//
// Same mocking discipline as the navigator's "look" suites: `jest.resetModules()` + `jest.doMock`
// + `require`, so each test gets a fresh in-memory cache while sharing (or not) a fake
// AsyncStorage backing store, to prove persistence survives a fresh module instance (an app
// restart) as well as a same-session failure.

const mockStore = {};
let mockGetAppearance;
let mockUpdateLook;

function load({ clearStore = true } = {}) {
  jest.resetModules();
  if (clearStore) {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  }
  mockGetAppearance = jest.fn();
  mockUpdateLook = jest.fn();

  jest.doMock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
      getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
      setItem: jest.fn(async (key, value) => {
        mockStore[key] = value;
      }),
      removeItem: jest.fn(async (key) => {
        delete mockStore[key];
      }),
    },
  }));
  jest.doMock('../../api/SettingsApi', () => ({
    SettingsApi: {
      getAppearance: (...args) => mockGetAppearance(...args),
      updateLook: (...args) => mockUpdateLook(...args),
    },
  }));

  // eslint-disable-next-line global-require
  return require('../LookService');
}

const LOOK = Object.freeze({
  journalType: 'classic',
  backgroundId: 'bg-sunrise',
  font: 'serif',
  textSize: 'large',
  textColour: '#112233',
});

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('DEFAULT_LOOK', () => {
  it('is every field null -- "use today\'s rendering defaults"', () => {
    const { DEFAULT_LOOK } = load();
    expect(DEFAULT_LOOK).toEqual({
      journalType: null,
      backgroundId: null,
      font: null,
      textSize: null,
      textColour: null,
    });
  });
});

describe('getLook: successful fetch', () => {
  it('fetches via SettingsApi.getAppearance and returns it as-is', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await expect(LookService.getLook()).resolves.toEqual(LOOK);
    expect(mockGetAppearance).toHaveBeenCalledTimes(1);
  });

  it('a null font/textSize/textColour (never chosen) passes through unchanged', async () => {
    const { LookService } = load();
    const neverChosen = { journalType: 'classic', backgroundId: 'bg-1', font: null, textSize: null, textColour: null };
    mockGetAppearance.mockResolvedValue(neverChosen);

    await expect(LookService.getLook()).resolves.toEqual(neverChosen);
  });
});

describe('getLook: offline or failure', () => {
  it('returns the last cached answer instead of throwing', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValueOnce({ ...LOOK });
    await LookService.getLook();

    mockGetAppearance.mockRejectedValueOnce(new Error('offline'));
    await expect(LookService.getLook()).resolves.toEqual(LOOK);
  });

  it('with no cache at all, returns the documented default rather than throwing', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockRejectedValue(new Error('offline'));

    await expect(LookService.getLook()).resolves.toEqual(DEFAULT_LOOK);
  });

  it('a rejected promise never propagates out of getLook', async () => {
    const { LookService } = load();
    mockGetAppearance.mockRejectedValue(new Error('network down'));

    await expect(LookService.getLook()).resolves.toBeDefined();
  });
});

describe('cache persists across calls', () => {
  it('a successful fetch is persisted, and read back on the very next call even if the fetch then fails', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValueOnce({ ...LOOK });
    const first = await LookService.getLook();

    mockGetAppearance.mockRejectedValue(new Error('offline'));
    const second = await LookService.getLook();

    expect(second).toEqual(first);
  });

  it('survives a fresh module instance (e.g. an app restart) via the persisted store, not just memory', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();

    // A brand-new in-memory instance, same backing AsyncStorage store, with the network down --
    // nothing proves this came from storage except that it has no other way to know it.
    const { LookService: afterRestart } = load({ clearStore: false });
    mockGetAppearance.mockRejectedValue(new Error('offline'));

    await expect(afterRestart.getLook()).resolves.toEqual(LOOK);
  });
});

describe('getCachedLook', () => {
  it('returns the documented default when nothing has ever been fetched or stored', async () => {
    const { LookService, DEFAULT_LOOK } = load();

    await expect(LookService.getCachedLook()).resolves.toEqual(DEFAULT_LOOK);
    expect(mockGetAppearance).not.toHaveBeenCalled();
  });

  it('never calls the network', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    mockGetAppearance.mockClear();

    await LookService.getCachedLook();

    expect(mockGetAppearance).not.toHaveBeenCalled();
  });
});

describe('getCachedLookSync', () => {
  it('is the documented default before any load has happened', () => {
    const { LookService, DEFAULT_LOOK } = load();

    expect(LookService.getCachedLookSync()).toEqual(DEFAULT_LOOK);
  });

  it('is the resolved value immediately after a successful getLook, with no further await needed', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await LookService.getLook();

    expect(LookService.getCachedLookSync()).toEqual(LOOK);
  });
});

// 073 T010 fix round 1 (C2): `getCachedLookSync()` on its own is a one-shot read -- a screen or
// card that reads it once at render time never finds out a fetch resolved after that render.
// `addListener` is what lets `JournalScreen`/`JournalEntryCard` (via `useAccountLook`) react to
// the look changing instead of being stuck with whatever was cached (often still `DEFAULT_LOOK`)
// at first paint -- and, looking ahead, to a future save (T013) the same way.
describe('addListener', () => {
  it('is called with the new look once a fetch resolves', async () => {
    const { LookService } = load();
    const listener = jest.fn();
    LookService.addListener(listener);
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await LookService.getLook();

    expect(listener).toHaveBeenCalledWith(LOOK);
  });

  it('the unsubscribe function stops further notifications', async () => {
    const { LookService } = load();
    const listener = jest.fn();
    const unsubscribe = LookService.addListener(listener);
    unsubscribe();

    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();

    expect(listener).not.toHaveBeenCalled();
  });

  it('a failed fetch that falls back to an already-held cache does not fire a spurious notification', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValueOnce({ ...LOOK });
    await LookService.getLook();

    const listener = jest.fn();
    LookService.addListener(listener);
    mockGetAppearance.mockRejectedValueOnce(new Error('offline'));
    await LookService.getLook();

    expect(listener).not.toHaveBeenCalled();
  });

  it('one listener throwing never stops another from being notified, and never escapes getLook', async () => {
    const { LookService } = load();
    const bad = jest.fn(() => { throw new Error('boom'); });
    const good = jest.fn();
    LookService.addListener(bad);
    LookService.addListener(good);
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await expect(LookService.getLook()).resolves.toEqual(LOOK);

    expect(good).toHaveBeenCalledWith(LOOK);
  });
});

// 073 T013: the save side. `PUT /settings/appearance/look` through `SettingsApi.updateLook`,
// with the server's own answer becoming the look every open screen draws -- and nothing
// cached, persisted or announced when the server did not accept the write (FR-010, FR-013).
describe('saveLook', () => {
  it('sends the whole look through SettingsApi.updateLook and answers with the saved five', async () => {
    const { LookService } = load();
    mockUpdateLook.mockResolvedValue({ ...LOOK });

    await expect(LookService.saveLook({ ...LOOK })).resolves.toEqual(LOOK);

    expect(mockUpdateLook).toHaveBeenCalledTimes(1);
    expect(mockUpdateLook).toHaveBeenCalledWith(LOOK);
  });

  it('caches the SERVER\'s answer, not what was sent, so a normalised field is what gets drawn', async () => {
    const { LookService } = load();
    mockUpdateLook.mockResolvedValue({ ...LOOK, textColour: null });

    await LookService.saveLook({ ...LOOK });

    expect(LookService.getCachedLookSync()).toEqual({ ...LOOK, textColour: null });
  });

  it('tells every listener, so open screens repaint without refetching', async () => {
    const { LookService } = load();
    const listener = jest.fn();
    LookService.addListener(listener);
    mockUpdateLook.mockResolvedValue({ ...LOOK });

    await LookService.saveLook({ ...LOOK });

    expect(listener).toHaveBeenCalledWith(LOOK);
  });

  it('persists it, so the next session opens on the saved look', async () => {
    const { LookService } = load();
    mockUpdateLook.mockResolvedValue({ ...LOOK });
    await LookService.saveLook({ ...LOOK });

    // A fresh module instance (an app restart) sharing the same backing store.
    const restarted = load({ clearStore: false });
    await expect(restarted.LookService.getCachedLook()).resolves.toEqual(LOOK);
  });

  it('throws when the server refuses, and changes nothing anywhere (FR-010, FR-013)', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    const listener = jest.fn();
    LookService.addListener(listener);
    const refused = Object.assign(new Error('textColour must be #RRGGBB or null.'), {
      status: 400,
      data: { reason: 'invalid_value' },
    });
    mockUpdateLook.mockRejectedValue(refused);

    await expect(LookService.saveLook({ ...LOOK })).rejects.toBe(refused);

    expect(LookService.getCachedLookSync()).toEqual(DEFAULT_LOOK);
    expect(listener).not.toHaveBeenCalled();
    expect(Object.keys(mockStore)).toHaveLength(0);
  });

  it('leaves an earlier look untouched when a later save is refused', async () => {
    const { LookService } = load();
    mockUpdateLook.mockResolvedValueOnce({ ...LOOK });
    await LookService.saveLook({ ...LOOK });

    mockUpdateLook.mockRejectedValueOnce(Object.assign(new Error('No internet connection'), { code: 'OFFLINE' }));
    await expect(LookService.saveLook({ ...LOOK, font: 'elegant' })).rejects.toThrow('No internet connection');

    expect(LookService.getCachedLookSync()).toEqual(LOOK);
  });
});

// 073 T013 fix round 1 (C1): `getLook()` never rejects -- a server error resolves with
// DEFAULT_LOOK, which is indistinguishable from an account that never chose anything. For a
// screen that WRITES the look back that difference is the difference between saving defaults
// over nothing and saving defaults over somebody's real choices, so it has to be askable.
describe('hasLook', () => {
  it('is false before anything has been read', () => {
    const { LookService } = load();
    expect(LookService.hasLook()).toBe(false);
  });

  it('is true once a fetch has succeeded', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();

    expect(LookService.hasLook()).toBe(true);
  });

  it('stays FALSE when the fetch failed and there is nothing cached -- the whole point', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockRejectedValue(new Error('500'));

    await expect(LookService.getLook()).resolves.toEqual(DEFAULT_LOOK);
    expect(LookService.hasLook()).toBe(false);
  });

  it('is true for an account that genuinely has nothing saved, which is NOT the same thing', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    // The server answered; the answer happens to be all nulls.
    mockGetAppearance.mockResolvedValue({ ...DEFAULT_LOOK });

    await LookService.getLook();

    expect(LookService.hasLook()).toBe(true);
  });

  it('is true when a failed fetch fell back on last session\'s persisted look', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();

    const restarted = load({ clearStore: false });
    expect(restarted.LookService.hasLook()).toBe(false);
    mockGetAppearance.mockRejectedValue(new Error('offline'));
    await restarted.LookService.getLook();

    expect(restarted.LookService.hasLook()).toBe(true);
  });

  it('is true after a successful save', async () => {
    const { LookService } = load();
    mockUpdateLook.mockResolvedValue({ ...LOOK });

    await LookService.saveLook({ ...LOOK });

    expect(LookService.hasLook()).toBe(true);
  });
});

// Final review, C1. The service is a module singleton holding one unkeyed cache (`_memoryCache`
// plus the single AsyncStorage key `@footprint/journal_look`), and the bundle is not reloaded
// between accounts -- so without a way to empty it, the second person to sign in on a phone reads
// the first person's journal look, and a Save made before their own read lands writes the first
// person's look onto THEIR account. `clear()` is that way; `SyncBootstrap` calls it from both
// wipes (`src/sync/__tests__/lookCacheWipe.test.js` holds the wiring).
describe('clear', () => {
  it('empties the in-memory cache: hasLook goes false and the sync read is the default again', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    expect(LookService.hasLook()).toBe(true);

    await LookService.clear();

    expect(LookService.hasLook()).toBe(false);
    expect(LookService.getCachedLookSync()).toEqual(DEFAULT_LOOK);
  });

  it('removes the persisted copy, so the next read cannot resurrect it', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    expect(Object.keys(mockStore)).toContain('@footprint/journal_look');

    await LookService.clear();

    expect(Object.keys(mockStore)).not.toContain('@footprint/journal_look');
    // The read that would have found it: network down, nothing in memory, nothing on disk.
    mockGetAppearance.mockRejectedValue(new Error('offline'));
    await expect(LookService.getCachedLook()).resolves.toEqual(DEFAULT_LOOK);
    expect(LookService.hasLook()).toBe(false);
  });

  it('tells every listener, so a screen already drawing the previous look repaints to the default', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    const listener = jest.fn();
    LookService.addListener(listener);

    await LookService.clear();

    expect(listener).toHaveBeenCalledWith(DEFAULT_LOOK);
  });

  it('keeps the subscriptions themselves, so the next account\'s fetch still reaches open screens', async () => {
    const { LookService } = load();
    const listener = jest.fn();
    LookService.addListener(listener);

    await LookService.clear();
    listener.mockClear();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();

    expect(listener).toHaveBeenCalledWith(LOOK);
  });

  it('never throws, even when the storage removal fails -- a sign-out must not be stoppable', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    // eslint-disable-next-line global-require
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    AsyncStorage.removeItem.mockRejectedValueOnce(new Error('storage is busy'));

    await expect(LookService.clear()).resolves.toBeUndefined();

    // The in-memory half is emptied regardless: that is the half a screen reads.
    expect(LookService.hasLook()).toBe(false);
    expect(LookService.getCachedLookSync()).toEqual(DEFAULT_LOOK);
  });

  it('a fetch after a clear starts from nothing -- no trace of the previous account', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });
    await LookService.getLook();
    await LookService.clear();

    const next = { ...LOOK, journalType: 'events', textColour: '#abcdef' };
    mockGetAppearance.mockResolvedValue(next);
    await expect(LookService.getLook()).resolves.toEqual(next);
  });
});

// Final review, I1. `hasLook()` answers "we hold *a* look", which is not the same question as
// "we have read THIS account's CURRENT look". A failed GET falls back on `getCachedLook()`, and a
// hit there calls `_setCache` -- so a read FAILING is enough to make `hasLook()` true. The one
// screen that writes the look back needs the stronger answer, and this is it.
describe('getLookWithSource', () => {
  it('reports fromServer: true for a real answer, with the answer itself', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await expect(LookService.getLookWithSource()).resolves.toEqual({ look: LOOK, fromServer: true });
  });

  it('reports fromServer: false when the GET failed and a stale cache was used instead', async () => {
    const { LookService } = load();
    // Last week's answer, persisted.
    mockGetAppearance.mockResolvedValueOnce({ ...LOOK });
    await LookService.getLook();

    mockGetAppearance.mockRejectedValue(new Error('500'));
    const result = await LookService.getLookWithSource();

    expect(result).toEqual({ look: LOOK, fromServer: false });
    // ...and the trap it exists to spring: `hasLook()` says true here, which is why a caller that
    // asked only that question would save this stale look over the account's real one.
    expect(LookService.hasLook()).toBe(true);
  });

  it('reports fromServer: false when the GET failed with nothing cached at all', async () => {
    const { LookService, DEFAULT_LOOK } = load();
    mockGetAppearance.mockRejectedValue(new Error('offline'));

    await expect(LookService.getLookWithSource())
      .resolves.toEqual({ look: DEFAULT_LOOK, fromServer: false });
  });

  it('never rejects, exactly like getLook', async () => {
    const { LookService } = load();
    mockGetAppearance.mockRejectedValue(new Error('network down'));

    await expect(LookService.getLookWithSource()).resolves.toBeDefined();
  });

  it('getLook is the same read, minus the source -- one code path, not two', async () => {
    const { LookService } = load();
    mockGetAppearance.mockResolvedValue({ ...LOOK });

    await expect(LookService.getLook()).resolves.toEqual(LOOK);
    expect(mockGetAppearance).toHaveBeenCalledTimes(1);
    expect(LookService.getCachedLookSync()).toEqual(LOOK);
  });
});

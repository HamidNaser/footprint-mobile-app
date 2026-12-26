// 082 T002: the account's Places screen style, cached per owner, saved through
// PUT /settings/appearance/screen-styles. Unknown / missing / null reads as Classic.
jest.unmock('../ScreenStylesService');
const mockStore = {};
let mockGetAppearance;
let mockUpdate;
let mockUpdateScreen;
let mockUserId;

function load() {
  jest.resetModules();
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockGetAppearance = jest.fn();
  mockUpdate = jest.fn();
  mockUpdateScreen = jest.fn();
  mockUserId = 'u1';
  jest.doMock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
      setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
      removeItem: jest.fn(async (k) => { delete mockStore[k]; }),
    },
  }));
  jest.doMock('../../api/SettingsApi', () => ({
    SettingsApi: {
      getAppearance: (...a) => mockGetAppearance(...a),
      updateScreenStyles: (...a) => mockUpdate(...a),
      updateScreenStyle: (...a) => mockUpdateScreen(...a),
    },
  }));
  jest.doMock('../SettingsService', () => ({
    SettingsService: { getUserId: async () => mockUserId },
  }));
  return require('../ScreenStylesService');
}

describe('normalizePlacesStyle', () => {
  it('maps null, missing and unknown to classic; keeps known', () => {
    const { normalizePlacesStyle } = load();
    expect(normalizePlacesStyle(null)).toBe('classic');
    expect(normalizePlacesStyle(undefined)).toBe('classic');
    expect(normalizePlacesStyle('mosaic')).toBe('classic');
    expect(normalizePlacesStyle('tree')).toBe('tree');
    expect(normalizePlacesStyle('cards')).toBe('cards');
  });
});

describe('fetchPlacesStyle', () => {
  it('caches the server style for the owner', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    await expect(S.fetchPlacesStyle('u1')).resolves.toBe('tree');
    expect(S.getCachedPlacesStyle('u1')).toBe('tree');
  });
  it('reads classic when the server sends no placesStyle', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue({ journalType: 'x' });
    await expect(S.fetchPlacesStyle('u1')).resolves.toBe('classic');
  });
  it('keeps the cached style when the fetch fails', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValueOnce({ placesStyle: 'cards' });
    await S.fetchPlacesStyle('u1');
    mockGetAppearance.mockRejectedValueOnce(new Error('offline'));
    await expect(S.fetchPlacesStyle('u1')).resolves.toBe('cards');
  });
  it('ignores a late answer when the signed-in account has changed', async () => {
    const { ScreenStylesService: S } = load();
    let release;
    mockGetAppearance.mockReturnValue(new Promise((r) => { release = r; }));
    const p = S.fetchPlacesStyle('u1');
    mockUserId = 'u2';
    release({ placesStyle: 'tree' });
    await expect(p).resolves.toBe('classic');
    expect(S.getCachedPlacesStyle('u1')).toBe('classic');
    expect(S.getCachedPlacesStyle('u2')).toBe('classic');
  });
  it('ignores a late answer that lands after clear()', async () => {
    const { ScreenStylesService: S } = load();
    let release;
    mockGetAppearance.mockReturnValue(new Promise((r) => { release = r; }));
    const p = S.fetchPlacesStyle('u1');
    await S.clear();
    release({ placesStyle: 'tree' });
    await p;
    expect(S.getCachedPlacesStyle('u1')).toBe('classic');
  });
});

describe('getCachedPlacesStyle', () => {
  it('is classic for another owner', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    await S.fetchPlacesStyle('u1');
    expect(S.getCachedPlacesStyle('u2')).toBe('classic');
  });
  it('survives a restart for the same owner only', async () => {
    let m = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'cards' });
    await m.ScreenStylesService.fetchPlacesStyle('u1');
    const saved = { ...mockStore };
    m = load();
    Object.assign(mockStore, saved);
    await m.ScreenStylesService.loadCached();
    expect(m.ScreenStylesService.getCachedPlacesStyle('u1')).toBe('cards');
    expect(m.ScreenStylesService.getCachedPlacesStyle('u2')).toBe('classic');
  });
});

describe('savePlacesStyle', () => {
  it('sends the style, caches the server answer and notifies listeners', async () => {
    const { ScreenStylesService: S } = load();
    const seen = jest.fn();
    S.addListener(seen);
    mockUpdate.mockResolvedValue({ placesStyle: 'tree' });
    await expect(S.savePlacesStyle('u1', 'tree')).resolves.toBe('tree');
    expect(mockUpdate).toHaveBeenCalledWith('tree');
    expect(S.getCachedPlacesStyle('u1')).toBe('tree');
    expect(seen).toHaveBeenCalledWith('tree');
  });
  it('throws and keeps the previous style when the save fails', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'cards' });
    await S.fetchPlacesStyle('u1');
    const seen = jest.fn();
    S.addListener(seen);
    mockUpdate.mockRejectedValue(Object.assign(new Error('404'), { status: 404 }));
    await expect(S.savePlacesStyle('u1', 'tree')).rejects.toThrow('404');
    expect(S.getCachedPlacesStyle('u1')).toBe('cards');
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('clear', () => {
  it('empties memory and disk and tells listeners classic', async () => {
    const { ScreenStylesService: S, STYLE_CACHE_KEY } = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'tree' });
    await S.fetchPlacesStyle('u1');
    const seen = jest.fn();
    S.addListener(seen);
    await S.clear();
    expect(S.getCachedPlacesStyle('u1')).toBe('classic');
    expect(mockStore[STYLE_CACHE_KEY]).toBeUndefined();
    expect(seen).toHaveBeenCalledWith('classic');
  });
});

// ---- 084 T002: per-screen styles ----
const ALL = {
  placesStyle: 'tree', homeStyle: 'new', journalStyle: 'classic', familyStyle: null,
  friendsStyle: 'new', timelineStyle: 'bogus', eventsStyle: 'new',
};

describe('SCREEN_IDS', () => {
  it('lists the six screens in order', () => {
    expect(load().SCREEN_IDS).toEqual(['home', 'journal', 'family', 'friends', 'timeline', 'events']);
  });
});

describe('screen styles: fetch and read', () => {
  it('one answer stores all seven; unknown and null read classic', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    expect(S.getCachedPlacesStyle('u1')).toBe('tree');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'journal')).toBe('classic');
    expect(S.getCachedScreenStyle('u1', 'family')).toBe('classic');
    expect(S.getCachedScreenStyle('u1', 'friends')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'timeline')).toBe('classic');
    expect(S.getCachedScreenStyle('u1', 'events')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'nonsense')).toBe('classic');
  });
  it('another owner never sees the cache', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    expect(S.getCachedScreenStyle('u2', 'home')).toBe('classic');
    expect(S.getCachedScreenStyle(null, 'home')).toBe('classic');
  });
  it('an old cache entry without screens stays valid and reads classic', async () => {
    const { ScreenStylesService: S, STYLE_CACHE_KEY } = load();
    mockStore[STYLE_CACHE_KEY] = JSON.stringify({ ownerUserId: 'u1', style: 'cards' });
    await S.loadCached();
    expect(S.getCachedPlacesStyle('u1')).toBe('cards');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('classic');
  });
  it('survives a restart for the same owner', async () => {
    let m = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await m.ScreenStylesService.fetchPlacesStyle('u1');
    const saved = { ...mockStore };
    m = load();
    Object.assign(mockStore, saved);
    await m.ScreenStylesService.loadCached();
    expect(m.ScreenStylesService.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(m.ScreenStylesService.getCachedScreenStyle('u2', 'home')).toBe('classic');
  });
  it('a failed fetch keeps the cached screens', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValueOnce(ALL);
    await S.fetchPlacesStyle('u1');
    mockGetAppearance.mockRejectedValueOnce(new Error('offline'));
    await S.fetchPlacesStyle('u1');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
  });
});

describe('isLoaded', () => {
  it('is false until the local read has finished, true after (even with no cache)', async () => {
    const { ScreenStylesService: S } = load();
    expect(S.isLoaded()).toBe(false);
    await S.loadCached();
    expect(S.isLoaded()).toBe(true);
  });
  it('is true after a fetch stored a cache', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    expect(S.isLoaded()).toBe(true);
  });
});

describe('saveScreenStyle', () => {
  it('sends only its key, replaces only its key, notifies', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    const seen = jest.fn();
    S.addListener(seen);
    mockUpdateScreen.mockResolvedValue({ ...ALL, journalStyle: 'new' });
    await expect(S.saveScreenStyle('u1', 'journal', 'new')).resolves.toBe('new');
    expect(mockUpdateScreen).toHaveBeenCalledWith({ journal: 'new' });
    expect(S.getCachedScreenStyle('u1', 'journal')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'friends')).toBe('new');
    expect(S.getCachedPlacesStyle('u1')).toBe('tree');
    expect(seen).toHaveBeenCalled();
  });
  it('does not take other keys from the answer', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    mockUpdateScreen.mockResolvedValue({ homeStyle: 'classic', journalStyle: 'new', placesStyle: 'cards' });
    await S.saveScreenStyle('u1', 'journal', 'new');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(S.getCachedPlacesStyle('u1')).toBe('tree');
  });
  it('throws when the answer does not echo the value, leaving the cache', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    mockUpdateScreen.mockResolvedValue({ journalStyle: null }); // an older server
    await expect(S.saveScreenStyle('u1', 'journal', 'new')).rejects.toThrow();
    expect(S.getCachedScreenStyle('u1', 'journal')).toBe('classic');
  });
  it('throws and keeps the cache when the call fails', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    mockUpdateScreen.mockRejectedValue(new Error('404'));
    await expect(S.saveScreenStyle('u1', 'home', 'classic')).rejects.toThrow('404');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
  });
  it('a Places save keeps the screens', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    mockUpdate.mockResolvedValue({ placesStyle: 'cards' });
    await S.savePlacesStyle('u1', 'cards');
    expect(S.getCachedPlacesStyle('u1')).toBe('cards');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
  });
  it('two saves for different screens both stick', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue({ placesStyle: 'classic' });
    await S.fetchPlacesStyle('u1');
    mockUpdateScreen.mockImplementation(async (c) => {
      const k = Object.keys(c)[0];
      return { [`${k}Style`]: c[k] };
    });
    await Promise.all([S.saveScreenStyle('u1', 'home', 'new'), S.saveScreenStyle('u1', 'events', 'new')]);
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(S.getCachedScreenStyle('u1', 'events')).toBe('new');
  });
  it('discards a fetch that started before a successful save', async () => {
    const { ScreenStylesService: S } = load();
    let release;
    mockGetAppearance.mockReturnValue(new Promise((r) => { release = r; }));
    const f = S.fetchPlacesStyle('u1');
    mockUpdateScreen.mockResolvedValue({ homeStyle: 'new' });
    await S.saveScreenStyle('u1', 'home', 'new');
    release({ placesStyle: 'tree', homeStyle: 'classic' });
    await f;
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('new');
    expect(S.getCachedPlacesStyle('u1')).toBe('classic');
  });
  it('does not store a save answered after clear()', async () => {
    const { ScreenStylesService: S } = load();
    let release;
    mockUpdateScreen.mockReturnValue(new Promise((r) => { release = r; }));
    const p = S.saveScreenStyle('u1', 'home', 'new');
    await S.clear();
    release({ homeStyle: 'new' });
    await p;
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('classic');
  });
});

describe('clear wipes screens too', () => {
  it('reads classic and removes the entry', async () => {
    const { ScreenStylesService: S, STYLE_CACHE_KEY } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    await S.clear();
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('classic');
    expect(mockStore[STYLE_CACHE_KEY]).toBeUndefined();
  });
});

describe('084 T002 fix: saveScreenStyle guards', () => {
  it('rejects an unknown screen or value without a request', async () => {
    const { ScreenStylesService: S } = load();
    await expect(S.saveScreenStyle('u1', 'places', 'new')).rejects.toThrow();
    await expect(S.saveScreenStyle('u1', 'home', 'tree')).rejects.toThrow();
    await expect(S.saveScreenStyle('u1', 'home', null)).rejects.toThrow();
    expect(mockUpdateScreen).not.toHaveBeenCalled();
  });
  it('reads the stored entry first, so a save before loadCached keeps other screens and Places', async () => {
    const { ScreenStylesService: S, STYLE_CACHE_KEY } = load();
    mockStore[STYLE_CACHE_KEY] = JSON.stringify({
      ownerUserId: 'u1', style: 'tree', screens: { home: 'new', events: 'new' },
    });
    mockUpdateScreen.mockResolvedValue({ journalStyle: 'new' });
    await S.saveScreenStyle('u1', 'journal', 'new');
    const persisted = JSON.parse(mockStore[STYLE_CACHE_KEY]);
    expect(persisted.style).toBe('tree');
    expect(persisted.screens).toMatchObject({ home: 'new', events: 'new', journal: 'new' });
  });
  it('a save by u2 never merges u1 screens', async () => {
    const { ScreenStylesService: S } = load();
    mockGetAppearance.mockResolvedValue(ALL);
    await S.fetchPlacesStyle('u1');
    mockUserId = 'u2';
    mockUpdateScreen.mockResolvedValue({ journalStyle: 'new' });
    await S.saveScreenStyle('u2', 'journal', 'new');
    expect(S.getCachedScreenStyle('u2', 'journal')).toBe('new');
    expect(S.getCachedScreenStyle('u2', 'home')).toBe('classic');
    expect(S.getCachedScreenStyle('u2', 'events')).toBe('classic');
    expect(S.getCachedScreenStyle('u1', 'home')).toBe('classic');
  });
  it('isLoaded() is true after clear()', async () => {
    const { ScreenStylesService: S } = load();
    await S.clear();
    expect(S.isLoaded()).toBe(true);
  });
});

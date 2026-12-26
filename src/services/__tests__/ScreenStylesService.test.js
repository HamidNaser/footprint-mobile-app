// 082 T002: the account's Places screen style, cached per owner, saved through
// PUT /settings/appearance/screen-styles. Unknown / missing / null reads as Classic.
jest.unmock('../ScreenStylesService');
const mockStore = {};
let mockGetAppearance;
let mockUpdate;
let mockUserId;

function load() {
  jest.resetModules();
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockGetAppearance = jest.fn();
  mockUpdate = jest.fn();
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

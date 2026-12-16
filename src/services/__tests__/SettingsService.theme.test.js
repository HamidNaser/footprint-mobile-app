// 059 T007: the theme setting is narrowed to White and Dark, on the existing `@footprint/theme`
// key. The old dormant values (`system`, `light`) read as White (FR-007); the change listener
// still fires so open screens repaint (FR-005).
const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => {
      mockStore[key] = value;
    }),
    removeItem: jest.fn(async () => {}),
    multiRemove: jest.fn(async () => {}),
  },
}));

// eslint-disable-next-line import/first
import AsyncStorage from '@react-native-async-storage/async-storage';
// eslint-disable-next-line import/first
import SettingsService, { Theme } from '../SettingsService';

const KEY = '@footprint/theme';

afterEach(() => {
  jest.restoreAllMocks();
});

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  jest.clearAllMocks();
  // An unreadable store is expected in some cases here; SettingsService warns about it.
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('Theme', () => {
  it('is White or Dark only', () => {
    expect(Theme).toEqual({ WHITE: 'white', DARK: 'dark' });
  });
});

describe('getTheme', () => {
  it.each([
    [null, 'white'],
    ['system', 'white'],
    ['light', 'white'],
    ['white', 'white'],
    ['dark', 'dark'],
    ['purple', 'white'],
  ])('stored %p reads as %p', async (stored, expected) => {
    if (stored !== null) mockStore[KEY] = stored;
    await expect(SettingsService.getTheme()).resolves.toBe(expected);
  });

  it('reads White when storage cannot be read', async () => {
    AsyncStorage.getItem.mockImplementationOnce(async () => {
      throw new Error('disk unreadable');
    });
    await expect(SettingsService.getTheme()).resolves.toBe('white');
  });
});

describe('setTheme', () => {
  it.each(['white', 'dark'])('saves %p on the existing key and tells listeners', async (look) => {
    const listener = jest.fn();
    const unsubscribe = SettingsService.addListener('theme', listener);
    await SettingsService.setTheme(look);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(KEY, look);
    expect(listener).toHaveBeenCalledWith(look, undefined);
    unsubscribe();
  });

  it.each(['system', 'light', undefined])('refuses %p and saves nothing', async (value) => {
    await expect(SettingsService.setTheme(value)).rejects.toThrow(/Invalid theme/);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });
});

describe('clearSettings keeps the look (the choice belongs to this phone, not the account)', () => {
  it.each([false, true])('clearSettings(%p) never removes the theme key', async (keepLocalData) => {
    await SettingsService.clearSettings(keepLocalData);
    const removed = AsyncStorage.multiRemove.mock.calls.flatMap((c) => c[0]);
    expect(removed.length).toBeGreaterThan(0);
    expect(removed).not.toContain(KEY);
  });

  it('a full clear still removes the other settings', async () => {
    await SettingsService.clearSettings(false);
    const removed = AsyncStorage.multiRemove.mock.calls.flatMap((c) => c[0]);
    expect(removed.length).toBeGreaterThan(3);
  });
});

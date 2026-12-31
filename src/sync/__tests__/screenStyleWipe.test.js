/**
 * 084 T008: signing out, and switching account, leave no screen-style choice behind
 * (spec FR-001; US1 acceptance 4: "no choice carries over"). 103 T004: the cover colour cache is gone.
 *
 * The cache is real here (`ScreenStylesService`) over an in-memory
 * AsyncStorage, so the test asserts the property -- memory and disk are empty and a read cannot
 * bring it back -- not that `clear()` was called. Everything around the wipe is stubbed, as
 * in `lookCacheWipe.test.js`.
 */

const mockStore = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => { mockStore[key] = value; }),
    removeItem: jest.fn(async (key) => { delete mockStore[key]; }),
  },
}));

// jest.setup.js stubs the service globally; this test needs the real one.
jest.unmock('../../services/ScreenStylesService');

jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: { initialize: jest.fn(async () => {}), clearLocalData: jest.fn(async () => {}) },
}));

const settings = { userId: null };
jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getUserId: jest.fn(async () => settings.userId),
    setUserId: jest.fn(async (id) => { settings.userId = id; }),
    clearSettings: jest.fn(async () => { settings.userId = null; }),
    getDefaultJournalId: jest.fn(async () => 'j1'),
    getOrCreateDefaultJournal: jest.fn(async () => 'j1'),
    setDefaultJournalId: jest.fn(async () => {}),
  },
}));

jest.mock('../../services/CaptureDraftStore', () => ({ clearAllDrafts: jest.fn(async () => {}) }));
jest.mock('../../api/ApiClient', () => ({ ApiClient: { initialize: jest.fn(async () => {}) } }));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { listJournals: jest.fn(async () => [{ id: 'j1' }]) },
}));
jest.mock('../SyncEngine', () => ({
  SyncEngine: {
    initialize: jest.fn(async () => {}),
    sync: jest.fn(async () => {}),
    startAutoSync: jest.fn(),
    stopAutoSync: jest.fn(),
    releaseSyncs: jest.fn(),
  },
}));
jest.mock('../NetworkMonitor', () => ({ NetworkMonitor: { initialize: jest.fn(async () => {}) } }));

const STYLES_KEY = '@footprint/screen_styles';
// 103 final review: the key an older version stored the cover colour under.
const OLD_COVER_KEY = '@footprint/cover_colour';

let ScreenStylesService;
let bootstrap;

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockStore).forEach((key) => delete mockStore[key]);
  settings.userId = null;
  jest.resetModules();
  /* eslint-disable global-require */
  ({ ScreenStylesService } = require('../../services/ScreenStylesService'));
  bootstrap = require('../SyncBootstrap');
  /* eslint-enable global-require */
});

/** Person A has a New Home choice cached, read into memory. */
async function personAHasChoiceCached() {
  mockStore[STYLES_KEY] = JSON.stringify({
    ownerUserId: 'user-a',
    style: 'classic',
    screens: { home: 'new', journal: 'classic', family: 'classic', friends: 'classic', timeline: 'classic', events: 'classic' },
  });
  await ScreenStylesService.loadCached();
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).toBe('new');
}

/** The choice is not reachable: not in memory, not on disk, not by a re-read. */
async function expectNothingSurvives() {
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).not.toBe('new');
  expect(ScreenStylesService.getCachedScreenStyle('user-b', 'home')).not.toBe('new');
  expect(mockStore[STYLES_KEY]).toBeUndefined();
  await ScreenStylesService.loadCached();
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).not.toBe('new');
}

describe('signing out leaves no screen choice', () => {
  it('empties the cache, in memory and on disk', async () => {
    await personAHasChoiceCached();
    await bootstrap.teardownLocalData();
    await expectNothingSurvives();
  });

  it('a phone that cached nothing is not an error', async () => {
    await expect(bootstrap.teardownLocalData()).resolves.toBeUndefined();
    await expectNothingSurvives();
  });
});

describe('switching account leaves no screen choice', () => {
  it('a different user signing in clears it', async () => {
    settings.userId = 'user-a';
    await personAHasChoiceCached();
    await bootstrap.startSync('user-b');
    await expectNothingSurvives();
  });

  it('the same user signing in again keeps it: this is not a wipe', async () => {
    settings.userId = 'user-a';
    await personAHasChoiceCached();
    await bootstrap.startSync('user-a');
    expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).toBe('new');
    expect(mockStore[STYLES_KEY]).toBeDefined();
  });
});

describe('103 final review: the retired cover colour key is removed', () => {
  it('signing out removes what an older version left under the cover colour key', async () => {
    mockStore[OLD_COVER_KEY] = JSON.stringify({ ownerUserId: 'user-a', colour: 'blue' });
    await bootstrap.teardownLocalData();
    expect(mockStore[OLD_COVER_KEY]).toBeUndefined();
  });

  it('a different user signing in removes it too', async () => {
    settings.userId = 'user-a';
    mockStore[OLD_COVER_KEY] = 'old';
    await bootstrap.startSync('user-b');
    expect(mockStore[OLD_COVER_KEY]).toBeUndefined();
  });

  it('the same user signing in again is not a wipe', async () => {
    settings.userId = 'user-a';
    mockStore[OLD_COVER_KEY] = 'old';
    await bootstrap.startSync('user-a');
    expect(mockStore[OLD_COVER_KEY]).toBe('old');
  });
});

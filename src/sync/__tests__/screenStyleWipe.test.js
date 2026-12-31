/**
 * 084 T008: signing out, and switching account, leave no screen-style choice and no cover colour
 * behind (spec FR-001; US1 acceptance 4: "no choice or colour carries over").
 *
 * Both caches are real here (`ScreenStylesService`, `CoverColourService`) over an in-memory
 * AsyncStorage, so the test asserts the property -- memory and disk are empty and a read cannot
 * bring either back -- not that `clear()` was called. Everything around the wipe is stubbed, as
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

// jest.setup.js stubs both services globally; this test needs the real ones.
jest.unmock('../../services/ScreenStylesService');
jest.unmock('../../services/CoverColourService');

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
const COLOUR_KEY = '@footprint/cover_colour';

let ScreenStylesService;
let CoverColourService;
let bootstrap;

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockStore).forEach((key) => delete mockStore[key]);
  settings.userId = null;
  jest.resetModules();
  /* eslint-disable global-require */
  ({ ScreenStylesService } = require('../../services/ScreenStylesService'));
  ({ CoverColourService } = require('../../services/CoverColourService'));
  bootstrap = require('../SyncBootstrap');
  /* eslint-enable global-require */
});

/** Person A has a New Home choice and a brown cover cached, both read into memory. */
async function personAHasBothCached() {
  mockStore[STYLES_KEY] = JSON.stringify({
    ownerUserId: 'user-a',
    style: 'classic',
    screens: { home: 'new', journal: 'classic', family: 'classic', friends: 'classic', timeline: 'classic', events: 'classic' },
  });
  mockStore[COLOUR_KEY] = JSON.stringify({ ownerUserId: 'user-a', colour: '#0066ad' });
  await ScreenStylesService.loadCached();
  await CoverColourService.loadCached();
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).toBe('new');
  expect(CoverColourService.getCachedColour('user-a')).toBe('#0066ad');
}

/** Neither the choice nor the colour is reachable: not in memory, not on disk, not by a re-read. */
async function expectNothingSurvives() {
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).not.toBe('new');
  expect(ScreenStylesService.getCachedScreenStyle('user-b', 'home')).not.toBe('new');
  expect(CoverColourService.getCachedColour('user-a')).toBeNull();
  expect(CoverColourService.getCachedColour('user-b')).toBeNull();
  expect(mockStore[STYLES_KEY]).toBeUndefined();
  expect(mockStore[COLOUR_KEY]).toBeUndefined();
  await ScreenStylesService.loadCached();
  await CoverColourService.loadCached();
  expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).not.toBe('new');
  expect(CoverColourService.getCachedColour('user-a')).toBeNull();
}

describe('signing out leaves no screen choice and no cover colour', () => {
  it('empties both caches, in memory and on disk', async () => {
    await personAHasBothCached();
    await bootstrap.teardownLocalData();
    await expectNothingSurvives();
  });

  it('tells a mounted screen the colour is gone', async () => {
    await personAHasBothCached();
    const listener = jest.fn();
    CoverColourService.addListener(listener);
    await bootstrap.teardownLocalData();
    expect(listener).toHaveBeenCalledWith(null);
  });

  it('a phone that cached neither is not an error', async () => {
    await expect(bootstrap.teardownLocalData()).resolves.toBeUndefined();
    await expectNothingSurvives();
  });
});

describe('switching account leaves no screen choice and no cover colour', () => {
  it('a different user signing in clears both', async () => {
    settings.userId = 'user-a';
    await personAHasBothCached();
    await bootstrap.startSync('user-b');
    await expectNothingSurvives();
  });

  it('the same user signing in again keeps both: this is not a wipe', async () => {
    settings.userId = 'user-a';
    await personAHasBothCached();
    await bootstrap.startSync('user-a');
    expect(ScreenStylesService.getCachedScreenStyle('user-a', 'home')).toBe('new');
    expect(CoverColourService.getCachedColour('user-a')).toBe('#0066ad');
    expect(mockStore[STYLES_KEY]).toBeDefined();
    expect(mockStore[COLOUR_KEY]).toBeDefined();
  });
});

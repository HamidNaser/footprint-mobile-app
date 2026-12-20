/**
 * The account's journal look goes with the account (073, final review C1).
 *
 * <p>
 * `LookService` is a module singleton holding one cache that is not keyed by anybody:
 * `_memoryCache` in the bundle, and the single AsyncStorage key `@footprint/journal_look` on
 * disk. Neither is reloaded between accounts -- the JavaScript bundle outlives a sign-out -- and
 * `SettingsService.clearSettings()` only removes the keys in its own `KEYS` map, which that one
 * is not in. So before this, the second person to sign in on a phone opened the Journal drawn in
 * the first person's look, and -- far worse -- the Journal look screen seeded `readState` from
 * `hasLook()`, which the leftover cache made true, so a Save made before their own read landed
 * wrote <b>the first person's look onto their account</b>.
 * </p>
 *
 * <p>
 * `SyncBootstrap` already owns both wipes -- `teardownLocalData` (sign-out) and
 * `ensureFreshLocalStore` (account switch, reached through `startSync`) -- and this feature
 * simply never registered with them. This file holds that registration, and it asserts the
 * <b>property</b>, through the real `LookService` against a real (fake-backed) AsyncStorage:
 * after each wipe `hasLook()` is false, `getCachedLookSync()` is `DEFAULT_LOOK`, and the
 * persisted key is gone -- so a read cannot resurrect it either. A test that checked
 * `LookService.clear` had been called would prove none of that.
 * </p>
 *
 * Everything around the wipe is stubbed (the database, the drafts, the settings, the sync
 * engine): this file is about one piece of per-account state, and `localDataTeardown.test.js`
 * covers the rest of both wipes end to end.
 */

/** The phone's AsyncStorage, in memory, shared by every module in the test. */
const mockStore = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => { mockStore[key] = value; }),
    removeItem: jest.fn(async (key) => { delete mockStore[key]; }),
  },
}));

const mockGetAppearance = jest.fn();
jest.mock('../../api/SettingsApi', () => ({
  SettingsApi: {
    getAppearance: (...args) => mockGetAppearance(...args),
    updateLook: jest.fn(),
  },
}));

jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: { initialize: jest.fn(async () => {}), clearLocalData: jest.fn(async () => {}) },
}));

const settings = { userId: null };
jest.mock('../../services/SettingsService', () => ({
  SettingsService: {
    getUserId: jest.fn(async () => settings.userId),
    setUserId: jest.fn(async (id) => { settings.userId = id; }),
    // Deliberately faithful to the real one: it clears only the keys in its own KEYS map, and
    // `@footprint/journal_look` is not one of them. If the look were being cleared by this, the
    // test below would pass for the wrong reason.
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

const CACHE_KEY = '@footprint/journal_look';

/** Person A's journal look, as the Hub would answer it. */
const A_LOOK = Object.freeze({
  journalType: 'classic',
  backgroundId: 'classic-15',
  font: 'handwriting',
  textSize: 'large',
  textColour: '#7b2d8e',
});

let LookService;
let DEFAULT_LOOK;
let bootstrap;

beforeEach(async () => {
  jest.clearAllMocks();
  Object.keys(mockStore).forEach((key) => delete mockStore[key]);
  settings.userId = null;
  mockGetAppearance.mockReset();

  jest.resetModules();
  // eslint-disable-next-line global-require
  ({ LookService, DEFAULT_LOOK } = require('../../services/LookService'));
  // eslint-disable-next-line global-require
  bootstrap = require('../SyncBootstrap');
});

/** Person A signs in and the Journal reads their look, warming both halves of the cache. */
async function personAReadsTheirLook() {
  mockGetAppearance.mockResolvedValue({ ...A_LOOK });
  await LookService.getLook();
  expect(LookService.hasLook()).toBe(true);
  expect(mockStore[CACHE_KEY]).toBeDefined();
}

/** Nothing of the previous account's look is reachable, in memory or on disk. */
function expectNoLookSurvives() {
  expect(LookService.hasLook()).toBe(false);
  expect(LookService.getCachedLookSync()).toEqual(DEFAULT_LOOK);
  expect(mockStore[CACHE_KEY]).toBeUndefined();
}

describe('signing out takes the account\'s journal look with it (C1)', () => {
  it('leaves no look in memory and none persisted', async () => {
    await personAReadsTheirLook();

    await bootstrap.teardownLocalData();

    expectNoLookSurvives();
  });

  it('the next person\'s cold read finds nothing to fall back on, even with the Hub down', async () => {
    await personAReadsTheirLook();
    await bootstrap.teardownLocalData();

    // Person B signs in on the same phone; their GET fails. The answer must be the documented
    // default, never A's look -- and `hasLook()` must stay false, which is what holds Save on
    // the Journal look screen.
    mockGetAppearance.mockRejectedValue(new Error('500'));
    await expect(LookService.getLook()).resolves.toEqual(DEFAULT_LOOK);
    expect(LookService.hasLook()).toBe(false);
  });

  it('a screen still mounted is told, so it repaints off the previous look', async () => {
    await personAReadsTheirLook();
    const listener = jest.fn();
    LookService.addListener(listener);

    await bootstrap.teardownLocalData();

    expect(listener).toHaveBeenCalledWith(DEFAULT_LOOK);
  });

  it('a phone that never read a look is not an error', async () => {
    await expect(bootstrap.teardownLocalData()).resolves.toBeUndefined();
    expectNoLookSurvives();
  });
});

describe('switching account takes the previous one\'s journal look too (C1)', () => {
  it('a different user signing in clears it, in memory and on disk', async () => {
    settings.userId = 'user-a';
    await personAReadsTheirLook();

    await bootstrap.startSync('user-b');

    expectNoLookSurvives();
  });

  it('the same user signing in again keeps their look -- this is not a wipe', async () => {
    settings.userId = 'user-a';
    await personAReadsTheirLook();

    await bootstrap.startSync('user-a');

    expect(LookService.hasLook()).toBe(true);
    expect(LookService.getCachedLookSync()).toEqual(A_LOOK);
    expect(mockStore[CACHE_KEY]).toBeDefined();
  });
});

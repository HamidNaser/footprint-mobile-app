/**
 * AccountWipe: every local store listed in the T001 facts is empty afterwards.
 * AsyncStorage and the file system are in-memory fakes; SettingsService, FileService,
 * CaptureDraftStore and SyncBootstrap.teardownLocalData are the real ones.
 */

const mockStore = new Map();
const mockFiles = new Set();
const mockDb = { tables: { capture_drafts: [1] }, cleared: false };

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
    removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
    multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
    multiSet: jest.fn(async (ps) => { ps.forEach(([k, v]) => mockStore.set(k, v)); }),
  },
}));

jest.mock('expo-file-system/legacy', () => {
  const under = (p) => [...mockFiles].filter((f) => f === p || f.startsWith(p));
  return {
    documentDirectory: 'file:///doc/',
    cacheDirectory: 'file:///cache/',
    getInfoAsync: jest.fn(async (p) => ({ exists: mockFiles.has(p) || under(p).length > 0 })),
    makeDirectoryAsync: jest.fn(async (p) => { mockFiles.add(p); }),
    deleteAsync: jest.fn(async (p) => { under(p).forEach((f) => mockFiles.delete(f)); }),
    readDirectoryAsync: jest.fn(async (dir) => [...mockFiles]
      .filter((f) => f.startsWith(dir) && !f.slice(dir.length).includes('/'))
      .map((f) => f.slice(dir.length))),
  };
});

jest.mock('../../database', () => ({
  getDatabase: jest.fn(async () => ({
    runAsync: jest.fn(async () => { mockDb.tables.capture_drafts = []; }),
  })),
}));
jest.mock('../DatabaseService', () => ({
  DatabaseService: { clearLocalData: jest.fn(async () => { mockDb.cleared = true; }) },
}));
jest.mock('../../api/ApiClient', () => ({ ApiClient: {} }));
jest.mock('../../api/JournalApi', () => ({ JournalApi: {} }));
jest.mock('../../sync/SyncEngine', () => ({ SyncEngine: { stop: jest.fn() } }));
jest.mock('../../sync/NetworkMonitor', () => ({ NetworkMonitor: {} }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { wipeLocalAccount } from '../AccountWipe';
import FileService from '../FileService';
import SettingsService from '../SettingsService';

const SETTINGS = ['storage_mode', 'user_id', 'last_sync_time', 'default_journal_id', 'theme',
  'notifications_enabled', 'auto_backup', 'onboarding_complete'].map((k) => `@footprint/${k}`);
// The White or Dark look belongs to the phone, not the account (059, question 059-Q1).
const LOOK_KEY = '@footprint/theme';

describe('AccountWipe.wipeLocalAccount', () => {
  let logout;
  beforeEach(() => {
    mockStore.clear();
    mockFiles.clear();
    mockDb.tables.capture_drafts = [1];
    mockDb.cleared = false;
    logout = jest.fn(async () => { mockStore.delete('@footprint_auth'); });
    SETTINGS.forEach((k) => mockStore.set(k, 'x'));
    ['access_token', 'refresh_token', 'token_expiry', 'family_tree_v3', 'something_new']
      .forEach((k) => mockStore.set(`@footprint/${k}`, 'x'));
    mockStore.set('@footprint_auth', '{}');
    mockStore.set('@other_lib/key', 'keep');
    ['file:///doc/media/a.jpg', 'file:///doc/capture-drafts/new/p.jpg',
      'file:///cache/footprint/t.jpg', 'file:///doc/footprint-export-2026-12-01.json',
      'file:///doc/footprint-export-2026-12-10.json', 'file:///doc/other-app.json']
      .forEach((f) => mockFiles.add(f));
  });

  it('leaves every store empty, including what plain logout keeps', async () => {
    const res = await wipeLocalAccount({ logout });

    expect(res).toEqual({ complete: true, failures: [] });
    expect([...mockStore.keys()].filter((k) => k.startsWith('@footprint') && k !== LOOK_KEY)).toEqual([]);
    expect(mockStore.get('@other_lib/key')).toBe('keep');
    expect(mockDb.cleared).toBe(true);
    expect(mockDb.tables.capture_drafts).toEqual([]);
    expect([...mockFiles].filter((f) => f.includes('/media/') && f.endsWith('.jpg'))).toEqual([]);
    expect([...mockFiles].filter((f) => f.includes('capture-drafts'))).toEqual([]);
    expect([...mockFiles].filter((f) => f.endsWith('t.jpg'))).toEqual([]);
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("clears LocationAskState's ask-once flag and Settings switch (098 T003/T007)", async () => {
    mockStore.set('@footprint/locationAsk.asked', 'true');
    mockStore.set('@footprint/locationAsk.enabled', 'false');

    const res = await wipeLocalAccount({ logout });

    expect(res.complete).toBe(true);
    expect(mockStore.has('@footprint/locationAsk.asked')).toBe(false);
    expect(mockStore.has('@footprint/locationAsk.enabled')).toBe(false);
  });

  it('keeps the White or Dark look: it belongs to the phone, not the account (059-Q1)', async () => {
    mockStore.set(LOOK_KEY, 'dark');
    const res = await wipeLocalAccount({ logout });
    expect(res.complete).toBe(true);
    expect(mockStore.get(LOOK_KEY)).toBe('dark');
  });

  it('removes the family tree style pick (111 T002); plain sign-out keeps it', async () => {
    const KEY = '@footprint/family_tree_style';
    mockStore.set(KEY, JSON.stringify({ 'u-1': 'open' }));

    await SettingsService.clearSettings(false); // what plain sign-out clears
    expect(mockStore.has(KEY)).toBe(true);

    const res = await wipeLocalAccount({ logout });
    expect(res.complete).toBe(true);
    expect(mockStore.has(KEY)).toBe(false);
  });

  it('deletes the Settings export files (they hold the user id and email), and only those', async () => {
    const res = await wipeLocalAccount({ logout });
    expect(res.complete).toBe(true);
    expect([...mockFiles].filter((f) => f.includes('footprint-export-'))).toEqual([]);
    expect(mockFiles.has('file:///doc/other-app.json')).toBe(true);
  });

  it('runs the normal logout last', async () => {
    const order = [];
    AsyncStorage.multiRemove.mockImplementationOnce(async () => { order.push('storage'); });
    const lo = jest.fn(async () => { order.push('logout'); });
    await wipeLocalAccount({ logout: lo });
    expect(order[order.length - 1]).toBe('logout');
  });

  it('still logs out and keeps wiping when a step fails, and says so', async () => {
    jest.spyOn(FileService, 'clearAllMedia').mockRejectedValueOnce(new Error('disk'));
    const res = await wipeLocalAccount({ logout });
    expect(res.complete).toBe(false);
    expect(res.failures).toEqual(['clearAllMedia']);
    expect([...mockStore.keys()].filter((k) => k.startsWith('@footprint') && k !== LOOK_KEY)).toEqual([]);
    expect(logout).toHaveBeenCalled();
  });
});

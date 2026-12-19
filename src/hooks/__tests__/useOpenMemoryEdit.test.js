/**
 * 067 whole-branch review, round 2 -- `useOpenMemoryEdit`'s own resolution logic.
 *
 * Round 1 wired this hook into `HomeScreen`/`PersonJournalScreen`/`FamilySummaryScreen` by
 * navigating to Capture with `entry.localId` directly. That was wrong: every entry those three
 * screens render comes from `SocialService.adaptEntry` (via `JournalCalendarService.getDay`/
 * `getPeriod`), which sets `localId: entry.id, serverId: entry.id` -- the *server's* id in both
 * fields, never the device-generated UUID a real local row carries
 * (`JournalRepository.createFromServer` calls `this.generateLocalId()` for that). Capture opens
 * an edit by `JournalService.getEntry(entryLocalId)` -> `getByLocalId` -> `WHERE local_id = ?`,
 * so handing it a server id opened Capture to a guaranteed "there is no memory `<id>` to edit".
 *
 * This file is the hook's own unit coverage for the fix: resolving the real local row
 * (`DatabaseService.getEntryByLocalId` first, `getEntryByServerId` as the fallback every
 * `adaptEntry`-shaped entry actually needs) before anything navigates, and failing closed --
 * same spirit as `JournalScreen`'s `openMemory` falling back to a read-only copy -- when no
 * local row exists at all. `HomeScreen.test.js`'s own new "067 round 2" describe block covers
 * the one seam this file cannot reach: that a real screen actually wires the hook in and a real
 * tap reaches it.
 */

jest.mock('../../services/DatabaseService', () => ({
  DatabaseService: {
    getEntryByLocalId: jest.fn(async () => null),
    getEntryByServerId: jest.fn(async () => null),
  },
}));

jest.mock('../../services/CaptureDraftStore', () => ({
  __esModule: true,
  default: { load: jest.fn(async () => null), discard: jest.fn(async () => {}) },
  DraftSlot: { EDIT: 'edit', NEW: 'new' },
}));

// `isOwnMemory` is a plain, side-effect-free export of `JournalEntryCard.js` -- everything else
// that module pulls in (native maps, media players, the database schema) is irrelevant to this
// hook, but still has to resolve at import time. The same minimal set `JournalEntryCard.map.test.js`
// uses for exactly that reason.
jest.mock('../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../../database', () => ({
  getDatabase: jest.fn(),
  initializeDatabase: jest.fn(),
  getDatabaseStats: jest.fn(),
  clearDatabase: jest.fn(),
}));

import React from 'react';
import { Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { useOpenMemoryEdit } from '../useOpenMemoryEdit';
import { DatabaseService } from '../../services/DatabaseService';
import CaptureDraftStore from '../../services/CaptureDraftStore';

global.IS_REACT_ACT_ENVIRONMENT = true;

const ME = 'u-me';

/** Captures the hook's own `(entry) => Promise<void>` so tests can call it directly. */
let latest = null;
const Probe = ({ navigation, currentUserId }) => {
  latest = useOpenMemoryEdit(navigation, currentUserId);
  return null;
};

let trees = [];
const mount = async (props) => {
  let tree;
  await act(async () => { tree = renderer.create(<Probe {...props} />); });
  trees.push(tree);
  return tree;
};

const openEdit = (entry) => act(async () => { await latest(entry); });

beforeEach(() => {
  DatabaseService.getEntryByLocalId.mockReset().mockResolvedValue(null);
  DatabaseService.getEntryByServerId.mockReset().mockResolvedValue(null);
  CaptureDraftStore.load.mockReset().mockResolvedValue(null);
  CaptureDraftStore.discard.mockReset().mockResolvedValue(undefined);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  Alert.alert.mockRestore();
  trees.forEach((tree) => { try { act(() => tree.unmount()); } catch { /* already gone */ } });
  trees = [];
  latest = null;
});

// ---------------------------------------------------------------------------
// Refusing before any lookup
// ---------------------------------------------------------------------------

describe('refuses before reading anything, same as JournalScreen.openEdit', () => {
  it('refuses a memory with no id at all', async () => {
    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });

    await openEdit({});

    expect(navigate).not.toHaveBeenCalled();
    expect(DatabaseService.getEntryByLocalId).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Could not open that edit',
      expect.stringMatching(/could not be identified/),
    );
  });

  it("refuses somebody else's memory before ever looking up a local row", async () => {
    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });

    await openEdit({ localId: 's-1', serverId: 's-1', userId: 'someone-else' });

    expect(navigate).not.toHaveBeenCalled();
    expect(DatabaseService.getEntryByLocalId).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Could not open that edit',
      expect.stringMatching(/written by somebody else/),
    );
  });
});

// ---------------------------------------------------------------------------
// Resolving the real local row -- the round-2 fix itself
// ---------------------------------------------------------------------------

describe('resolves the real local row before navigating', () => {
  it('uses the local lookup directly when the entry already carries a true local id', async () => {
    DatabaseService.getEntryByLocalId.mockResolvedValue({ localId: 'local-uuid-1', userId: ME });

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'local-uuid-1', serverId: 'server-9', userId: ME });

    expect(DatabaseService.getEntryByLocalId).toHaveBeenCalledWith('local-uuid-1');
    expect(DatabaseService.getEntryByServerId).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'local-uuid-1' });
  });

  it('falls back to the server lookup when the entry\'s "localId" is actually the server id (SocialService.adaptEntry shape)', async () => {
    DatabaseService.getEntryByLocalId.mockResolvedValue(null);
    DatabaseService.getEntryByServerId.mockImplementation(async (serverId) => (
      serverId === 'server-77' ? { localId: 'real-local-99', userId: ME } : null
    ));

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    // adaptEntry's own shape: localId and serverId are the same server id.
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    expect(DatabaseService.getEntryByLocalId).toHaveBeenCalledWith('server-77');
    expect(DatabaseService.getEntryByServerId).toHaveBeenCalledWith('server-77');
    expect(navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'real-local-99' });
  });

  it('fails closed -- no Capture, an explanation instead -- when neither lookup finds a row', async () => {
    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    expect(navigate).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Could not open that edit',
      expect.stringMatching(/hasn.t finished syncing/),
    );
  });

  it('tells the difference between "no local copy" and "could not check" -- a DB read failing outright', async () => {
    DatabaseService.getEntryByLocalId.mockRejectedValue(new Error('db unavailable'));

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    expect(navigate).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Could not open that edit',
      expect.stringMatching(/could not check for a local copy/),
    );
  });
});

// ---------------------------------------------------------------------------
// The unsaved-edit guard, once the real local row is in hand
// ---------------------------------------------------------------------------

describe('the unsaved-draft guard runs against the resolved local id, not the server id', () => {
  const setUpResolvedEntry = () => {
    DatabaseService.getEntryByServerId.mockResolvedValue({ localId: 'real-local-99', userId: ME });
  };

  it('opens straight away when the only unsaved draft is of this very memory', async () => {
    setUpResolvedEntry();
    CaptureDraftStore.load.mockResolvedValue({ entryLocalId: 'real-local-99', pieces: [] });

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'real-local-99' });
  });

  it('asks before discarding a different memory\'s unsaved edit, and opens once the person agrees', async () => {
    setUpResolvedEntry();
    CaptureDraftStore.load.mockResolvedValue({
      entryLocalId: 'some-other-local-id',
      pieces: [{ kind: 'text', content: 'half-written note' }],
    });

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    expect(navigate).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(
      expect.stringMatching(/half-written note/),
      expect.any(String),
      expect.any(Array),
    );

    // Simulate the person choosing "Discard" -- the destructive button Alert.alert was given.
    const buttons = Alert.alert.mock.calls[0][2];
    const discard = buttons.find((b) => b.text === 'Discard');
    await act(async () => { await discard.onPress(); });

    expect(CaptureDraftStore.discard).toHaveBeenCalledWith('edit');
    expect(navigate).toHaveBeenCalledWith('Capture', { mode: 'edit', entryLocalId: 'real-local-99' });
  });

  it('keeps the draft and never navigates when the person keeps the unsaved edit', async () => {
    setUpResolvedEntry();
    CaptureDraftStore.load.mockResolvedValue({
      entryLocalId: 'some-other-local-id',
      pieces: [],
    });

    const navigate = jest.fn();
    await mount({ navigation: { navigate }, currentUserId: ME });
    await openEdit({ localId: 'server-77', serverId: 'server-77', userId: ME });

    const buttons = Alert.alert.mock.calls[0][2];
    const keep = buttons.find((b) => b.text === 'Keep it');
    expect(typeof keep.onPress).not.toBe('function'); // 'cancel' style, no onPress to run

    expect(navigate).not.toHaveBeenCalled();
    expect(CaptureDraftStore.discard).not.toHaveBeenCalled();
  });
});

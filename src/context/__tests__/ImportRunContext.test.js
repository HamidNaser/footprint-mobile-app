/**
 * The app-level import run (080, User Story 3: FR-018, FR-019, FR-020).
 *
 * <p>
 * The run lives above the screens so leaving the Import page does not stop it, and returning
 * shows where it is. One run at a time; Stop is applied once and never during grouping; a
 * sign-out abandons the run so nothing continues under the next person. The runner itself is
 * stood in for here so each phase can be held open; its own rules are pinned in
 * `runPhotoImport.test.js`.
 * </p>
 */
jest.mock('../../utils/runPhotoImport', () => ({ runPhotoImport: jest.fn() }));
jest.mock('expo-media-library/legacy', () => ({ getAssetInfoAsync: jest.fn() }));
jest.mock('../../api/MediaApi', () => ({ __esModule: true, default: { uploadMedia: jest.fn() } }));
jest.mock('../../api/ImportApi', () => ({
  __esModule: true,
  default: {
    createBatch: jest.fn(), registerPhotos: jest.fn(), finalizeBatch: jest.fn(),
    listBatches: jest.fn(), listBatchPhotos: jest.fn(),
  },
}));
jest.mock('../../services/DatabaseService', () => ({
  __esModule: true,
  default: {
    savePhotoMetadata: jest.fn(), confirmPhotoMetadata: jest.fn(),
    saveImportContinue: jest.fn(), readImportContinue: jest.fn(),
    dropImportContinued: jest.fn(), clearImportContinue: jest.fn(),
  },
}));
// The signed-in person, as AuthContext gives it. Changed per test to stand in for a sign-in.
jest.mock('../AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../utils/contentHash', () => ({ contentHash: jest.fn() }));

import React from 'react';
import { act, create } from 'react-test-renderer';
import * as MediaLibrary from 'expo-media-library/legacy';
import ImportApi from '../../api/ImportApi';
import { runPhotoImport } from '../../utils/runPhotoImport';
import * as busy from '../../services/busyRegistry';
import DatabaseService from '../../services/DatabaseService';
import { useAuth } from '../AuthContext';
import { ImportRunProvider, useImportRun, abandonImportRun } from '../ImportRunContext';

/** A runner call held open: the test drives its progress and decides when it ends. */
function holdRunner() {
  const calls = [];
  runPhotoImport.mockImplementation((args) => new Promise((resolve, reject) => {
    // What the device remembered at the moment the runner was handed the run.
    calls.push({ args, resolve, reject, remembered: snapshot() });
  }));
  return calls;
}

/*
 * The device's unfinished-import store, standing in for DatabaseService's four calls with the
 * same rules: per person, a save replaces, `left` is the number of ids still held, a drop
 * removes only the ids given, a clear removes the record.
 */
let store;
function snapshot() {
  return Object.fromEntries([...store].map(([user, r]) => [user, { ...r, ids: [...r.ids].sort() }]));
}
function remember(userId, ids, total, journalId) {
  store.set(userId, { ids: new Set(ids), total, journalId });
}
function fakeStore() {
  store = new Map();
  DatabaseService.saveImportContinue.mockImplementation(async (userId, ids, total, journalId) => {
    remember(userId, ids, total, journalId);
  });
  DatabaseService.readImportContinue.mockImplementation(async (userId) => {
    const r = store.get(userId);
    return r ? { left: r.ids.size, total: r.total, journalId: r.journalId, ids: [...r.ids].sort() } : null;
  });
  DatabaseService.dropImportContinued.mockImplementation(async (userId, ids) => {
    const r = store.get(userId);
    if (r) ids.forEach((id) => r.ids.delete(id));
  });
  DatabaseService.clearImportContinue.mockImplementation(async (userId) => { store.delete(userId); });
}

const signedIn = (id) => useAuth.mockReturnValue({ user: id ? { id } : null });

/** Starts a run and lets the remembering finish, so the runner has been handed it. */
async function begin(args) {
  let started;
  await act(async () => { started = seen.start(args); });
  return started;
}

let seen;
function Consumer() {
  seen = useImportRun();
  return null;
}

function mount(children = <Consumer />) {
  let tree;
  act(() => { tree = create(<ImportRunProvider>{children}</ImportRunProvider>); });
  return tree;
}

const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

/** Mounts and lets the read of the signed-in person's record land. */
async function mountRead(children = <Consumer />) {
  let tree;
  await act(async () => { tree = create(<ImportRunProvider>{children}</ImportRunProvider>); });
  return tree;
}

beforeEach(() => {
  jest.clearAllMocks();
  busy.resetForTests();
  fakeStore();
  signedIn('u1');
  seen = null;
});

describe('ImportRunContext', () => {
  it('starts idle', () => {
    mount();
    expect(seen).toMatchObject({
      running: false, phase: null, progress: null, stopRequested: false, outcome: null, error: null,
    });
  });

  it('runs exactly the chosen photographs into the given journal', async () => {
    const calls = holdRunner();
    mount();

    const started = await begin({ assetIds: ['a', 'b'], journalId: 'j1' });

    expect(started).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toMatchObject({ journalId: 'j1', assetIds: ['a', 'b'] });
    expect(calls[0].args.signal).toEqual({ aborted: false });
    expect(seen).toMatchObject({ running: true, phase: 'starting' });
  });

  it('supplies the real implementations: the library, the import API', async () => {
    const calls = holdRunner();
    mount();
    await begin({ assetIds: ['a'], journalId: 'j1' });

    const { deps } = calls[0].args;
    await deps.assetInfo('a');
    await deps.listBatches('in_progress');
    expect(MediaLibrary.getAssetInfoAsync).toHaveBeenCalledWith('a');
    expect(ImportApi.listBatches).toHaveBeenCalledWith('in_progress');
    expect(typeof deps.buildPhotoMetadata).toBe('function');
  });

  it('shows the progress the run reports, then the outcome', async () => {
    const calls = holdRunner();
    mount();
    await begin({ assetIds: ['a', 'b'], journalId: 'j1' });

    act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));
    expect(seen).toMatchObject({ phase: 'uploading', progress: { done: 1, total: 2 } });

    act(() => calls[0].args.onProgress({ phase: 'grouping', entriesCreated: 1, remaining: 3 }));
    expect(seen).toMatchObject({ phase: 'grouping', progress: { entriesCreated: 1, remaining: 3 } });

    const result = { stopped: false, total: 2, uploaded: 2, entriesCreated: 1 };
    await act(async () => { calls[0].resolve(result); });
    expect(seen).toMatchObject({ running: false, phase: 'done', outcome: result, error: null });
  });

  it('says what failed when the run fails, with its code, and drops the stale upload count', async () => {
    const calls = holdRunner();
    mount();
    await begin({ assetIds: ['a'], journalId: 'j1' });
    act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

    await act(async () => { calls[0].reject(Object.assign(new Error('offline'), { code: 'x-code' })); });
    expect(seen).toMatchObject({ running: false, error: 'offline', errorCode: 'x-code', outcome: null, phase: null, progress: null });
  });

  describe('one run at a time (FR-018)', () => {
    it('refuses a second start while a run is going', async () => {
      const calls = holdRunner();
      mount();

      let second;
      act(() => {
        seen.start({ assetIds: ['a'], journalId: 'j1' });
        second = seen.start({ assetIds: ['b'], journalId: 'j1' });
      });
      await flush();

      expect(second).toBe(false);
      expect(calls).toHaveLength(1);
    });

    it('refuses a second start even from the same render (a double-tap)', async () => {
      const calls = holdRunner();
      mount();
      const { start } = seen;

      act(() => {
        start({ assetIds: ['a'], journalId: 'j1' });
        start({ assetIds: ['a'], journalId: 'j1' });
      });
      await flush();
      expect(calls).toHaveLength(1);
    });

    it('allows a new run once the last has ended, and it starts fresh', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => { seen.stop(); });
      await act(async () => { calls[0].resolve({ stopped: true }); });

      await begin({ assetIds: ['b'], journalId: 'j1' });
      expect(calls).toHaveLength(2);
      expect(calls[1].args.signal).toEqual({ aborted: false });
      expect(seen).toMatchObject({ running: true, outcome: null, error: null, stopRequested: false });
    });
  });

  describe('stop (FR-016, FR-018, Question 14)', () => {
    it('asks the run to stop between photographs', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

      act(() => { seen.stop(); });
      expect(calls[0].args.signal.aborted).toBe(true);
      expect(seen.stopRequested).toBe(true);
    });

    it('a second stop does nothing extra', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

      let first;
      let second;
      act(() => { first = seen.stop(); });
      const after = seen;
      act(() => { second = seen.stop(); });

      expect(first).toBe(true);
      expect(second).toBe(false);
      expect(seen).toBe(after); // nothing changed, not even a re-render's worth
    });

    it('does nothing during grouping', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'grouping', entriesCreated: 0, remaining: 1 }));

      let stopped;
      act(() => { stopped = seen.stop(); });
      expect(stopped).toBe(false);
      expect(calls[0].args.signal.aborted).toBe(false);
      expect(seen.stopRequested).toBe(false);
    });

    it('does nothing when no run is going', () => {
      mount();
      let stopped;
      act(() => { stopped = seen.stop(); });
      expect(stopped).toBe(false);
      expect(seen.stopRequested).toBe(false);
    });
  });

  describe('leaving the page (FR-019)', () => {
    it('keeps the run and its progress when the screen unmounts and comes back', async () => {
      const calls = holdRunner();
      const tree = mount(<Consumer />);
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 2, total: 3 }));

      act(() => { tree.update(<ImportRunProvider>{null}</ImportRunProvider>); });
      seen = null;
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 3, total: 3 }));
      act(() => { tree.update(<ImportRunProvider><Consumer /></ImportRunProvider>); });

      expect(calls[0].args.signal.aborted).toBe(false);
      expect(seen).toMatchObject({ running: true, phase: 'uploading', progress: { done: 3, total: 3 } });
    });
  });

  describe('sign-out (FR-020)', () => {
    it('abandons the run: it is asked to stop and the state goes back to idle', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

      act(() => { abandonImportRun(); });

      expect(calls[0].args.signal.aborted).toBe(true);
      expect(seen).toMatchObject({
        running: false, phase: null, progress: null, stopRequested: false, outcome: null, error: null,
      });
    });

    it('the abandoned run reaches nothing more: no server, no library, no local write', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      const { deps } = calls[0].args;

      act(() => { abandonImportRun(); });

      await expect(deps.assetInfo('a')).rejects.toThrow();
      await expect(deps.registerPhotos('b1', [])).rejects.toThrow();
      await expect(deps.finalizeBatch('b1')).rejects.toThrow();
      await expect(deps.savePhotoMetadata('a', {})).rejects.toThrow();
      expect(MediaLibrary.getAssetInfoAsync).not.toHaveBeenCalled();
      expect(ImportApi.registerPhotos).not.toHaveBeenCalled();
      expect(ImportApi.finalizeBatch).not.toHaveBeenCalled();
    });

    it('what the abandoned run reports later is ignored', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => { abandonImportRun(); });

      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 1 }));
      await act(async () => { calls[0].resolve({ stopped: true, total: 1, uploaded: 1 }); });

      expect(seen).toMatchObject({ running: false, phase: null, progress: null, outcome: null });
    });

    it('a later run is a fresh one, untouched by the abandoned one ending', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => { abandonImportRun(); });

      const started = await begin({ assetIds: ['b'], journalId: 'j2' });
      expect(started).toBe(true);
      expect(calls[1].args).toMatchObject({ journalId: 'j2', assetIds: ['b'] });
      expect(calls[1].args.signal).not.toBe(calls[0].args.signal);
      expect(calls[1].args.signal.aborted).toBe(false);

      await act(async () => { calls[0].reject(new Error('signed out')); });
      act(() => calls[1].args.onProgress({ phase: 'uploading', done: 1, total: 1 }));
      expect(seen).toMatchObject({ running: true, error: null, progress: { done: 1, total: 1 } });

      await act(async () => { calls[1].resolve({ stopped: false, total: 1, uploaded: 1 }); });
      expect(seen).toMatchObject({ running: false, outcome: { uploaded: 1 } });
    });

    it('clears a finished run result at sign-out, so the next person does not see it', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 1 }));
      await act(async () => { calls[0].resolve({ stopped: false, total: 1, uploaded: 1 }); });
      expect(seen.outcome).not.toBeNull();

      act(() => { abandonImportRun(); });

      expect(seen).toMatchObject({
        running: false, phase: null, progress: null, stopRequested: false, outcome: null, error: null, errorCode: null,
      });
    });

    it('clears a failed run error at sign-out', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      await act(async () => { calls[0].reject(Object.assign(new Error('offline'), { code: 'x-code' })); });
      expect(seen.error).toBe('offline');

      act(() => { abandonImportRun(); });

      expect(seen).toMatchObject({ running: false, phase: null, progress: null, outcome: null, error: null, errorCode: null });
    });

    it('does nothing when no run is going', () => {
      mount();
      const before = seen;
      act(() => { abandonImportRun(); });
      expect(seen).toBe(before);
    });
  });

  describe('the busy registry (049)', () => {
    it('is held while the run goes, and let go when it ends', async () => {
      const calls = holdRunner();
      mount();
      expect(busy.isBusy()).toBe(false);

      await begin({ assetIds: ['a'], journalId: 'j1' });
      expect(busy.reasons()).toEqual(['import']);

      await act(async () => { calls[0].resolve({ stopped: false }); });
      expect(busy.isBusy()).toBe(false);
    });

    it('is let go when the run fails', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      await act(async () => { calls[0].reject(new Error('offline')); });
      expect(busy.isBusy()).toBe(false);
    });

    it('is let go at sign-out, and the abandoned run ending does not free the next run\'s hold', async () => {
      const calls = holdRunner();
      mount();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      act(() => { abandonImportRun(); });
      expect(busy.isBusy()).toBe(false);

      await begin({ assetIds: ['b'], journalId: 'j1' });
      await act(async () => { calls[0].resolve({ stopped: true }); });
      await flush();
      expect(busy.reasons()).toEqual(['import']);
    });
  });

  /*
   * 080 T049 (FR-021, FR-023, FR-036, SC-006, US4): the unfinished import is remembered on the
   * device, per person, from the moment Import is pressed until the import is complete.
   */
  describe('the unfinished import (T049)', () => {
    it('remembers the chosen photographs, for the signed-in person, before anything is uploaded', async () => {
      const calls = holdRunner();
      await mountRead();

      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });

      expect(calls[0].remembered).toEqual({ u1: { ids: ['a', 'b', 'c'], total: 3, journalId: 'j1' } });
      expect(DatabaseService.saveImportContinue).toHaveBeenCalledWith('u1', ['a', 'b', 'c'], 3, 'j1');
    });

    it('forgets the photographs the server has registered, page by page', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });

      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });

      expect(snapshot().u1.ids).toEqual(['c']);
      expect(DatabaseService.dropImportContinued).toHaveBeenCalledWith('u1', ['a', 'b']);
    });

    it('a finished, complete run forgets the import: no continue offer afterwards', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });

      await act(async () => {
        calls[0].resolve({ stopped: false, total: 2, uploaded: 2, entriesCreated: 1, incomplete: false });
      });

      expect(store.has('u1')).toBe(false);
      expect(seen.unfinished).toBeNull();
      expect(seen.outcome).toMatchObject({ stopped: false, uploaded: 2 });
    });

    it('a finished run with photographs that failed keeps them: "Continue your import — N left" retries them (FR-021)', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });
      // 'c' failed to upload, so it was never in an accepted page and never dropped.
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });

      await act(async () => {
        calls[0].resolve({
          stopped: false, total: 3, uploaded: 2, failed: 1, entriesCreated: 1, incomplete: false,
        });
      });

      expect(DatabaseService.clearImportContinue).not.toHaveBeenCalled();
      expect(snapshot().u1.ids).toEqual(['c']);
      expect(seen.unfinished).toEqual({ left: 1, total: 3, done: 2, groupingPending: false });
    });

    it('a stopped run keeps what is left, and says how many of the whole choice are done', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a']); });

      await act(async () => {
        calls[0].resolve({ stopped: true, total: 3, uploaded: 1, entriesCreated: 1, incomplete: false });
      });

      expect(snapshot().u1.ids).toEqual(['b', 'c']);
      expect(seen.unfinished).toEqual({ left: 2, total: 3, done: 1, groupingPending: false });
      expect(seen.outcome).toMatchObject({ stopped: true });
    });

    it('waits for the page drops to land before saying what is left', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });
      let land;
      DatabaseService.dropImportContinued.mockImplementationOnce((userId, ids) => new Promise((resolve) => {
        land = () => { ids.forEach((id) => store.get(userId).ids.delete(id)); resolve(); };
      }));

      await act(async () => {
        calls[0].args.onFlushed(['a', 'b']);
        calls[0].resolve({ stopped: true, total: 3, uploaded: 2, incomplete: false });
      });
      expect(seen.running).toBe(true); // not yet: the drop has not landed
      await act(async () => { land(); });

      expect(seen.unfinished).toEqual({ left: 1, total: 3, done: 2, groupingPending: false });
      expect(seen.running).toBe(false);
    });

    it('a run that ends incomplete keeps the record with nothing left to upload: "Finish" (FR-036)', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });

      await act(async () => {
        calls[0].resolve({ stopped: false, total: 2, uploaded: 2, entriesCreated: 1, incomplete: true });
      });

      expect(store.has('u1')).toBe(true);
      expect(seen.unfinished).toEqual({ left: 0, total: 2, done: 2, groupingPending: true });
    });

    it('a run that fails during grouping keeps the record: "Finish"', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });
      act(() => calls[0].args.onProgress({ phase: 'grouping', entriesCreated: 0, remaining: 2 }));

      await act(async () => { calls[0].reject(new Error('offline')); });

      expect(seen.error).toBe('offline');
      expect(seen.unfinished).toEqual({ left: 0, total: 2, done: 2, groupingPending: true });
    });

    it('a run killed during grouping is offered as "Finish" when the app comes back', async () => {
      const calls = holdRunner();
      const tree = await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });
      act(() => calls[0].args.onProgress({ phase: 'grouping', entriesCreated: 0, remaining: 2 }));

      // The app is killed: nothing more is heard from the run. A fresh launch reads the device.
      act(() => tree.unmount());
      await mountRead();

      expect(seen.unfinished).toEqual({ left: 0, total: 2, done: 2, groupingPending: true });
    });

    it('a run that fails before uploading keeps every photograph to continue', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });

      await act(async () => { calls[0].reject(new Error('offline')); });

      expect(seen.unfinished).toEqual({ left: 2, total: 2, done: 0, groupingPending: false });
    });

    it('a stop before the first photograph is a continue with all left, never a "Finish"', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b', 'c'], journalId: 'j1' });

      await act(async () => {
        calls[0].resolve({ stopped: true, total: 3, uploaded: 0, entriesCreated: 0, incomplete: false });
      });

      expect(seen.unfinished).toEqual({ left: 3, total: 3, done: 0, groupingPending: false });
    });

    it('a stopped run with nothing left and grouping done is complete: the record goes', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      await act(async () => { calls[0].args.onFlushed(['a', 'b']); });

      await act(async () => {
        calls[0].resolve({ stopped: true, total: 2, uploaded: 0, skipped: 2, incomplete: false });
      });

      expect(store.has('u1')).toBe(false);
      expect(seen.unfinished).toBeNull();
    });

    it('offers the signed-in person their unfinished import when the run holder starts', async () => {
      remember('u1', ['c', 'd'], 5, 'j9');
      await mountRead();
      expect(seen.unfinished).toEqual({ left: 2, total: 5, done: 3, groupingPending: false });
    });

    it('a continue runs over the remembered photographs only, into the remembered journal', async () => {
      const calls = holdRunner();
      remember('u1', ['c', 'd'], 5, 'j9');
      await mountRead();

      let continued;
      await act(async () => { continued = seen.continueImport(); });

      expect(continued).toBe(true);
      expect(calls[0].args).toMatchObject({ assetIds: ['c', 'd'], journalId: 'j9' });
      // The record is not written again: its total is the whole choice, not what was left.
      expect(DatabaseService.saveImportContinue).not.toHaveBeenCalled();
    });

    it('counts across a continue: N of M is the whole choice', async () => {
      const calls = holdRunner();
      remember('u1', ['c', 'd', 'e'], 5, 'j9');
      await mountRead();
      await act(async () => { seen.continueImport(); });
      await act(async () => { calls[0].args.onFlushed(['c']); });

      await act(async () => {
        calls[0].resolve({ stopped: true, total: 3, uploaded: 1, incomplete: false });
      });

      expect(seen.unfinished).toEqual({ left: 2, total: 5, done: 3, groupingPending: false });
    });

    it('a complete continue forgets the import', async () => {
      const calls = holdRunner();
      remember('u1', ['c'], 5, 'j9');
      await mountRead();
      await act(async () => { seen.continueImport(); });
      await act(async () => { calls[0].args.onFlushed(['c']); });

      await act(async () => { calls[0].resolve({ stopped: false, total: 1, uploaded: 1, incomplete: false }); });

      expect(store.has('u1')).toBe(false);
      expect(seen.unfinished).toBeNull();
    });

    it('there is nothing to continue without a record with photographs left', async () => {
      const calls = holdRunner();
      await mountRead();
      let continued;
      act(() => { continued = seen.continueImport(); });
      expect(continued).toBe(false);

      remember('u1', [], 2, 'j1'); // everything uploaded: that is a Finish, not a Continue
      await mountRead();
      act(() => { continued = seen.continueImport(); });
      expect(continued).toBe(false);
      await flush();
      expect(calls).toHaveLength(0);
    });

    it('a new choice replaces the remembered one', async () => {
      const calls = holdRunner();
      remember('u1', ['old'], 4, 'j0');
      await mountRead();

      await begin({ assetIds: ['x', 'y'], journalId: 'j1' });

      expect(calls[0].remembered.u1).toEqual({ ids: ['x', 'y'], total: 2, journalId: 'j1' });
    });

    it('the abandoned run writes nothing more to the record', async () => {
      const calls = holdRunner();
      await mountRead();
      await begin({ assetIds: ['a', 'b'], journalId: 'j1' });
      act(() => { abandonImportRun(); });

      await act(async () => { calls[0].args.onFlushed(['a']); });
      await act(async () => { calls[0].resolve({ stopped: false, total: 2, uploaded: 2, incomplete: false }); });

      expect(DatabaseService.dropImportContinued).not.toHaveBeenCalled();
      expect(DatabaseService.clearImportContinue).not.toHaveBeenCalled();
    });
  });

  /*
   * 080 T051, the run holder's half (FR-036, FR-024): "Finish your import" runs only the grouping
   * step, and the offer belongs to the person who started the import.
   */
  describe('finishing an import (T051)', () => {
    it('finish runs only the grouping step: nothing chosen, against the remembered journal', async () => {
      const calls = holdRunner();
      remember('u1', [], 3, 'j1');
      await mountRead();
      expect(seen.unfinished).toEqual({ left: 0, total: 3, done: 3, groupingPending: true });

      let finished;
      await act(async () => { finished = seen.finish(); });

      expect(finished).toBe(true);
      expect(calls[0].args).toMatchObject({ assetIds: [], journalId: 'j1' });
      expect(DatabaseService.saveImportContinue).not.toHaveBeenCalled();
    });

    it('the offer is gone once everything is grouped', async () => {
      const calls = holdRunner();
      remember('u1', [], 3, 'j1');
      await mountRead();
      await act(async () => { seen.finish(); });

      await act(async () => { calls[0].resolve({ finishedOnly: true, entriesCreated: 2, incomplete: false }); });

      expect(store.has('u1')).toBe(false);
      expect(seen.unfinished).toBeNull();
      expect(seen.outcome).toMatchObject({ finishedOnly: true, entriesCreated: 2 });
    });

    it('a finish that is still incomplete keeps the offer', async () => {
      const calls = holdRunner();
      remember('u1', [], 3, 'j1');
      await mountRead();
      await act(async () => { seen.finish(); });

      await act(async () => { calls[0].resolve({ finishedOnly: true, entriesCreated: 1, incomplete: true }); });

      expect(seen.unfinished).toEqual({ left: 0, total: 3, done: 3, groupingPending: true });
    });

    it('a finish keeps photographs still waiting to be uploaded, as a continue', async () => {
      const calls = holdRunner();
      remember('u1', ['b'], 3, 'j1');
      await mountRead();
      await act(async () => { seen.finish(); });

      await act(async () => { calls[0].resolve({ finishedOnly: true, entriesCreated: 1, incomplete: false }); });

      expect(seen.unfinished).toEqual({ left: 1, total: 3, done: 2, groupingPending: false });
    });

    it('there is nothing to finish without a record', async () => {
      const calls = holdRunner();
      await mountRead();
      let finished;
      act(() => { finished = seen.finish(); });
      await flush();
      expect(finished).toBe(false);
      expect(calls).toHaveLength(0);
    });

    it('a different signed-in person is not offered it, and cannot continue or finish it', async () => {
      const calls = holdRunner();
      remember('u1', [], 3, 'j1');
      signedIn('u2');
      await mountRead();

      expect(seen.unfinished).toBeNull();
      let finished;
      let continued;
      act(() => { finished = seen.finish(); continued = seen.continueImport(); });
      await flush();
      expect(finished).toBe(false);
      expect(continued).toBe(false);
      expect(calls).toHaveLength(0);
      expect(DatabaseService.readImportContinue).not.toHaveBeenCalledWith('u1');
    });

    it('is read again for whoever signs in, and nobody signed in sees none', async () => {
      remember('u1', ['a'], 2, 'j1');
      const tree = await mountRead();
      expect(seen.unfinished).toMatchObject({ left: 1 });

      signedIn(null);
      await act(async () => { tree.update(<ImportRunProvider><Consumer /></ImportRunProvider>); });
      expect(seen.unfinished).toBeNull();

      signedIn('u2');
      await act(async () => { tree.update(<ImportRunProvider><Consumer /></ImportRunProvider>); });
      expect(seen.unfinished).toBeNull();

      signedIn('u1');
      await act(async () => { tree.update(<ImportRunProvider><Consumer /></ImportRunProvider>); });
      expect(seen.unfinished).toMatchObject({ left: 1 });
    });

    it('a run belongs to the person who started it', async () => {
      holdRunner();
      await mountRead();
      await begin({ assetIds: ['a'], journalId: 'j1' });
      expect([...store.keys()]).toEqual(['u1']);
    });
  });
});

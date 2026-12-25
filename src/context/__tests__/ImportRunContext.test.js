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
  default: { savePhotoMetadata: jest.fn(), confirmPhotoMetadata: jest.fn() },
}));
jest.mock('../../utils/contentHash', () => ({ contentHash: jest.fn() }));

import React from 'react';
import { act, create } from 'react-test-renderer';
import * as MediaLibrary from 'expo-media-library/legacy';
import ImportApi from '../../api/ImportApi';
import { runPhotoImport } from '../../utils/runPhotoImport';
import * as busy from '../../services/busyRegistry';
import { ImportRunProvider, useImportRun, abandonImportRun } from '../ImportRunContext';

/** A runner call held open: the test drives its progress and decides when it ends. */
function holdRunner() {
  const calls = [];
  runPhotoImport.mockImplementation((args) => new Promise((resolve, reject) => {
    calls.push({ args, resolve, reject });
  }));
  return calls;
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

const flush = () => act(async () => { await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  busy.resetForTests();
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

    let started;
    act(() => { started = seen.start({ assetIds: ['a', 'b'], journalId: 'j1' }); });

    expect(started).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].args).toMatchObject({ journalId: 'j1', assetIds: ['a', 'b'] });
    expect(calls[0].args.signal).toEqual({ aborted: false });
    expect(seen).toMatchObject({ running: true, phase: 'starting' });
  });

  it('supplies the real implementations: the library, the import API', async () => {
    const calls = holdRunner();
    mount();
    act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });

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
    act(() => { seen.start({ assetIds: ['a', 'b'], journalId: 'j1' }); });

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
    act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
    act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

    await act(async () => { calls[0].reject(Object.assign(new Error('offline'), { code: 'x-code' })); });
    expect(seen).toMatchObject({ running: false, error: 'offline', errorCode: 'x-code', outcome: null, phase: null, progress: null });
  });

  describe('one run at a time (FR-018)', () => {
    it('refuses a second start while a run is going', () => {
      const calls = holdRunner();
      mount();

      let second;
      act(() => {
        seen.start({ assetIds: ['a'], journalId: 'j1' });
        second = seen.start({ assetIds: ['b'], journalId: 'j1' });
      });

      expect(second).toBe(false);
      expect(calls).toHaveLength(1);
    });

    it('refuses a second start even from the same render (a double-tap)', () => {
      const calls = holdRunner();
      mount();
      const { start } = seen;

      act(() => {
        start({ assetIds: ['a'], journalId: 'j1' });
        start({ assetIds: ['a'], journalId: 'j1' });
      });
      expect(calls).toHaveLength(1);
    });

    it('allows a new run once the last has ended, and it starts fresh', async () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      act(() => { seen.stop(); });
      await act(async () => { calls[0].resolve({ stopped: true }); });

      act(() => { seen.start({ assetIds: ['b'], journalId: 'j1' }); });
      expect(calls).toHaveLength(2);
      expect(calls[1].args.signal).toEqual({ aborted: false });
      expect(seen).toMatchObject({ running: true, outcome: null, error: null, stopRequested: false });
    });
  });

  describe('stop (FR-016, FR-018, Question 14)', () => {
    it('asks the run to stop between photographs', () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a', 'b'], journalId: 'j1' }); });
      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 2 }));

      act(() => { seen.stop(); });
      expect(calls[0].args.signal.aborted).toBe(true);
      expect(seen.stopRequested).toBe(true);
    });

    it('a second stop does nothing extra', () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a', 'b'], journalId: 'j1' }); });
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

    it('does nothing during grouping', () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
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
    it('keeps the run and its progress when the screen unmounts and comes back', () => {
      const calls = holdRunner();
      const tree = mount(<Consumer />);
      act(() => { seen.start({ assetIds: ['a', 'b', 'c'], journalId: 'j1' }); });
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
    it('abandons the run: it is asked to stop and the state goes back to idle', () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a', 'b'], journalId: 'j1' }); });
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
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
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
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      act(() => { abandonImportRun(); });

      act(() => calls[0].args.onProgress({ phase: 'uploading', done: 1, total: 1 }));
      await act(async () => { calls[0].resolve({ stopped: true, total: 1, uploaded: 1 }); });

      expect(seen).toMatchObject({ running: false, phase: null, progress: null, outcome: null });
    });

    it('a later run is a fresh one, untouched by the abandoned one ending', async () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      act(() => { abandonImportRun(); });

      let started;
      act(() => { started = seen.start({ assetIds: ['b'], journalId: 'j2' }); });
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
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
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
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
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

      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      expect(busy.reasons()).toEqual(['import']);

      await act(async () => { calls[0].resolve({ stopped: false }); });
      expect(busy.isBusy()).toBe(false);
    });

    it('is let go when the run fails', async () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      await act(async () => { calls[0].reject(new Error('offline')); });
      expect(busy.isBusy()).toBe(false);
    });

    it('is let go at sign-out, and the abandoned run ending does not free the next run\'s hold', async () => {
      const calls = holdRunner();
      mount();
      act(() => { seen.start({ assetIds: ['a'], journalId: 'j1' }); });
      act(() => { abandonImportRun(); });
      expect(busy.isBusy()).toBe(false);

      act(() => { seen.start({ assetIds: ['b'], journalId: 'j1' }); });
      await act(async () => { calls[0].resolve({ stopped: true }); });
      await flush();
      expect(busy.reasons()).toEqual(['import']);
    });
  });
});

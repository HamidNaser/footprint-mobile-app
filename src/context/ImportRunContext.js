/**
 * The import run, held above the screens (080, User Story 3: FR-015, FR-018, FR-019, FR-020) --
 * the phone twin of the web's `ImportRunProvider`.
 *
 * <p>
 * Leaving the Import page must not stop an import, and coming back must show where it is
 * (FR-019), so the run lives here, mounted once inside `AuthProvider`, not in the screen. The
 * screen calls `start({ assetIds, journalId })` and `stop()` and reads `running`, `phase`,
 * `progress`, `stopRequested`, `outcome`, `error` (data-model.md, "Import run").
 * </p>
 *
 * <ul>
 * <li><b>One run at a time</b> (FR-018). `start` while a run is going is refused and returns
 * false; the check is a ref, so a double-tap within one render is refused too.</li>
 * <li><b>Stop once, and not while grouping</b> (FR-018, Question 14). `stop` sets the runner's
 * signal, read between photographs. A second `stop`, a `stop` during grouping or with nothing
 * running does nothing and returns false.</li>
 * <li><b>Sign-out abandons the run</b> (FR-020). `AuthContext` calls `abandonImportRun()` on
 * logout and on a session that ran out, the same way it clears the chosen set. That bumps a
 * generation: the run's signal is set, every side effect it was given refuses to run from then
 * on (so nothing reaches the server, the library or the local store under the next person), and
 * whatever it reports later is ignored. The state goes back to idle and a later `start` is a
 * fresh run.</li>
 * <li><b>Busy while running</b> (049). The run holds the busy registry so the 20-hour link
 * refresh does not reload the app mid-import; let go in a `finally`, and at sign-out.</li>
 * </ul>
 *
 * <p>
 * The real implementations are supplied here (they were the Import screen's). `expo-media-library`,
 * the APIs, `DatabaseService`, `contentHash` and `photoMetadata` are required <b>lazily, inside
 * each call</b>, not imported at the top: several throw when loaded under jest, and `AuthContext`
 * imports this file for `abandonImportRun` (and `App.js` for the provider), so a top-level import
 * would break every test that loads either.
 * </p>
 */
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { hold as holdBusy } from '../services/busyRegistry';
import { runPhotoImport } from '../utils/runPhotoImport';

const IDLE = Object.freeze({
  running: false,
  phase: null,
  progress: null,
  stopRequested: false,
  outcome: null,
  error: null,
  errorCode: null,
});

/** The mounted providers' abandon handlers. One in the app; a Set so tests may mount more. */
const abandonHandlers = new Set();

/**
 * Abandons a running import (FR-020). Called by `AuthContext` at sign-out. Does nothing when no
 * run is going. Synchronous: by the time it returns, the run can reach nothing more.
 */
export function abandonImportRun() {
  for (const handler of [...abandonHandlers]) handler();
}

/*
 * Lazy, per call: see the header. `getAssetInfoAsync` is the only call that returns EXIF and a
 * readable `localUri`; it takes the id and answers null for one the library no longer holds
 * (FR-033). The `legacy` subpath for the reasons given in ImportScreen.js.
 */
const media = () => require('expo-media-library/legacy');
const importApi = () => require('../api/ImportApi').default;
const mediaApi = () => require('../api/MediaApi').default;
const database = () => require('../services/DatabaseService').default;
const hashFile = (uri) => require('../utils/contentHash').contentHash(uri);
// Pure, but it loads the location service and with it `expo-location`, which fails to load in a
// test that has not set Expo up (App.webAuth.test.js) -- so lazy as well.
const buildPhotoMetadata = (...args) => require('../utils/photoMetadata').buildPhotoMetadata(...args);

/** The real side effects, each refusing to run once `live()` is false (an abandoned run). */
function realDeps(live) {
  const guard = (fn) => async (...args) => {
    if (!live()) throw new Error('This import was abandoned at sign-out.');
    return fn(...args);
  };
  return {
    assetInfo: guard((assetId) => media().getAssetInfoAsync(assetId)),
    hashOf: guard((asset) => hashFile(asset.localUri ?? asset.uri)),
    buildPhotoMetadata,
    uploadImage: guard(({ asset, metadata }) => mediaApi().uploadMedia({
      localUri: asset.localUri ?? asset.uri,
      type: 'image',
      filename: asset.filename,
      width: asset.width,
      height: asset.height,
      photoMetadata: metadata,
    })),
    createBatch: guard((journalId) => importApi().createBatch(journalId)),
    registerPhotos: guard((batchId, photos) => importApi().registerPhotos(batchId, photos)),
    finalizeBatch: guard((batchId) => importApi().finalizeBatch(batchId)),
    listBatches: guard((status) => importApi().listBatches(status)),
    listBatchPhotos: guard((batchId) => importApi().listBatchPhotos(batchId)),
    savePhotoMetadata: guard((assetId, metadata) => database().savePhotoMetadata(assetId, metadata)),
    confirmPhotoMetadata: guard((assetId) => database().confirmPhotoMetadata(assetId)),
  };
}

const ImportRunContext = createContext(null);

export function ImportRunProvider({ children }) {
  const [state, setState] = useState(IDLE);
  const generation = useRef(0);
  // The run going now, or null: { gen, signal, release, phase, stopRequested }. Read by start
  // and stop so a second press within one render is still seen.
  const current = useRef(null);

  const start = useCallback(({ assetIds, journalId } = {}) => {
    if (current.current) return false;

    generation.current += 1;
    const gen = generation.current;
    const live = () => generation.current === gen;
    const run = {
      gen, signal: { aborted: false }, release: holdBusy('import'), phase: 'starting', stopRequested: false,
    };
    current.current = run;
    setState({ ...IDLE, running: true, phase: 'starting' });

    const onProgress = ({ phase, ...rest }) => {
      if (!live() || phase === 'done') return;
      run.phase = phase;
      const progress = phase === 'uploading'
        ? { done: rest.done, total: rest.total }
        : { entriesCreated: rest.entriesCreated, remaining: rest.remaining };
      setState((s) => ({ ...s, phase, progress }));
    };

    (async () => {
      try {
        const outcome = await runPhotoImport({
          journalId, assetIds, signal: run.signal, onProgress, deps: realDeps(live),
        });
        if (live()) setState((s) => ({ ...s, running: false, phase: 'done', outcome }));
      } catch (failure) {
        if (live()) {
          setState((s) => ({
            // progress is reset with phase: a stale upload count beside a null phase would
            // read as a run still uploading.
            ...s, running: false, phase: null, progress: null, error: failure?.message ?? String(failure), errorCode: failure?.code ?? null,
          }));
        }
      } finally {
        run.release(); // idempotent: frees only this run's hold, never the next run's
        if (current.current === run) current.current = null;
      }
    })();

    return true;
  }, []);

  const stop = useCallback(() => {
    const run = current.current;
    if (!run || run.stopRequested || run.phase === 'grouping') return false;
    run.stopRequested = true;
    run.signal.aborted = true;
    setState((s) => ({ ...s, stopRequested: true }));
    return true;
  }, []);

  useEffect(() => {
    const abandon = () => {
      // Always: a run that already ended leaves its outcome / error in state, and that must not
      // reach the next person. Only the signal and the busy hold need a run going.
      generation.current += 1; // the run's side effects and reports are dead from here on
      const run = current.current;
      if (run) {
        run.signal.aborted = true;
        run.release();
        current.current = null;
      }
      setState(IDLE);
    };
    abandonHandlers.add(abandon);
    return () => { abandonHandlers.delete(abandon); };
  }, []);

  const value = useMemo(() => ({ ...state, start, stop }), [state, start, stop]);
  return <ImportRunContext.Provider value={value}>{children}</ImportRunContext.Provider>;
}

/** The app-level import run. Must be read under `ImportRunProvider`. */
export function useImportRun() {
  const value = useContext(ImportRunContext);
  if (!value) throw new Error('useImportRun must be used inside ImportRunProvider.');
  return value;
}

export default ImportRunContext;

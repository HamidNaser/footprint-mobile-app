/**
 * The import run, held above the screens (080, User Story 3: FR-015, FR-018, FR-019, FR-020) --
 * the phone twin of the web's `ImportRunProvider`.
 *
 * <p>
 * Leaving the Import page must not stop an import, and coming back must show where it is
 * (FR-019), so the run lives here, mounted once inside `AuthProvider`, not in the screen. The
 * screen calls `start({ assetIds, journalId })`, `stop()`, `continueImport()` and `finish()`, and
 * reads `running`, `phase`, `progress`, `stopRequested`, `outcome`, `error`, `errorCode` and
 * `unfinished` (data-model.md, "Import run" and "Unfinished import").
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
 * <li><b>The unfinished import is remembered</b> (FR-021 to FR-024, FR-036; data-model.md,
 * "Unfinished import"). `start` writes the chosen ids for the signed-in person before the runner
 * is handed them; each page the server accepts (`onFlushed`) is dropped from the list; the record
 * is forgotten only when a run is complete (not stopped, or stopped with nothing left,
 * `incomplete: false`, and no photograph failed). A stop, an `incomplete` result, a photograph
 * that failed, a failure or a kill keeps it. The screen
 * reads `unfinished` (`{ left, total, done, groupingPending }` or null, the signed-in person's
 * only, read again after every run and whenever the person changes), and calls
 * `continueImport()` (the remembered ids, into the remembered journal) or `finish()` (the grouping
 * step alone: nothing chosen, against the open batch). `total` is the whole choice, so a
 * continue's "N of M" is `done` of `total`.</li>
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
  unfinished: null,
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

/**
 * The journal reads the phone's own copy, which the automatic check refreshes only every five minutes.
 * Lazy like the rest, and never the import's failure: the automatic check still comes.
 */
function fetchNewEntries() {
  try {
    require('../sync/SyncEngine').SyncEngine.sync().catch(() => {});
  } catch {
    // Nothing to do: see above.
  }
}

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

/*
 * The signed-in person, read through `useAuth`. Required lazily for the reason in the header:
 * `AuthContext` imports this file, so a top-level import is a require cycle.
 */
const useSignedInId = () => require('./AuthContext').useAuth()?.user?.id ?? null;

/** The person's record, or null. A record that cannot be read is no offer, never a wrong one. */
async function readRecord(userId) {
  if (!userId) return null;
  try {
    return (await database().readImportContinue(userId)) ?? null;
  } catch {
    return null;
  }
}

/** What the screen shows of a record: "N left" of the whole choice, or "Finish" when none are. */
function offerOf(record) {
  if (!record) return null;
  return {
    left: record.left,
    total: record.total,
    done: Math.max(0, record.total - record.left),
    groupingPending: record.left === 0,
  };
}

/**
 * Whether a run that returned leaves the import complete, so the record can go. A run that
 * uploaded and grouped to the end is; so is a stop that left nothing to upload. A finish (the
 * grouping step alone) completes it only when no photograph is still waiting to be uploaded.
 * A run with photographs that failed is not (FR-021: complete means every photograph uploaded
 * and grouped): the failed ids were never dropped, so "Continue your import" retries them.
 */
function isComplete(outcome, record) {
  if (!outcome || outcome.incomplete) return false;
  if (outcome.failed > 0) return false;
  const nothingLeft = !record || record.left === 0;
  if (outcome.finishedOnly || outcome.stopped) return nothingLeft;
  return true;
}

const ImportRunContext = createContext(null);

export function ImportRunProvider({ children }) {
  const [state, setState] = useState(IDLE);
  const userId = useSignedInId();
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  // Mirrors `state.unfinished`, so continue and finish decide within the render they are pressed.
  const unfinishedRef = useRef(null);
  unfinishedRef.current = state.unfinished;
  const generation = useRef(0);
  // The run going now, or null: { gen, signal, release, phase, stopRequested }. Read by start
  // and stop so a second press within one render is still seen.
  const current = useRef(null);

  /**
   * One run. `prepare(userId, live)` settles what to run (`{ assetIds, journalId }`) and does any
   * remembering first; the runner is handed the run only after it.
   */
  const launch = useCallback((prepare) => {
    if (current.current) return false;

    generation.current += 1;
    const gen = generation.current;
    const live = () => generation.current === gen;
    const owner = userIdRef.current; // the record belongs to who started the run (FR-024)
    const run = {
      gen, signal: { aborted: false }, release: holdBusy('import'), phase: 'starting', stopRequested: false,
    };
    current.current = run;
    setState((s) => ({ ...IDLE, unfinished: s.unfinished, running: true, phase: 'starting' }));

    const onProgress = ({ phase, ...rest }) => {
      if (!live() || phase === 'done') return;
      run.phase = phase;
      const progress = phase === 'uploading'
        ? { done: rest.done, total: rest.total }
        : { entriesCreated: rest.entriesCreated, remaining: rest.remaining };
      setState((s) => ({ ...s, phase, progress }));
    };

    // The drops, in order. Awaited before the run's end is read, so "N left" counts them all.
    let writes = Promise.resolve();
    const onFlushed = (ids) => {
      writes = writes.then(async () => {
        if (!live() || !owner) return;
        await database().dropImportContinued(owner, ids);
      }).catch(() => {
        // The ids stay on the list; a continue skips them by content hash (FR-023).
      });
    };

    /** After the run: forget a complete import, and say what is left. */
    const settle = async (outcome) => {
      await writes;
      if (!live()) return null;
      const record = await readRecord(owner);
      if (!isComplete(outcome, record)) return offerOf(record);
      if (!live()) return null; // signed out during the read: the record is not this run's to touch
      try {
        if (owner) await database().clearImportContinue(owner);
        return null;
      } catch {
        return offerOf(await readRecord(owner));
      }
    };

    (async () => {
      try {
        const { assetIds, journalId } = await prepare(owner, live);
        const outcome = await runPhotoImport({
          journalId, assetIds, signal: run.signal, onProgress, onFlushed, deps: realDeps(live),
        });
        const unfinished = await settle(outcome);
        if (live()) setState((s) => ({ ...s, running: false, phase: 'done', outcome, unfinished }));
        if (live() && outcome?.entriesCreated > 0) fetchNewEntries();
      } catch (failure) {
        const unfinished = await settle(null);
        if (live()) {
          setState((s) => ({
            // progress is reset with phase: a stale upload count beside a null phase would
            // read as a run still uploading.
            ...s,
            running: false,
            phase: null,
            progress: null,
            error: failure?.message ?? String(failure),
            errorCode: failure?.code ?? null,
            unfinished,
          }));
        }
      } finally {
        run.release(); // idempotent: frees only this run's hold, never the next run's
        if (current.current === run) current.current = null;
      }
    })();

    return true;
  }, []);

  /** A new choice: remembered first (replacing any earlier one), then run. */
  const start = useCallback(({ assetIds, journalId } = {}) => launch(async (owner, live) => {
    const ids = Array.isArray(assetIds) ? assetIds : [];
    if (owner && live()) {
      try {
        await database().saveImportContinue(owner, ids, new Set(ids).size, journalId);
      } catch {
        // Not remembering costs the continue offer; refusing would cost the import itself.
      }
    }
    return { assetIds: ids, journalId };
  }), [launch]);

  /** "Continue your import": the remembered photographs only, into the remembered journal. */
  const continueImport = useCallback(() => {
    if (!(unfinishedRef.current?.left > 0)) return false;
    return launch(async (owner) => {
      const record = await readRecord(owner);
      if (!record || record.left === 0) throw new Error('There is no unfinished import to continue.');
      return { assetIds: record.ids, journalId: record.journalId };
    });
  }, [launch]);

  /** "Finish your import" (FR-036): the grouping step alone. Nothing is chosen or uploaded. */
  const finish = useCallback(() => {
    if (!unfinishedRef.current) return false;
    return launch(async (owner) => {
      const record = await readRecord(owner);
      if (!record) throw new Error('There is no unfinished import to finish.');
      return { assetIds: [], journalId: record.journalId };
    });
  }, [launch]);

  const stop = useCallback(() => {
    const run = current.current;
    if (!run || run.stopRequested || run.phase === 'grouping') return false;
    run.stopRequested = true;
    run.signal.aborted = true;
    setState((s) => ({ ...s, stopRequested: true }));
    return true;
  }, []);

  // The signed-in person's record, read whenever the person changes (and at launch). Another
  // person's record is never shown: the offer is cleared first, and a late read for someone who
  // is no longer signed in is dropped (FR-024).
  useEffect(() => {
    let alive = true;
    // Only when something changes: a no-op update still re-renders every reader.
    if (unfinishedRef.current !== null) setState((s) => ({ ...s, unfinished: null }));
    readRecord(userId).then((record) => {
      if (!alive || userIdRef.current !== userId) return;
      const unfinished = offerOf(record);
      if (unfinished !== null || unfinishedRef.current !== null) setState((s) => ({ ...s, unfinished }));
    });
    return () => { alive = false; };
  }, [userId]);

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

  const value = useMemo(
    () => ({ ...state, start, stop, continueImport, finish }),
    [state, start, stop, continueImport, finish],
  );
  return <ImportRunContext.Provider value={value}>{children}</ImportRunContext.Provider>;
}

/** The app-level import run. Must be read under `ImportRunProvider`. */
export function useImportRun() {
  const value = useContext(ImportRunContext);
  if (!value) throw new Error('useImportRun must be used inside ImportRunProvider.');
  return value;
}

export default ImportRunContext;

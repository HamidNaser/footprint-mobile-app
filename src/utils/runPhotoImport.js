/**
 * Bringing a phone's photograph library in (User Story 3, FR-001, FR-009, FR-011).
 *
 * <p>
 * The same contract as the web client's `foot-print-web/src/pages/Import/runImport.js` —
 * create a batch, read each photograph before uploading it, register in pages, then finalize
 * repeatedly until the server says there is nothing ungrouped left. Deliberately so: the
 * grouping, the deduplication and the entry-making are the server's, and two clients that
 * disagree about the sequence would produce two different libraries from the same photographs.
 * </p>
 *
 * <p>
 * What differs is the source. A browser is handed a list of files; a phone is handed the ids of
 * the photographs the person chose (feature 080) and imports exactly those, nothing else. The
 * resume diff is against a set of content hashes, because the server holds no asset ids.
 * </p>
 *
 * <p>
 * <b>Nothing here may import `expo-media-library`, `ApiClient` or `DatabaseService`.</b> All
 * three throw the moment they are loaded under jest, and this is the part with the rules in
 * it. Everything is injected; the screen supplies the real implementations.
 * </p>
 */

/** Registrations per call. Matches the web client's `REGISTRATION_PAGE_SIZE`. */
export const REGISTRATION_PAGE_SIZE = 500;

/**
 * A ceiling on the finalize loop.
 *
 * Not expected to be reached. It exists so a server that never reports completion cannot spin
 * here indefinitely, draining a battery and never returning to the person watching.
 */
export const MAX_FINALIZE_PAGES = 200;

/**
 * The code on the error thrown when an open batch cannot be grouped before a new import starts.
 *
 * An unfinished import is grouped first (FR-036), and a new one does not go on top of it until
 * that has worked: a failure there is thrown, before anything is uploaded. It carries this code
 * (and the original failure as `cause`) so the screen can tell it from any other failure and
 * offer "Finish your import" rather than a bare error.
 */
export const OPEN_BATCH_UNFINISHED = 'open-batch-unfinished';

/** How far back "already uploaded" looks: batches the person started in the last 30 days. */
export const ALREADY_UPLOADED_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The content hashes one batch holds; an unreadable batch holds none as far as we know. */
async function hashesIn(batchId, listBatchPhotos) {
  try {
    const registered = await listBatchPhotos(batchId);
    return (registered?.photos ?? []).map((p) => p.contentHash).filter(Boolean);
  } catch {
    // A batch that cannot be read must not stop somebody importing at all. Falling back to
    // re-offering its photographs costs uploads the server will deduplicate; refusing costs
    // them the feature.
    return [];
  }
}

/**
 * What earlier imports already got through (FR-011, FR-023), read once at the start of a run.
 *
 * <p>
 * The diff is by **content hash**, because it is the only thing the two sides can compare: the
 * server knows media ids for what it holds, and the phone is holding assets it has never
 * uploaded and has no id for.
 * </p>
 *
 * <p>
 * Not the open batch alone. A stopped import is grouped to the end, and the server then marks its
 * batch completed, so after a Stop nothing is open; reading only the open batch would upload the
 * whole choice again. "Already uploaded" is therefore what the open batch holds plus what every
 * batch the person started in the last {@link ALREADY_UPLOADED_DAYS} days holds, completed or not.
 * A batch with no readable `createdAt` is not read (only the open one is, whatever its date).
 * </p>
 */
async function alreadyUploaded(open, { listBatches, listBatchPhotos }) {
  const batchIds = new Set(open ? [open.batchId] : []);

  try {
    const since = Date.now() - ALREADY_UPLOADED_DAYS * DAY_MS;
    for (const batch of (await listBatches()) ?? []) {
      const created = Date.parse(batch?.createdAt);
      if (batch?.batchId && Number.isFinite(created) && created >= since) batchIds.add(batch.batchId);
    }
  } catch {
    // The earlier batches could not be listed. That must not block the import: fall back to the
    // open batch alone. The cost is re-uploading photographs an earlier, finished import already
    // holds, which the server deduplicates at registration.
  }

  const known = new Set();
  for (const batchId of batchIds) {
    for (const hash of await hashesIn(batchId, listBatchPhotos)) known.add(hash);
  }
  return known;
}

/**
 * The finalize loop: repeatedly, until the server says there is nothing ungrouped left. This is
 * the loop the whole import depends on finishing. Returns whether the server still had more.
 */
async function groupAll(batchId, finalizeBatch, summary, onProgress) {
  let pages = 0;
  let hasMore = true;
  while (hasMore && pages < MAX_FINALIZE_PAGES) {
    const page = await finalizeBatch(batchId);
    summary.entriesCreated += page.entriesCreated ?? 0;
    hasMore = Boolean(page.hasMore);
    pages += 1;

    onProgress({
      phase: 'grouping',
      entriesCreated: summary.entriesCreated,
      remaining: page.photosRemaining,
    });
  }
  return hasMore;
}

/**
 * @param {object} args
 * @param {string} args.journalId where the entries go. Settled by `resolveImportJournal`.
 * @param {string[]} args.assetIds the chosen photographs, in the order to upload. Only these
 *   are read and uploaded. Empty means "finish what is open": group an open batch, upload nothing.
 * @param {{ aborted: boolean }} [args.signal] Stop (FR-016), read before each photograph starts,
 *   so the one in flight finishes and no new one starts. Never read during grouping (Question 14):
 *   everything uploaded is registered and grouped all the same (FR-017).
 * @param {(progress: object) => void} [args.onProgress] `{ phase: 'uploading', done, total }` as
 *   each photograph starts; `{ phase: 'grouping', entriesCreated, remaining }`; `{ phase: 'done' }`.
 * @param {(assetIds: string[]) => void} [args.onFlushed] told, after the server accepts each
 *   registration page, the asset ids that page covered, so the continue list can drop them. Ids
 *   skipped since the last page as already uploaded are reported with it (after the
 *   page's own ids), and at the end even when there was nothing left to register.
 * @param {object} args.deps every side effect, injected. `assetInfo(id)` takes an asset id.
 * @returns the summary: `{ stopped, total, uploaded, entriesCreated, registered, duplicates, held,
 *   skipped, failed, incomplete }`. `total` is how many were chosen; `uploaded` how many this run
 *   uploaded (not those skipped as already uploaded, nor those that failed).
 */
export async function runPhotoImport({
  journalId, assetIds = [], signal = { aborted: false }, onProgress = () => {}, onFlushed = () => {}, deps,
}) {
  const {
    assetInfo, hashOf, uploadImage, buildPhotoMetadata,
    createBatch, registerPhotos, finalizeBatch, listBatches, listBatchPhotos,
    savePhotoMetadata, confirmPhotoMetadata,
  } = deps;

  if (!journalId) {
    throw new Error('An import needs a journal to put its entries in.');
  }

  const ids = Array.isArray(assetIds) ? assetIds : [];
  const open = (await listBatches('in_progress').catch(() => []))
    ?.find((b) => b.status === 'in_progress');

  // Nothing chosen: the finish path (FR-036). Group an open batch and upload nothing; with no
  // open batch there is nothing to do, and nothing is created.
  if (ids.length === 0) {
    const finished = { finishedOnly: true, entriesCreated: 0, incomplete: false };
    if (open) {
      finished.incomplete = await groupAll(open.batchId, finalizeBatch, finished, onProgress);
    }
    onProgress({ phase: 'done', ...finished });
    return finished;
  }

  const summary = {
    stopped: false, total: ids.length, uploaded: 0,
    entriesCreated: 0, registered: 0, duplicates: 0, held: 0,
    skipped: 0, failed: 0, incomplete: false,
  };

  // An unfinished import is grouped first, so a later import finishes it (FR-036). Not when the
  // run was stopped before it began: a stop before the first photograph groups nothing. A
  // failure here stops the run before any upload, under a code the screen can recognise.
  if (open && !signal.aborted) {
    try {
      await groupAll(open.batchId, finalizeBatch, summary, onProgress);
    } catch (cause) {
      throw Object.assign(
        new Error('The unfinished import has to be finished before a new one can start.'),
        { code: OPEN_BATCH_UNFINISHED, cause },
      );
    }
  }

  // Read before a new batch is created, so the list holds only earlier imports.
  const known = await alreadyUploaded(open, { listBatches, listBatchPhotos });
  const batchId = open?.batchId ?? (await createBatch(journalId)).batchId;

  let seen = 0;
  let pending = [];
  // Skipped as already uploaded (in the open batch or an earlier one): done, because the server
  // holds them. Reported with the
  // next accepted page (after that page's own ids) so the continue list drops them too, and its
  // "N left" does not over-count after a stop.
  let skippedIds = [];

  /** Register what is queued, and only then let the durable local rows go. */
  const flush = async () => {
    if (pending.length === 0 && skippedIds.length === 0) return;

    if (pending.length > 0) {
      const counts = await registerPhotos(batchId, pending.map((p) => p.registration));
      summary.registered += counts.registered ?? 0;
      summary.duplicates += counts.duplicates ?? 0;
      summary.held += counts.held ?? 0;
    }
    const flushed = [...pending.map((p) => p.assetId), ...skippedIds];

    // Only now. A row confirmed before the server holds it is a row the purge will delete,
    // taking with it the only durable copy of something that cannot be read again.
    for (const { assetId } of pending) {
      // Same reasoning as the save above: a wider net than `.catch()`, because a failure to
      // confirm must not undo a registration the server has already accepted.
      try {
        await confirmPhotoMetadata(assetId);
      } catch {
        // The row stays unconfirmed and the retry path will offer it again, which is the
        // safe direction.
      }
    }

    pending = [];
    skippedIds = [];

    // Told only after the server accepted the page, and only the ids in it: one that failed
    // to upload stays on the continue list. A failure here must not cost the import; the ids
    // then stay on the list, and a continue skips them by content hash.
    try {
      onFlushed(flushed);
    } catch {
      // The safe direction, as above.
    }
  };

  for (const assetId of ids) {
    // Cooperative Stop (FR-016): read before each photograph, so the one in flight has
    // finished and no new one starts. A flush at a page boundary runs before this check, so
    // a stop seen during it is honoured here too.
    if (signal.aborted) {
      summary.stopped = true;
      break;
    }

    seen += 1;
    onProgress({ phase: 'uploading', done: seen, total: ids.length });

    try {
      // Read before uploading: the metadata has to come off the original while the phone
      // still has it. An id the library no longer has (deleted since it was chosen) comes
      // back empty, and counts as one that could not be read (FR-033).
      const full = await assetInfo(assetId);
      if (!full) throw new Error('This photograph is no longer in the library.');

      // Unhashable is not the same as already uploaded. Erring towards re-offering costs
      // an upload the server deduplicates; erring the other way loses a photograph.
      const hash = await hashOf(full).catch(() => null);
      if (hash && known.has(hash)) {
        summary.skipped += 1;
        skippedIds.push(assetId);
        continue;
      }

      const metadata = buildPhotoMetadata(full, { captureRoute: 'import', contentHash: hash });

      /*
       * Durable before the network. The OS kills the app to reclaim memory and anything held
       * only in memory goes with it.
       *
       * A try/catch rather than `.catch()`, deliberately. The intent is that a failed local
       * write never costs the photograph — and `.catch()` only absorbs a rejection, so a
       * synchronous throw (or a stub that returns no promise) escaped to the per-photograph
       * handler and marked the photograph failed, skipping the upload entirely. The net has to
       * be wider than the failure it is there for.
       */
      try {
        await savePhotoMetadata(assetId, metadata);
      } catch {
        // Losing the durable copy is bad; losing the photograph because the copy failed is
        // worse.
      }

      const media = await uploadImage({ asset: full, metadata });
      summary.uploaded += 1;
      pending.push({
        assetId,
        registration: { mediaId: media.mediaId, metadata },
      });
    } catch {
      // One bad photograph out of twenty thousand must not abandon the rest. Counted and
      // reported rather than silently skipped.
      summary.failed += 1;
    }

    if (pending.length >= REGISTRATION_PAGE_SIZE) {
      await flush();
    }
  }

  // `stopped` means the stop left photographs unstarted. A stop pressed during the very last
  // photograph leaves nothing behind, so that run is simply finished: reporting it as stopped
  // would leave a "continue" with nothing in it (spec edge case "Stop at the very end").
  // Whatever was uploaded is registered, stopped or not (FR-017).
  await flush();

  // Stopped before the first photograph started: nothing was uploaded, so nothing is grouped
  // (contract item 5). Otherwise group to the end; a stop does not interrupt grouping.
  if (seen > 0) {
    // Reported rather than thrown: the entries that were created are real and worth keeping,
    // and the person needs to know the rest are not done.
    summary.incomplete = await groupAll(batchId, finalizeBatch, summary, onProgress);
  }

  onProgress({ phase: 'done', ...summary });
  return summary;
}

export default runPhotoImport;

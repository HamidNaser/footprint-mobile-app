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
 * What an interrupted run already got through (FR-011).
 *
 * The diff is by **content hash**, because it is the only thing the two sides can compare: the
 * server knows media ids for what it holds, and the phone is holding assets it has never
 * uploaded and has no id for.
 */
async function alreadyUploaded(open, listBatchPhotos) {
  if (!open) return new Set();

  try {
    const registered = await listBatchPhotos(open.batchId);
    return new Set((registered?.photos ?? []).map((p) => p.contentHash).filter(Boolean));
  } catch {
    // A batch that cannot be read must not stop somebody importing at all. Falling back to
    // re-offering everything costs uploads the server will deduplicate; refusing costs them
    // the feature.
    return new Set();
  }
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
 * @param {(progress: object) => void} [args.onProgress]
 * @param {object} args.deps every side effect, injected. `assetInfo(id)` takes an asset id.
 */
export async function runPhotoImport({ journalId, assetIds = [], onProgress = () => {}, deps }) {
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
    entriesCreated: 0, registered: 0, duplicates: 0, held: 0,
    skipped: 0, failed: 0, incomplete: false,
  };

  // An unfinished import is grouped first, so a later import finishes it (FR-036).
  if (open) {
    await groupAll(open.batchId, finalizeBatch, summary, onProgress);
  }

  const batchId = open?.batchId ?? (await createBatch(journalId)).batchId;
  const known = await alreadyUploaded(open, listBatchPhotos);

  let seen = 0;
  let pending = [];

  /** Register what is queued, and only then let the durable local rows go. */
  const flush = async () => {
    if (pending.length === 0) return;

    const counts = await registerPhotos(batchId, pending.map((p) => p.registration));
    summary.registered += counts.registered ?? 0;
    summary.duplicates += counts.duplicates ?? 0;
    summary.held += counts.held ?? 0;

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
  };

  for (const assetId of ids) {
    seen += 1;
    onProgress({ phase: 'reading', done: seen });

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

  await flush();

  const hasMore = await groupAll(batchId, finalizeBatch, summary, onProgress);

  // Reported rather than thrown: the entries that were created are real and worth keeping,
  // and the person needs to know the rest are not done.
  summary.incomplete = hasMore;

  onProgress({ phase: 'done', ...summary });
  return summary;
}

export default runPhotoImport;

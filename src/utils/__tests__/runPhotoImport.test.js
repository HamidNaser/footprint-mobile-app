import { runPhotoImport, OPEN_BATCH_UNFINISHED, REGISTRATION_PAGE_SIZE } from '../runPhotoImport';

/**
 * Importing a phone's photograph library (User Story 3, FR-001, FR-009, FR-011).
 *
 * <p>
 * The same contract as the web client's `runImport` — create a batch, read each photograph
 * before uploading it, register in pages, then finalize repeatedly until the server says
 * there is nothing ungrouped left — against a different source. A browser is handed files; a
 * phone is handed the ids the person chose (080), and imports exactly those.
 * </p>
 *
 * <p>
 * The failure that matters most is the same one: importing something other than the choice —
 * stopping early and reporting success, or uploading what nobody chose.
 * </p>
 *
 * <p>
 * Everything is injected. Nothing here may import `expo-media-library` or `ApiClient`, both
 * of which throw the moment they load under jest — which is the whole reason this logic is
 * not inside the screen.
 * </p>
 */
const asset = (id) => ({ id, filename: `${id}.HEIC`, mediaType: 'photo' });

/** The chosen photographs (080): the runner is handed ids, and walks only those. */
const CHOSEN = ['a', 'b'];

function deps(overrides = {}) {
  return {
    // 080: `assetInfo` takes an asset id. There is no `listAssets` and no `countVideos` any more:
    // the runner never walks the library, and the video count belongs to the screens (FR-007).
    assetInfo: jest.fn(async (id) => ({ ...asset(id), localUri: `file:///${id}`, exif: { Make: 'Apple' } })),
    hashOf: jest.fn(async (a) => `hash-${a.id}`),
    uploadImage: jest.fn(async (a) => ({ mediaId: `media-${a.asset.id}` })),
    buildPhotoMetadata: jest.fn((a, context) => ({ originalFileName: a.filename, ...context })),
    createBatch: jest.fn(async () => ({ batchId: 'b1' })),
    registerPhotos: jest.fn(async () => ({ registered: 0, duplicates: 0, held: 0 })),
    finalizeBatch: jest.fn(async () => ({ entriesCreated: 0, photosRemaining: 0, hasMore: false })),
    listBatches: jest.fn(async () => []),
    listBatchPhotos: jest.fn(async () => ({ photos: [] })),
    savePhotoMetadata: jest.fn(async () => {}),
    confirmPhotoMetadata: jest.fn(async () => {}),
    ...overrides,
  };
}

const uploadedIds = (d) => d.uploadImage.mock.calls.map(([a]) => a.asset.id);
const OPEN = [{ batchId: 'open-1', status: 'in_progress' }];

describe('runPhotoImport', () => {
  // Replaces "imports every photograph in the library" (the library walk is gone, 080 T016).
  it('uploads exactly the chosen photographs and nothing else', async () => {
    // SC-002: what the person chose is what is imported. A library holding a, b, c and d with
    // a and c chosen uploads a and c, and never reads b or d.
    const d = deps();

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'c'], deps: d });

    expect(d.assetInfo.mock.calls.map(([id]) => id)).toEqual(['a', 'c']);
    expect(uploadedIds(d)).toEqual(['a', 'c']);
    expect(summary.failed).toBe(0);
  });

  // Replaces "keeps asking for pages until the library runs out".
  it.each([[1], [2], [5]])('imports every one of %i chosen photographs, however few', async (n) => {
    // A run that stops early reports success with photographs missing; with a chosen list the
    // whole list is the job, including the smallest choices (SC-002).
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5'].slice(0, n);
    const d = deps({ registerPhotos: jest.fn(async (_b, photos) => ({ registered: photos.length })) });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: ids, deps: d });

    expect(uploadedIds(d)).toEqual(ids);
    expect(summary.registered).toBe(n);
  });

  // Replaces "asks for the next page from where the last one ended".
  it('reads each photograph by its id, in the order given', async () => {
    // The order is the order given: the caller owns it, so a resume's order is stable.
    const d = deps();

    await runPhotoImport({ journalId: 'j1', assetIds: ['c', 'a', 'b'], deps: d });

    expect(d.assetInfo.mock.calls.map(([id]) => id)).toEqual(['c', 'a', 'b']);
    expect(d.savePhotoMetadata.mock.calls.map(([id]) => id)).toEqual(['c', 'a', 'b']);
  });

  it('counts a chosen photograph the library no longer has as failed, and goes on', async () => {
    // FR-033: deleted between choosing and uploading. The library answers null for an id it no
    // longer holds; either way it is one that could not be read, and the rest still go.
    const d = deps({
      assetInfo: jest.fn(async (id) => {
        if (id === 'gone') return null;
        if (id === 'broken') throw new Error('not readable');
        return { ...asset(id), localUri: `file:///${id}` };
      }),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'gone', 'broken', 'b'], deps: d });

    expect(summary.failed).toBe(2);
    expect(uploadedIds(d)).toEqual(['a', 'b']);
    expect(d.savePhotoMetadata.mock.calls.map(([id]) => id)).toEqual(['a', 'b']);
  });

  it('reads a photograph before uploading it', async () => {
    // The metadata has to come off the original while the phone still has it.
    const order = [];
    const d = deps({
      assetInfo: jest.fn(async (id) => { order.push(`read:${id}`); return { ...asset(id), localUri: 'u' }; }),
      uploadImage: jest.fn(async (a) => { order.push(`up:${a.asset.id}`); return { mediaId: 'm' }; }),
    });

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(order.slice(0, 2)).toEqual(['read:a', 'up:a']);
  });

  it('marks these as an import, not a capture', async () => {
    // A photograph pulled out of the camera roll months later was not captured now, and the
    // route is what tells the server which reading of the date to trust.
    const d = deps();

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.buildPhotoMetadata.mock.calls[0][1].captureRoute).toBe('import');
  });

  it('writes what it read to the device before uploading it', async () => {
    /*
     * The durable copy. The OS kills the app to reclaim memory and anything held only in
     * memory goes with it; the photographs worst affected are the ones taken somewhere with
     * no signal, which are the hardest of all to take again.
     */
    const order = [];
    const d = deps({
      savePhotoMetadata: jest.fn(async () => { order.push('save'); }),
      uploadImage: jest.fn(async () => { order.push('upload'); return { mediaId: 'm' }; }),
    });

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(order.slice(0, 2)).toEqual(['save', 'upload']);
  });

  it('only confirms a local row once the server holds it', async () => {
    // Confirming early is what makes the purge throw away the only durable copy.
    const d = deps({ registerPhotos: jest.fn(async () => ({ registered: 2, duplicates: 0, held: 0 })) });

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.confirmPhotoMetadata).toHaveBeenCalledTimes(2);
  });

  it('does not confirm anything when registration fails', async () => {
    const d = deps({ registerPhotos: jest.fn(async () => { throw new Error('offline'); }) });

    await expect(runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d })).rejects.toThrow(/offline/);
    expect(d.confirmPhotoMetadata).not.toHaveBeenCalled();
  });

  it('skips photographs an interrupted run already uploaded', async () => {
    // FR-011. The diff is by content hash, because it is the only thing the two sides can
    // compare — the phone holds assets the server has never seen and has no id for.
    const d = deps({
      listBatches: jest.fn(async () => OPEN),
      listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.uploadImage).toHaveBeenCalledTimes(1);
    expect(d.uploadImage.mock.calls[0][0].asset.id).toBe('b');
    expect(summary.skipped).toBe(1);
  });

  it('continues the open batch rather than starting a second', async () => {
    const d = deps({
      listBatches: jest.fn(async () => OPEN),
    });

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.createBatch).not.toHaveBeenCalled();
    expect(d.registerPhotos.mock.calls[0][0]).toBe('open-1');
  });

  it('re-offers a photograph it cannot hash rather than dropping it', async () => {
    // The server deduplicates a genuine repeat anyway, so being wrong this way costs an
    // upload. Being wrong the other way silently loses a photograph.
    const d = deps({
      hashOf: jest.fn(async () => { throw new Error('unreadable'); }),
      listBatches: jest.fn(async () => OPEN),
      listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
    });

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.uploadImage).toHaveBeenCalledTimes(2);
  });

  /**
   * A failed durable write must not cost the photograph — which is what the guard around it is
   * for, and what it did not do.
   *
   * <p>
   * It was `await savePhotoMetadata(...).catch(() => {})`, which absorbs a rejection and nothing
   * else. A synchronous throw — or a stub returning no promise at all — escaped to the
   * per-photograph handler, so the photograph was counted as failed and <b>never uploaded</b>: the
   * opposite of the intent. Found by a test whose mock returned `undefined`, which is exactly what
   * an over-narrow net looks like from outside.
   * </p>
   */
  it('still uploads the photograph when the durable write throws outright', async () => {
    const d = deps({
      savePhotoMetadata: jest.fn(() => { throw new Error('database is locked'); }),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.uploadImage).toHaveBeenCalledTimes(2);
    expect(summary.failed).toBe(0);
  });

  it('still uploads the photograph when the durable write rejects', async () => {
    const d = deps({
      savePhotoMetadata: jest.fn(async () => { throw new Error('disk full'); }),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.uploadImage).toHaveBeenCalledTimes(2);
    expect(summary.failed).toBe(0);
  });

  it('keeps going when confirming a local row throws', async () => {
    // The row stays unconfirmed and the retry path offers it again, which is the safe
    // direction. Undoing a registration the server already accepted would not be.
    const d = deps({
      confirmPhotoMetadata: jest.fn(() => { throw new Error('database is locked'); }),
      registerPhotos: jest.fn(async () => ({ registered: 2, duplicates: 0, held: 0 })),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(summary.registered).toBe(2);
    expect(summary.failed).toBe(0);
  });

  it('one bad photograph does not abandon the rest', async () => {
    const d = deps({
      uploadImage: jest.fn(async (a) => {
        if (a.asset.id === 'a') throw new Error('upload failed');
        return { mediaId: 'media-b' };
      }),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(summary.failed).toBe(1);
    expect(d.registerPhotos.mock.calls[0][1]).toHaveLength(1);
  });

  it('groups until the server says there is nothing left', async () => {
    const finalizes = [
      { entriesCreated: 2, photosRemaining: 5, hasMore: true },
      { entriesCreated: 3, photosRemaining: 0, hasMore: false },
    ];
    const d = deps({ finalizeBatch: jest.fn(async () => finalizes.shift()) });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.finalizeBatch).toHaveBeenCalledTimes(2);
    expect(summary.entriesCreated).toBe(5);
    expect(summary.incomplete).toBe(false);
  });

  it('reports rather than spins when the server never finishes grouping', async () => {
    const d = deps({
      finalizeBatch: jest.fn(async () => ({ entriesCreated: 1, photosRemaining: 1, hasMore: true })),
    });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(summary.incomplete).toBe(true);
    expect(d.finalizeBatch.mock.calls.length).toBeLessThan(500);
  });

  // Replaces "counts the videos it did not import": the count moved to the screens (FR-007).
  it('leaves the video count to the screens, and never lists the library', async () => {
    // The chooser and Review say "N videos will not be imported" from the library index. A
    // runner that still asked would be a second, disagreeing count; one that still listed the
    // library could upload what nobody chose.
    const d = deps({ countVideos: jest.fn(async () => 37), listAssets: jest.fn() });

    const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

    expect(d.countVideos).not.toHaveBeenCalled();
    expect(d.listAssets).not.toHaveBeenCalled();
    expect(summary).not.toHaveProperty('videos');
    expect(uploadedIds(d)).toEqual(CHOSEN);
  });

  it('says how far along it is', async () => {
    const phases = [];
    const d = deps();

    await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d, onProgress: (p) => phases.push(p.phase) });

    expect(phases).toContain('uploading');
    expect(phases).toContain('grouping');
    expect(phases[phases.length - 1]).toBe('done');
  });

  it('counts each photograph out of the total it was given', async () => {
    // "Uploading N of M" (FR-015) needs the total from the runner, not a guess by the screen.
    const progress = [];
    const d = deps();

    await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'b', 'c'], deps: d, onProgress: (p) => progress.push(p) });

    expect(progress.filter((p) => p.phase === 'uploading')).toEqual([
      { phase: 'uploading', done: 1, total: 3 },
      { phase: 'uploading', done: 2, total: 3 },
      { phase: 'uploading', done: 3, total: 3 },
    ]);
  });

  it('refuses to start without somewhere to put the entries', async () => {
    await expect(runPhotoImport({ journalId: null, assetIds: CHOSEN, deps: deps() }))
      .rejects.toThrow(/journal/i);
  });

  describe('an open batch, and an empty choice (080, FR-036)', () => {
    it('with nothing chosen and no open batch, writes nothing to the server', async () => {
      // Looking for an open batch is a read; nothing is created, uploaded, registered or grouped.
      const d = deps();

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: [], deps: d });

      expect(d.createBatch).not.toHaveBeenCalled();
      expect(d.uploadImage).not.toHaveBeenCalled();
      expect(d.registerPhotos).not.toHaveBeenCalled();
      expect(d.finalizeBatch).not.toHaveBeenCalled();
      expect(d.savePhotoMetadata).not.toHaveBeenCalled();
      expect(summary.entriesCreated).toBe(0);
    });

    it('with nothing chosen and an open batch, only groups it (the finish path)', async () => {
      const finalizes = [
        { entriesCreated: 4, photosRemaining: 3, hasMore: true },
        { entriesCreated: 2, photosRemaining: 0, hasMore: false },
      ];
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        finalizeBatch: jest.fn(async () => finalizes.shift()),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: [], deps: d });

      expect(d.uploadImage).not.toHaveBeenCalled();
      expect(d.assetInfo).not.toHaveBeenCalled();
      expect(d.registerPhotos).not.toHaveBeenCalled();
      expect(d.createBatch).not.toHaveBeenCalled();
      expect(d.finalizeBatch.mock.calls).toEqual([['open-1'], ['open-1']]);
      expect(summary).toEqual({ finishedOnly: true, entriesCreated: 6, incomplete: false });
    });

    it('the finish path says so when the server still has not finished grouping', async () => {
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        finalizeBatch: jest.fn(async () => ({ entriesCreated: 0, photosRemaining: 1, hasMore: true })),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: [], deps: d });

      expect(summary.finishedOnly).toBe(true);
      expect(summary.incomplete).toBe(true);
    });

    it('a run that starts against an open batch groups it first, before any upload', async () => {
      // So a later import finishes an unfinished one.
      const order = [];
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        finalizeBatch: jest.fn(async () => { order.push('group'); return { entriesCreated: 1, photosRemaining: 0, hasMore: false }; }),
        uploadImage: jest.fn(async (a) => { order.push(`up:${a.asset.id}`); return { mediaId: 'm' }; }),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

      expect(order).toEqual(['group', 'up:a', 'up:b', 'group']);
      expect(summary.entriesCreated).toBe(2);
      expect(summary.finishedOnly).toBeUndefined();
    });

    it('a failure grouping the open batch first is a named error, and nothing is uploaded', async () => {
      // FR-036: the open batch must be finished before a new import goes on top of it. The
      // screen needs to tell this apart from any other failure, to offer "Finish your import".
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        finalizeBatch: jest.fn(async () => { throw new Error('offline'); }),
      });

      const failure = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d }).catch((e) => e);

      expect(failure).toBeInstanceOf(Error);
      expect(failure.code).toBe(OPEN_BATCH_UNFINISHED);
      expect(failure.cause?.message).toBe('offline');
      expect(d.uploadImage).not.toHaveBeenCalled();
      expect(d.registerPhotos).not.toHaveBeenCalled();
    });

    it('a run with no open batch does not group before uploading', async () => {
      const order = [];
      const d = deps({
        finalizeBatch: jest.fn(async () => { order.push('group'); return { entriesCreated: 0, hasMore: false }; }),
        uploadImage: jest.fn(async (a) => { order.push(`up:${a.asset.id}`); return { mediaId: 'm' }; }),
      });

      await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

      expect(order).toEqual(['up:a', 'up:b', 'group']);
    });
  });

  describe('stop', () => {
    // FR-016, FR-017, SC-003, US3 scenarios 2 and 3 (contracts/runner-contract.md items 3 to 5).
    const SIX = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'];

    /** Stop is pressed while photograph `id` is uploading: it is in flight when the signal flips. */
    function stopDuring(id, signal, overrides = {}) {
      return deps({
        uploadImage: jest.fn(async (a) => {
          if (a.asset.id === id) signal.aborted = true;
          return { mediaId: `media-${a.asset.id}` };
        }),
        registerPhotos: jest.fn(async (_b, photos) => ({ registered: photos.length, duplicates: 0, held: 0 })),
        ...overrides,
      });
    }

    it('starts no photograph after the one in flight, which finishes', async () => {
      const signal = { aborted: false };
      const d = stopDuring('p3', signal);

      await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, deps: d });

      expect(d.assetInfo.mock.calls.map(([id]) => id)).toEqual(['p1', 'p2', 'p3']);
      expect(uploadedIds(d)).toEqual(['p1', 'p2', 'p3']);
      expect(d.savePhotoMetadata.mock.calls.map(([id]) => id)).toEqual(['p1', 'p2', 'p3']);
    });

    it('registers what was uploaded, and tells onFlushed which photographs it covered', async () => {
      const signal = { aborted: false };
      const onFlushed = jest.fn();
      const d = stopDuring('p3', signal);

      await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, onFlushed, deps: d });

      expect(d.registerPhotos).toHaveBeenCalledTimes(1);
      expect(d.registerPhotos.mock.calls[0][1].map((r) => r.mediaId)).toEqual(['media-p1', 'media-p2', 'media-p3']);
      expect(onFlushed.mock.calls).toEqual([[['p1', 'p2', 'p3']]]);
      expect(d.confirmPhotoMetadata).toHaveBeenCalledTimes(3);
    });

    it('tells onFlushed only the photographs the server accepted', async () => {
      // One that failed to upload is not in the page, so the continue list keeps it.
      const signal = { aborted: false };
      const onFlushed = jest.fn();
      const d = stopDuring('p3', signal, {
        uploadImage: jest.fn(async (a) => {
          if (a.asset.id === 'p2') throw new Error('upload failed');
          if (a.asset.id === 'p3') signal.aborted = true;
          return { mediaId: `media-${a.asset.id}` };
        }),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, onFlushed, deps: d });

      expect(onFlushed.mock.calls).toEqual([[['p1', 'p3']]]);
      expect(summary.failed).toBe(1);
      expect(summary.uploaded).toBe(2);
    });

    it('still groups everything uploaded, to the end; a stop does not interrupt grouping', async () => {
      // FR-017 and Question 14: once grouping starts, the signal is not read.
      const signal = { aborted: false };
      const finalizes = [
        { entriesCreated: 1, photosRemaining: 2, hasMore: true },
        { entriesCreated: 1, photosRemaining: 1, hasMore: true },
        { entriesCreated: 1, photosRemaining: 0, hasMore: false },
      ];
      const d = stopDuring('p3', signal, { finalizeBatch: jest.fn(async () => finalizes.shift()) });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, deps: d });

      expect(d.finalizeBatch).toHaveBeenCalledTimes(3);
      expect(summary.entriesCreated).toBe(3);
      expect(summary.incomplete).toBe(false);
    });

    it('says it stopped, out of how many, and how many were uploaded', async () => {
      const signal = { aborted: false };
      const phases = [];
      const d = stopDuring('p3', signal);

      const summary = await runPhotoImport({
        journalId: 'j1', assetIds: SIX, signal, deps: d, onProgress: (p) => phases.push(p),
      });

      expect(summary).toMatchObject({ stopped: true, total: 6, uploaded: 3, registered: 3, failed: 0 });
      expect(phases[phases.length - 1]).toMatchObject({ phase: 'done', stopped: true, total: 6, uploaded: 3 });
    });

    it('a stop on the last photograph still ends consistently, with the counts', async () => {
      const signal = { aborted: false };
      const d = stopDuring('p6', signal);

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, deps: d });

      expect(uploadedIds(d)).toEqual(SIX);
      expect(d.registerPhotos).toHaveBeenCalledTimes(1);
      expect(d.finalizeBatch).toHaveBeenCalled();
      // Nothing was left unstarted, so the run is simply finished: a "stopped" run with nothing
      // left would offer a continue with nothing in it.
      expect(summary).toMatchObject({ stopped: false, total: 6, uploaded: 6, registered: 6 });
    });

    it('a stop before the first photograph registers nothing, groups nothing, and says nothing was uploaded', async () => {
      const signal = { aborted: true };
      const onFlushed = jest.fn();
      const d = deps();

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, onFlushed, deps: d });

      expect(d.createBatch).toHaveBeenCalledTimes(1);
      expect(d.assetInfo).not.toHaveBeenCalled();
      expect(d.uploadImage).not.toHaveBeenCalled();
      expect(d.registerPhotos).not.toHaveBeenCalled();
      expect(d.finalizeBatch).not.toHaveBeenCalled();
      expect(onFlushed).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ stopped: true, total: 6, uploaded: 0, entriesCreated: 0 });
    });

    it('a stop before the first photograph reuses an open batch rather than starting a second', async () => {
      const signal = { aborted: true };
      const d = deps({ listBatches: jest.fn(async () => OPEN) });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: SIX, signal, deps: d });

      expect(d.createBatch).not.toHaveBeenCalled();
      expect(d.uploadImage).not.toHaveBeenCalled();
      expect(d.finalizeBatch).not.toHaveBeenCalled();
      expect(summary).toMatchObject({ stopped: true, uploaded: 0 });
    });

    it('honours a stop seen at a registration page boundary', async () => {
      // The signal flips while page one is being registered: photograph 501 never starts.
      const ids = Array.from({ length: REGISTRATION_PAGE_SIZE + 2 }, (_, i) => `p${i + 1}`);
      const signal = { aborted: false };
      const onFlushed = jest.fn();
      const d = deps({
        registerPhotos: jest.fn(async (_b, photos) => {
          signal.aborted = true;
          return { registered: photos.length, duplicates: 0, held: 0 };
        }),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: ids, signal, onFlushed, deps: d });

      expect(d.uploadImage).toHaveBeenCalledTimes(REGISTRATION_PAGE_SIZE);
      expect(d.registerPhotos).toHaveBeenCalledTimes(1);
      expect(onFlushed).toHaveBeenCalledTimes(1);
      expect(onFlushed.mock.calls[0][0]).toEqual(ids.slice(0, REGISTRATION_PAGE_SIZE));
      expect(d.finalizeBatch).toHaveBeenCalled();
      expect(summary).toMatchObject({ stopped: true, total: REGISTRATION_PAGE_SIZE + 2, uploaded: REGISTRATION_PAGE_SIZE });
    });

    it('without a stop, tells onFlushed after every accepted page and reports stopped: false', async () => {
      const ids = Array.from({ length: REGISTRATION_PAGE_SIZE + 1 }, (_, i) => `p${i + 1}`);
      const onFlushed = jest.fn();
      const d = deps();

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: ids, signal: { aborted: false }, onFlushed, deps: d });

      expect(onFlushed.mock.calls.map(([page]) => page)).toEqual([
        ids.slice(0, REGISTRATION_PAGE_SIZE),
        ids.slice(REGISTRATION_PAGE_SIZE),
      ]);
      expect(summary).toMatchObject({ stopped: false, total: ids.length, uploaded: ids.length });
    });

    it('does not count a photograph skipped as already uploaded as uploaded now', async () => {
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

      expect(summary).toMatchObject({ stopped: false, total: 2, uploaded: 1, skipped: 1 });
    });

    it('tells onFlushed the photographs skipped as already in the open batch, with the next page', async () => {
      // A skipped photograph is done: the server already holds it. Left off onFlushed, it would
      // stay on the continue list and "N left" would over-count after a stop.
      const onFlushed = jest.fn();
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
      });

      await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, onFlushed, deps: d });

      expect(d.registerPhotos).toHaveBeenCalledTimes(1);
      expect(d.registerPhotos.mock.calls[0][1]).toHaveLength(1);
      expect(onFlushed.mock.calls).toEqual([[['b', 'a']]]);
    });

    it('tells onFlushed the skipped photographs even when nothing was left to register', async () => {
      const onFlushed = jest.fn();
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }, { contentHash: 'hash-b' }] })),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, onFlushed, deps: d });

      expect(d.registerPhotos).not.toHaveBeenCalled();
      expect(onFlushed.mock.calls).toEqual([[['a', 'b']]]);
      expect(summary).toMatchObject({ skipped: 2, uploaded: 0 });
    });

    it('tells onFlushed the skipped photographs before a stop, and not the unstarted ones', async () => {
      const onFlushed = jest.fn();
      const signal = { aborted: false };
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
        hashOf: jest.fn(async (a) => {
          if (a.id === 'b') signal.aborted = true;
          return `hash-${a.id}`;
        }),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'b', 'c'], signal, onFlushed, deps: d });

      expect(summary).toMatchObject({ stopped: true, skipped: 1, uploaded: 1 });
      expect(onFlushed.mock.calls).toEqual([[['b', 'a']]]);
    });

    it('does not tell onFlushed the skipped photographs when the server refuses the page', async () => {
      const onFlushed = jest.fn();
      const d = deps({
        listBatches: jest.fn(async () => OPEN),
        listBatchPhotos: jest.fn(async () => ({ photos: [{ contentHash: 'hash-a' }] })),
        registerPhotos: jest.fn(async () => { throw new Error('offline'); }),
      });

      await expect(runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, onFlushed, deps: d })).rejects.toThrow(/offline/);
      expect(onFlushed).not.toHaveBeenCalled();
    });

    it('tells onFlushed nothing when the server refuses the page', async () => {
      const onFlushed = jest.fn();
      const d = deps({ registerPhotos: jest.fn(async () => { throw new Error('offline'); }) });

      await expect(runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, onFlushed, deps: d })).rejects.toThrow(/offline/);
      expect(onFlushed).not.toHaveBeenCalled();
    });

    it('a failing onFlushed does not stop the import', async () => {
      // The continue list then keeps those ids, which is the safe direction: a continue skips
      // them by content hash.
      const d = deps({ registerPhotos: jest.fn(async (_b, photos) => ({ registered: photos.length })) });

      const summary = await runPhotoImport({
        journalId: 'j1', assetIds: CHOSEN, onFlushed: () => { throw new Error('database is locked'); }, deps: d,
      });

      expect(summary).toMatchObject({ registered: 2, uploaded: 2, failed: 0 });
      expect(d.finalizeBatch).toHaveBeenCalled();
    });
  });

  describe('already uploaded in an earlier import (FR-023, US4 scenario 3)', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString();

    /**
     * The server's list of batches: `in_progress` answers the open batch only, no status answers
     * every batch the person started. A stopped import is grouped to the end, so the server marks
     * its batch `completed` and it is no longer open.
     */
    const batches = (all) => jest.fn(async (status) => (
      status ? all.filter((b) => b.status === status) : all
    ));
    const photosByBatch = (map) => jest.fn(async (batchId) => {
      if (!(batchId in map)) throw new Error(`unexpected read of ${batchId}`);
      return { photos: map[batchId].map((contentHash) => ({ contentHash })) };
    });

    it('a stopped import whose batch came back completed: choosing the same photos again uploads none of those it holds', async () => {
      const onFlushed = jest.fn();
      const d = deps({
        listBatches: batches([{ batchId: 'stopped-1', status: 'completed', createdAt: daysAgo(1) }]),
        listBatchPhotos: photosByBatch({ 'stopped-1': ['hash-a', 'hash-b'] }),
      });

      const summary = await runPhotoImport({
        journalId: 'j1', assetIds: ['a', 'b', 'c'], onFlushed, deps: d,
      });

      expect(uploadedIds(d)).toEqual(['c']);
      expect(summary).toMatchObject({ total: 3, uploaded: 1, skipped: 2 });
      // Nothing is open, so the rest goes into a new batch; the completed one is only read.
      expect(d.createBatch).toHaveBeenCalledTimes(1);
      expect(d.registerPhotos.mock.calls[0][0]).toBe('b1');
      // The skipped ids are done, so the continue list drops them too.
      expect(onFlushed.mock.calls.flat(2).sort()).toEqual(['a', 'b', 'c']);
    });

    it('reads the open batch and every batch started in the last 30 days; uploads still go into the open batch', async () => {
      const d = deps({
        listBatches: batches([
          { batchId: 'open-1', status: 'in_progress', createdAt: daysAgo(3) },
          { batchId: 'recent-1', status: 'completed', createdAt: daysAgo(29) },
          { batchId: 'failed-1', status: 'failed', createdAt: daysAgo(10) },
        ]),
        listBatchPhotos: photosByBatch({ 'open-1': ['hash-a'], 'recent-1': ['hash-b'], 'failed-1': ['hash-c'] }),
      });

      const summary = await runPhotoImport({
        journalId: 'j1', assetIds: ['a', 'b', 'c', 'd'], deps: d,
      });

      expect(uploadedIds(d)).toEqual(['d']);
      expect(summary).toMatchObject({ uploaded: 1, skipped: 3 });
      expect(d.createBatch).not.toHaveBeenCalled();
      expect(d.registerPhotos.mock.calls[0][0]).toBe('open-1');
      // Each batch is read once, even the open one listed twice.
      expect(d.listBatchPhotos.mock.calls.map(([id]) => id).sort()).toEqual(['failed-1', 'open-1', 'recent-1']);
    });

    it('does not read a batch started more than 30 days ago', async () => {
      const d = deps({
        listBatches: batches([
          { batchId: 'old-1', status: 'completed', createdAt: daysAgo(31) },
          { batchId: 'recent-1', status: 'completed', createdAt: daysAgo(2) },
        ]),
        listBatchPhotos: photosByBatch({ 'recent-1': ['hash-b'] }),
      });

      await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'b'], deps: d });

      expect(d.listBatchPhotos.mock.calls.map(([id]) => id)).toEqual(['recent-1']);
      expect(uploadedIds(d)).toEqual(['a']);
    });

    it('a failure to list the earlier batches does not block the import: the open batch alone is read', async () => {
      const d = deps({
        listBatches: jest.fn(async (status) => {
          if (status === 'in_progress') return OPEN;
          throw new Error('network');
        }),
        listBatchPhotos: photosByBatch({ 'open-1': ['hash-a'] }),
      });

      const summary = await runPhotoImport({ journalId: 'j1', assetIds: CHOSEN, deps: d });

      expect(uploadedIds(d)).toEqual(['b']);
      expect(summary).toMatchObject({ uploaded: 1, skipped: 1, failed: 0 });
      expect(d.registerPhotos.mock.calls[0][0]).toBe('open-1');
    });

    it('one earlier batch that cannot be read does not stop the others being skipped', async () => {
      const d = deps({
        listBatches: batches([
          { batchId: 'broken-1', status: 'completed', createdAt: daysAgo(5) },
          { batchId: 'recent-1', status: 'completed', createdAt: daysAgo(6) },
        ]),
        listBatchPhotos: photosByBatch({ 'recent-1': ['hash-b'] }),
      });

      await runPhotoImport({ journalId: 'j1', assetIds: ['a', 'b'], deps: d });

      expect(uploadedIds(d)).toEqual(['a']);
    });

    it('lists the batches only for a choice: the finish path reads no earlier batch', async () => {
      const d = deps({ listBatches: batches(OPEN) });

      await runPhotoImport({ journalId: 'j1', assetIds: [], deps: d });

      expect(d.listBatches.mock.calls).toEqual([['in_progress']]);
      expect(d.listBatchPhotos).not.toHaveBeenCalled();
    });
  });
});

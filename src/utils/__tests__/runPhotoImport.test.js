import { runPhotoImport } from '../runPhotoImport';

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
    // The order is the caller's (oldest first), so a resume's order is stable.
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

    expect(phases).toContain('reading');
    expect(phases).toContain('grouping');
    expect(phases[phases.length - 1]).toBe('done');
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
});

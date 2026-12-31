/**
 * @jest-environment jsdom
 */
// Feature 076 review (FR-008, FR-009, quickstart "Reload / return later"): on the phone browser
// the unsaved capture lives in the REAL web database, `src/database/index.web.js`. It used to
// know nothing of `capture_drafts` -- the INSERT logged "Unknown table" and stored nothing, the
// SELECT answered [] -- so a reload lost the draft and its text, silently. These tests run
// CaptureDraftStore against that real shim (not a mock of it), with a fresh module registry
// standing in for the reload and localStorage kept across it.

jest.mock('expo-file-system/legacy', () => {
  const boom = () => {
    throw new Error('file system must not be used on the web');
  };
  return {
    documentDirectory: null,
    getInfoAsync: jest.fn(boom),
    makeDirectoryAsync: jest.fn(boom),
    copyAsync: jest.fn(boom),
    deleteAsync: jest.fn(boom),
  };
});
jest.mock('../../web/abilities', () => jest.requireActual('../browserAbilities.web'));
// The web build resolves `../database` to index.web.js; jest resolves it to the native file.
jest.mock('../../database', () => jest.requireActual('../../database/index.web'));

const note = { localId: 'n1', kind: 'text', capturedAt: '2026-12-24T10:00:00.000Z', location: null, content: '' };
const photo = {
  localId: 'p1',
  kind: 'photo',
  capturedAt: '2026-12-24T10:00:00.000Z',
  location: null,
  uri: 'blob:http://x/photo',
  width: 10,
  height: 10,
};

/** A page load: every module fresh, the browser's storage untouched. */
const freshPage = () => {
  jest.resetModules();
  const { Platform } = require('react-native');
  Platform.OS = 'web';
  return require('../CaptureDraftStore');
};

let originalOS;
beforeEach(() => {
  window.localStorage.clear();
  originalOS = require('react-native').Platform.OS;
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  require('react-native').Platform.OS = originalOS;
  delete global.fetch;
  jest.restoreAllMocks();
});

describe('an unsaved capture on the phone browser survives a reload', () => {
  it('brings the typed text and the photo back after the page is reloaded', async () => {
    global.fetch = jest.fn(async () => ({ ok: true }));
    let store = freshPage();
    await store.addPiece('new', note);
    store.updateText('new', 'n1', 'The first snow of the year');
    await store.addPiece('new', photo);
    await store.flush('new');

    store = freshPage();
    const draft = await store.load('new');
    expect(draft).not.toBeNull();
    expect(draft.pieces.map((p) => p.localId)).toEqual(['n1', 'p1']);
    expect(draft.pieces[0].content).toBe('The first snow of the year');
    expect(draft.droppedPieces).toBeUndefined();
  });

  it('drops a photo whose blob address died with the old page, and says so once', async () => {
    global.fetch = jest.fn(async (uri) => {
      if (String(uri).startsWith('blob:')) throw new TypeError('Failed to fetch');
      return { ok: true };
    });
    let store = freshPage();
    await store.addPiece('new', note);
    store.updateText('new', 'n1', 'Kept words');
    await store.addPiece('new', photo);
    await store.flush('new');

    store = freshPage();
    const draft = await store.load('new');
    expect(draft.pieces.map((p) => p.localId)).toEqual(['n1']);
    expect(draft.pieces[0].content).toBe('Kept words');
    expect(draft.droppedPieces).toBe(1);
    expect(draft.droppedMessage).toMatch(/photo/i);

    // The stored row lost the dead piece too: the next visit has nothing to report.
    store = freshPage();
    const again = await store.load('new');
    expect(again.pieces.map((p) => p.localId)).toEqual(['n1']);
    expect(again.droppedMessage).toBeUndefined();
  });

  it('keeps one row per slot, and discarding it leaves nothing for the next visit', async () => {
    let store = freshPage();
    await store.addPiece('new', note);
    await store.addPiece('new', { ...note, localId: 'n2' });
    const db = await require('../../database').getDatabase();
    const count = await db.getFirstAsync('SELECT COUNT(*) as count FROM capture_drafts');
    expect(count.count).toBe(1);

    await store.discard('new');
    store = freshPage();
    expect(await store.load('new')).toBeNull();
  });
});

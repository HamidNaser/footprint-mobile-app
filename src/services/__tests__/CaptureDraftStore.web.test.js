/**
 * @jest-environment node
 */
// Feature 076 T027: in a phone browser there is no document directory to copy captured media
// into (it is null). A piece keeps the blob address the browser gave; nothing calls the file system.
import { Platform } from 'react-native';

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

// The browser's wording, as the web build resolves it.
jest.mock('../../web/abilities', () => jest.requireActual('../browserAbilities.web'));

const mockRows = new Map();
const mockStoredRow = (slot, pieces) =>
  mockRows.set(slot, {
    id: slot,
    entry_local_id: null,
    created_at: '2026-11-08T10:00:00.000Z',
    updated_at: '2026-11-08T10:00:00.000Z',
    pieces_json: JSON.stringify(pieces),
    base_updated_at: null,
  });
jest.mock('../../database', () => ({
  getDatabase: async () => ({
    getFirstAsync: async (text, params) => mockRows.get(params?.[0]) ?? null,
    getAllAsync: async () => [],
    runAsync: async (text, params) => {
      if (/INSERT/i.test(text))
        mockRows.set(params[0], {
          id: params[0],
          entry_local_id: params[1],
          created_at: params[2],
          updated_at: params[3],
          pieces_json: params[4],
          base_updated_at: params[5],
        });
      if (/DELETE/i.test(text)) mockRows.clear();
    },
  }),
}));

const FileSystem = require('expo-file-system/legacy');
const store = require('../CaptureDraftStore');

let restore;
beforeEach(() => {
  restore = jest.replaceProperty(Platform, 'OS', 'web');
  mockRows.clear();
});
afterEach(() => restore.restore());

const photo = {
  localId: 'p1',
  kind: 'photo',
  capturedAt: '2026-11-08T10:00:00.000Z',
  location: null,
  uri: 'blob:http://x/abc',
  width: 10,
  height: 10,
};

describe('CaptureDraftStore on the web', () => {
  it('keeps the picked photo at its blob address instead of copying it', async () => {
    const stored = await store.addPiece('new', photo);
    expect(stored.uri).toBe('blob:http://x/abc');
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
    expect(FileSystem.makeDirectoryAsync).not.toHaveBeenCalled();
    expect(FileSystem.getInfoAsync).not.toHaveBeenCalled();
  });

  it('removing a piece, discarding and clearing all never call the file system', async () => {
    await store.addPiece('new', photo);
    await store.removePiece('new', 'p1');
    await store.discard('new');
    await store.clearAllDrafts();
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });

  describe('a draft restored after a reload', () => {
    const note = { localId: 'n1', kind: 'text', capturedAt: '2026-11-08T10:00:00.000Z', location: null, content: 'hello' };
    const dead = { ...photo, localId: 'dead', uri: 'blob:http://x/dead' };
    const alive = { ...photo, localId: 'alive', uri: 'blob:http://x/alive' };
    let fetchSpy;
    beforeEach(() => {
      fetchSpy = jest.fn(async (uri) => {
        if (uri.endsWith('/dead')) throw new TypeError('Failed to fetch');
        return { ok: true };
      });
      global.fetch = fetchSpy;
    });
    afterEach(() => {
      delete global.fetch;
    });

    it('drops a piece whose blob address can no longer be read, and says so in plain words', async () => {
      mockStoredRow('new', [note, dead, alive]);
      const draft = await store.load('new');
      expect(draft.pieces.map((p) => p.localId)).toEqual(['n1', 'alive']);
      expect(draft.droppedPieces).toBe(1);
      expect(draft.droppedMessage).toMatch(/photo/i);
      expect(draft.droppedMessage).toMatch(/choose/i);
    });

    it('says it once: the notice is not kept on the draft, and the stored row loses the dead pieces', async () => {
      mockStoredRow('new', [note, dead, alive]);
      const first = await store.load('new');
      expect(first.droppedPieces).toBe(1);
      expect(JSON.parse(mockRows.get('new').pieces_json).map((p) => p.localId)).toEqual(['n1', 'alive']);
      const second = await store.load('new');
      expect(second.pieces.map((p) => p.localId)).toEqual(['n1', 'alive']);
      expect(second.droppedPieces).toBeUndefined();
      expect(second.droppedMessage).toBeUndefined();
      const afterChange = await store.addPiece('new', { ...note, localId: 'n2' });
      expect(afterChange.localId).toBe('n2');
      const third = await store.load('new');
      expect(third.droppedMessage).toBeUndefined();
    });

    it('keeps the notice for the next load when a first read happened inside addPiece', async () => {
      await store.clearAllDrafts(); // a cold cache, as on a fresh page
      mockStoredRow('new', [note, dead, alive]);
      await store.addPiece('new', { ...note, localId: 'n2' });
      const draft = await store.load('new');
      expect(draft.droppedPieces).toBe(1);
      expect(draft.droppedMessage).toMatch(/photo/i);
      const again = await store.load('new');
      expect(again.droppedMessage).toBeUndefined();
    });

    it('leaves a draft with nothing lost exactly as it was, with no flag', async () => {
      mockStoredRow('new', [note, alive]);
      const draft = await store.load('new');
      expect(draft.pieces).toHaveLength(2);
      expect(draft.droppedPieces).toBeUndefined();
      expect(draft.droppedMessage).toBeUndefined();
    });

    it('never checks text pieces or remote media', async () => {
      mockStoredRow('new', [note, { ...photo, localId: 'r', remote: true, uri: 'https://cdn/x.jpg' }]);
      const draft = await store.load('new');
      expect(draft.pieces).toHaveLength(2);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('does not check anything on iOS and Android', async () => {
      restore.restore();
      restore = jest.replaceProperty(Platform, 'OS', 'ios');
      mockStoredRow('new', [dead]);
      const draft = await store.load('new');
      expect(draft.pieces).toHaveLength(1);
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });
});

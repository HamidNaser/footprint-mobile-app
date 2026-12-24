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

const mockRows = new Map();
jest.mock('../../database', () => ({
  getDatabase: async () => ({
    getFirstAsync: async (text, params) => mockRows.get(params?.[0]) ?? null,
    getAllAsync: async () => [],
    runAsync: async (text, params) => {
      if (/INSERT/i.test(text)) mockRows.set(params[0], { id: params[0] });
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
});

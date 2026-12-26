// Feature 076 T027: in the phone browser a picked photo is a blob address, not a file path, and
// expo-file-system has nothing to read it with. The hash is the same definition, read by fetch.
import { Platform } from 'react-native';

jest.mock('expo-crypto', () => ({
  digest: jest.fn(async () => new Uint8Array(32).buffer),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
jest.mock('expo-file-system/legacy', () => ({
  EncodingType: { Base64: 'base64' },
  readAsStringAsync: jest.fn(() => {
    throw new Error('file system must not be used on the web');
  }),
  getInfoAsync: jest.fn(() => {
    throw new Error('file system must not be used on the web');
  }),
}));

const Crypto = require('expo-crypto');
const { contentHash, HASH_PREFIX_BYTES } = require('../contentHash');

let restore;
beforeEach(() => {
  restore = jest.replaceProperty(Platform, 'OS', 'web');
  Crypto.digest.mockClear();
});
afterEach(() => {
  restore.restore();
  delete global.fetch;
});

const fakeBlob = (size, prefix) => ({
  size,
  slice: jest.fn(() => ({ arrayBuffer: async () => prefix.buffer })),
});

describe('contentHash on the web', () => {
  it('hashes the first bytes plus the exact length, reading the blob with fetch', async () => {
    const blob = fakeBlob(3, new Uint8Array([1, 2, 3]));
    global.fetch = jest.fn(async () => ({ ok: true, blob: async () => blob }));
    const hash = await contentHash('blob:abc');
    expect(global.fetch).toHaveBeenCalledWith('blob:abc');
    expect(blob.slice).toHaveBeenCalledWith(0, 3);
    const message = Crypto.digest.mock.calls[0][1];
    expect(Array.from(message.slice(0, 3))).toEqual([1, 2, 3]);
    expect(Array.from(message.slice(3))).toEqual([0, 0, 0, 0, 0, 0, 0, 3]);
    expect(hash).toBe('0'.repeat(64));
  });

  it('never reads more than the prefix of a big file', async () => {
    const blob = fakeBlob(HASH_PREFIX_BYTES * 4, new Uint8Array(1));
    global.fetch = jest.fn(async () => ({ ok: true, blob: async () => blob }));
    await contentHash('blob:big');
    expect(blob.slice).toHaveBeenCalledWith(0, HASH_PREFIX_BYTES);
  });

  it('says so plainly when the browser cannot hand over the file', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 404 }));
    await expect(contentHash('blob:gone')).rejects.toThrow(/not there/);
  });
});

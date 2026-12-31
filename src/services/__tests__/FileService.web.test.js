// Feature 076 T027: expo-file-system's directories are null in a browser. FileService must not
// build "nullmedia/" paths or call the missing file functions; picked photos stay as blob addresses.
import { Platform } from 'react-native';

jest.mock('expo-file-system/legacy', () => {
  const boom = () => {
    throw new Error('file system must not be used on the web');
  };
  return {
    documentDirectory: null,
    cacheDirectory: null,
    EncodingType: { Base64: 'base64', UTF8: 'utf8' },
    getInfoAsync: jest.fn(boom),
    makeDirectoryAsync: jest.fn(boom),
    copyAsync: jest.fn(boom),
    deleteAsync: jest.fn(boom),
    readDirectoryAsync: jest.fn(boom),
    readAsStringAsync: jest.fn(boom),
  };
});

const FileSystem = require('expo-file-system/legacy');
const { FileService, MediaType } = require('../FileService');

let restore;
beforeEach(() => {
  restore = jest.replaceProperty(Platform, 'OS', 'web');
  FileService.initialized = false;
  global.URL = { revokeObjectURL: jest.fn() };
  global.fetch = jest.fn(async () => ({ ok: true, blob: async () => ({ size: 42 }) }));
});
afterEach(() => {
  restore.restore();
  delete global.fetch;
});

describe('FileService on the web', () => {
  it('initialises without touching the file system', async () => {
    await FileService.initialize();
    expect(FileSystem.getInfoAsync).not.toHaveBeenCalled();
    expect(FileService.initialized).toBe(true);
  });

  it('keeps a picked photo where it is, with its size, instead of copying it', async () => {
    const saved = await FileService.saveFile('blob:abc', MediaType.IMAGE);
    expect(saved.localPath).toBe('blob:abc');
    expect(saved.size).toBe(42);
    expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  });

  it('persist returns the same address', async () => {
    expect(await FileService.persist('blob:abc', MediaType.IMAGE)).toBe('blob:abc');
  });

  it('does not report storage use, listings or cache clearing as errors', async () => {
    expect((await FileService.getStorageUsage()).total).toBe(0);
    expect(await FileService.listFiles(MediaType.IMAGE)).toEqual([]);
    await expect(FileService.clearCache()).resolves.toBeUndefined();
    await expect(FileService.clearAllMedia()).resolves.toBeUndefined();
  });

  it('deleting a blob address frees it rather than calling the file system', async () => {
    await FileService.deleteFile('blob:abc');
    expect(global.URL.revokeObjectURL).toHaveBeenCalledWith('blob:abc');
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });

  it('answers fileExists and getFileInfo from fetch', async () => {
    expect(await FileService.fileExists('blob:abc')).toBe(true);
    expect(await FileService.getFileInfo('blob:abc')).toEqual({ exists: true, size: 42, uri: 'blob:abc' });
    global.fetch = jest.fn(async () => {
      throw new Error('gone');
    });
    expect(await FileService.fileExists('blob:gone')).toBe(false);
    expect(await FileService.getFileInfo('blob:gone')).toBeNull();
  });

  it('reads a blob as base64 through fetch', async () => {
    global.FileReader = class {
      readAsDataURL() {
        this.result = 'data:image/jpeg;base64,QUJD';
        this.onloadend();
      }
    };
    expect(await FileService.readAsBase64('blob:abc')).toBe('QUJD');
  });
});

/**
 * Import hands the upload a photo that is still inside the iPhone's photo library. The upload runs
 * in an iOS background session, which cannot read that file, so it is sent from a copy in the app's
 * own cache and the copy is removed afterwards.
 */
jest.unmock('../MediaApi');
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///app/Library/Caches/',
  documentDirectory: 'file:///app/Documents/',
  FileSystemUploadType: { BINARY_CONTENT: 0 },
  copyAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
  createUploadTask: jest.fn(),
}));

import * as FileSystem from 'expo-file-system/legacy';
import { MediaApi } from '../MediaApi';

const libraryUri = 'file:///var/mobile/Media/DCIM/101APPLE/IMG_1447.HEIC';
const send = (uri) => MediaApi._uploadToS3('https://s3.test/u', uri, 'image/heic', 10);
const sentUri = () => FileSystem.createUploadTask.mock.calls[0][1];

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  FileSystem.createUploadTask.mockReturnValue({ uploadAsync: async () => ({ status: 200 }) });
});

it('sends a photo-library file from a copy in the app cache, then removes the copy', async () => {
  await send(libraryUri);

  const copy = sentUri();
  expect(copy.startsWith(FileSystem.cacheDirectory)).toBe(true);
  expect(copy.endsWith('.HEIC')).toBe(true);
  expect(FileSystem.copyAsync).toHaveBeenCalledWith({ from: libraryUri, to: copy });
  expect(FileSystem.deleteAsync).toHaveBeenCalledWith(copy, { idempotent: true });
});

it('removes the copy when the upload fails', async () => {
  FileSystem.createUploadTask.mockReturnValue({ uploadAsync: async () => ({ status: 500 }) });

  await expect(send(libraryUri)).rejects.toMatchObject({ status: 500 });
  expect(FileSystem.deleteAsync).toHaveBeenCalledWith(sentUri(), { idempotent: true });
});

it.each([
  'file:///app/Library/Caches/ImagePicker/a.jpg',
  'file:///app/Documents/audio/a.m4a',
])('sends a file the app already owns as it is: %s', async (uri) => {
  await send(uri);

  expect(sentUri()).toBe(uri);
  expect(FileSystem.copyAsync).not.toHaveBeenCalled();
  expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
});

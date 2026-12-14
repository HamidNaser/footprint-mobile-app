/**
 * 049 T015 (FR-007): an upload holds the busy registry from its first call to its last, and lets
 * go when it fails too -- so the 20-hour link refresh never remounts a screen mid-upload, and a
 * failed upload never stops the app refreshing for the rest of its life.
 */
jest.unmock('../MediaApi');
jest.mock('expo-file-system/legacy', () => ({ getInfoAsync: jest.fn(), createUploadTask: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}),
}));
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, shouldUploadMedia: jest.fn(async () => true), initialize: jest.fn(async () => {}) },
}));

import { MediaApi } from '../MediaApi';
import { isBusy, reasons, resetForTests } from '../../services/busyRegistry';

const info = { localUri: 'file:///p/1.jpg', type: 'image', entryId: 'e1', filename: '1.jpg' };

beforeEach(() => {
  jest.restoreAllMocks();
  resetForTests();
  jest.spyOn(MediaApi, '_getFileInfo').mockResolvedValue({ exists: true, size: 10 });
  jest.spyOn(MediaApi, '_requestUploadUrl').mockResolvedValue({ uploadUrl: 'https://s3.test/u', s3Key: 'MEDIA/a/1.jpg' });
  jest.spyOn(MediaApi, '_completeUpload').mockResolvedValue({ mediaId: 'm1' });
});

it('holds the registry while the file is being sent, and releases it when done', async () => {
  let busyDuringSend = null;
  jest.spyOn(MediaApi, '_uploadToS3').mockImplementation(async () => { busyDuringSend = reasons(); });

  await MediaApi.uploadMedia(info);

  expect(busyDuringSend).toEqual(['upload']);
  expect(isBusy()).toBe(false);
});

it('releases the registry when the upload fails', async () => {
  jest.spyOn(MediaApi, '_uploadToS3').mockRejectedValue(new Error('network'));

  await expect(MediaApi.uploadMedia(info)).rejects.toThrow('network');
  expect(isBusy()).toBe(false);
});

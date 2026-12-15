/**
 * Feature 042, question 042-Q1 item 4 (review fix): one upload is three calls (ask for a URL, send
 * the file, say it is done). If the signed-in person changes between them, the upload stops: the
 * previous person's photo is never recorded under the new person's account.
 */
jest.unmock('../MediaApi');
jest.mock('expo-file-system/legacy', () => ({ getInfoAsync: jest.fn(), createUploadTask: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}),
}));
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, shouldUploadMedia: jest.fn(async () => true), initialize: jest.fn(async () => {}) },
}));

import { ApiClient, SESSION_CHANGED_CODE } from '../ApiClient';
import { MediaApi } from '../MediaApi';

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenFor = (sub) => `${b64url({ alg: 'HS256' })}.${b64url({ sub })}.sig`;

let token;
beforeEach(() => {
  jest.restoreAllMocks();
  token = tokenFor('user-a');
  jest.spyOn(ApiClient, 'getAccessToken').mockImplementation(() => token);
  jest.spyOn(MediaApi, '_getFileInfo').mockResolvedValue({ exists: true, size: 10 });
  jest.spyOn(MediaApi, '_requestUploadUrl').mockResolvedValue({ uploadUrl: 'https://s3.test/u', s3Key: 'MEDIA/a/1.jpg' });
  jest.spyOn(MediaApi, '_uploadToS3').mockResolvedValue(undefined);
  jest.spyOn(MediaApi, '_completeUpload').mockResolvedValue({ id: 'm1' });
});

const info = { localUri: 'file:///p/1.jpg', type: 'image', entryId: 'e1', filename: '1.jpg' };

it('stops before saying the upload is done when another person signed in meanwhile', async () => {
  MediaApi._uploadToS3.mockImplementation(async () => { token = tokenFor('user-b'); });

  await expect(MediaApi.uploadMedia(info)).rejects.toMatchObject({ code: SESSION_CHANGED_CODE });
  expect(MediaApi._completeUpload).not.toHaveBeenCalled();
});

it('stops before sending the file when the person changed after the URL was issued', async () => {
  MediaApi._requestUploadUrl.mockImplementation(async () => { token = tokenFor('user-b'); return { uploadUrl: 'u', s3Key: 'k' }; });

  await expect(MediaApi.uploadMedia(info)).rejects.toMatchObject({ code: SESSION_CHANGED_CODE });
  expect(MediaApi._uploadToS3).not.toHaveBeenCalled();
});

it('completes normally for the same person', async () => {
  await expect(MediaApi.uploadMedia(info)).resolves.toBeTruthy();
  expect(MediaApi._completeUpload).toHaveBeenCalledTimes(1);
});

/**
 * PeopleApi (feature 052): method, URL, body, and the error status surviving.
 * ApiClient is mocked, as in PlacesApi.test.js.
 */
import { ApiClient, ApiError } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import {
  getPeopleSettings, setPeopleEnabled, getProcessingSummary, getPeople, getPerson, updatePerson,
  mergePerson, splitPerson, forgetPerson, forgetAllPeople, getPersonPhotos, getMediaFaces, updateFace,
} from '../PeopleApi';

jest.mock('../ApiClient', () => {
  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  }
  return {
    ApiError,
    ApiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
  };
});

const base = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

beforeEach(() => {
  Object.values(ApiClient).forEach((f) => f.mockReset().mockResolvedValue({ ok: true }));
});

describe('settings and progress', () => {
  it('reads settings', async () => {
    ApiClient.get.mockResolvedValue({ enabled: false, available: true, answered: false });
    expect(await getPeopleSettings()).toEqual({ enabled: false, available: true, answered: false });
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people/settings`);
  });
  it.each([true, false])('PUTs enabled=%s', async (enabled) => {
    await setPeopleEnabled(enabled);
    expect(ApiClient.put).toHaveBeenCalledWith(`${base}/people/settings`, { enabled });
  });
  it('reads processing progress', async () => {
    await getProcessingSummary();
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people/processing`);
  });
});

describe('people', () => {
  it('lists with no filter', async () => {
    await getPeople();
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people`);
  });
  it('lists with one status', async () => {
    await getPeople('named');
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people?status=named`);
  });
  it('repeats status, never joins it', async () => {
    await getPeople(['unnamed', 'named']);
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people?status=unnamed&status=named`);
  });
  it('treats an empty status list as no filter', async () => {
    await getPeople([]);
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people`);
  });
  it('gets one person', async () => {
    await getPerson('p1');
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/people/p1`);
  });
  it('PATCHes only what is given', async () => {
    await updatePerson('p1', { name: 'Sam' });
    expect(ApiClient.patch).toHaveBeenCalledWith(`${base}/people/p1`, { name: 'Sam' });
    await updatePerson('p1', { status: 'ignored' });
    expect(ApiClient.patch).toHaveBeenLastCalledWith(`${base}/people/p1`, { status: 'ignored' });
  });
  it('merges', async () => {
    await mergePerson('p1', 'p2');
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/people/p1/merge`, { fromPersonId: 'p2' });
  });
  it('splits', async () => {
    await splitPerson('p1', ['f1', 'f2']);
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/people/p1/split`, { faceIds: ['f1', 'f2'] });
  });
  it('forgets one', async () => {
    ApiClient.delete.mockResolvedValue({ forgottenFaces: 3, recognitionEnabled: true });
    expect(await forgetPerson('p1')).toEqual({ forgottenFaces: 3, recognitionEnabled: true });
    expect(ApiClient.delete).toHaveBeenCalledWith(`${base}/people/p1`);
  });
  it('forgets everyone', async () => {
    ApiClient.delete.mockResolvedValue({ forgotten: { people: 2, faces: 9 }, recognitionEnabled: false });
    expect((await forgetAllPeople()).recognitionEnabled).toBe(false);
    expect(ApiClient.delete).toHaveBeenCalledWith(`${base}/people`);
  });
  it('pages a person\'s photos with a cursor', async () => {
    await getPersonPhotos('p1');
    expect(ApiClient.get).toHaveBeenLastCalledWith(`${base}/people/p1/photos`);
    await getPersonPhotos('p1', { cursor: 'abc', limit: 30 });
    expect(ApiClient.get).toHaveBeenLastCalledWith(`${base}/people/p1/photos?cursor=abc&limit=30`);
  });
});

describe('faces', () => {
  it('reads a photo\'s faces', async () => {
    await getMediaFaces('m1');
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/media/m1/faces`);
  });
  it.each([
    [{ action: 'confirm' }],
    [{ action: 'reject' }],
    [{ action: 'reassign', personId: 'p9' }],
  ])('PATCHes a face %j', async (change) => {
    await updateFace('f1', change);
    expect(ApiClient.patch).toHaveBeenCalledWith(`${base}/faces/f1`, change);
  });
});

describe('errors keep their HTTP status', () => {
  it.each([404, 409, 502, 503])('%s', async (status) => {
    ApiClient.put.mockRejectedValue(new ApiError('x', status));
    ApiClient.delete.mockRejectedValue(new ApiError('x', status));
    await expect(setPeopleEnabled(true)).rejects.toMatchObject({ status });
    await expect(forgetAllPeople()).rejects.toMatchObject({ status });
  });
});

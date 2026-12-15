/** 054 T018 -- the privacy-choices calls: routes, bodies, token, errors. */
import {
  getPrivacy, getPlaces, setFindability, setLivesIn, setHiddenDetails, locationCheck,
} from '../PrivacyChoicesService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

const lastCall = () => global.fetch.mock.calls[0];

describe('reads', () => {
  it('getPrivacy GETs me/privacy with the token and returns the body', async () => {
    const body = { findable: null, due: ['findability'], wording: 1 };
    global.fetch.mockResolvedValue(reply(200, body));
    expect(await getPrivacy('tok')).toEqual(body);
    const [url, opts] = lastCall();
    expect(url).toMatch(/\/users\/me\/privacy$/);
    expect(opts.method ?? 'GET').toBe('GET');
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it('getPlaces GETs me/privacy/places', async () => {
    const list = [{ code: 'US-CT', name: 'Connecticut' }];
    global.fetch.mockResolvedValue(reply(200, list));
    expect(await getPlaces('tok')).toEqual(list);
    expect(lastCall()[0]).toMatch(/\/users\/me\/privacy\/places$/);
  });
});

describe('writes', () => {
  it('setFindability PUTs answer and wording 1', async () => {
    global.fetch.mockResolvedValue(reply(200, { findable: true }));
    expect(await setFindability(true, 'tok')).toEqual({ findable: true });
    const [url, opts] = lastCall();
    expect(url).toMatch(/\/users\/me\/privacy\/findability$/);
    expect(opts.method).toBe('PUT');
    expect(JSON.parse(opts.body)).toEqual({ answer: true, wording: 1 });
  });

  it('setLivesIn PUTs the code only', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    await setLivesIn('US-CT', 'tok');
    const [url, opts] = lastCall();
    expect(url).toMatch(/\/users\/me\/privacy\/lives-in$/);
    expect(opts.method).toBe('PUT');
    expect(JSON.parse(opts.body)).toEqual({ code: 'US-CT' });
  });

  it('setHiddenDetails PUTs use and wording 1', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    await setHiddenDetails(false, 'tok');
    const [url, opts] = lastCall();
    expect(url).toMatch(/\/users\/me\/privacy\/hidden-details$/);
    expect(opts.method).toBe('PUT');
    expect(JSON.parse(opts.body)).toEqual({ use: false, wording: 1 });
  });

  it('locationCheck POSTs the code', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    await locationCheck('US-CT', 'tok');
    const [url, opts] = lastCall();
    expect(url).toMatch(/\/users\/me\/privacy\/location-check$/);
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ code: 'US-CT' });
  });
});

describe('errors', () => {
  it('503 privacy_unavailable carries status and code', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'privacy_unavailable' }));
    await expect(getPrivacy('tok')).rejects.toMatchObject({ status: 503, code: 'privacy_unavailable', offline: false });
  });

  it('400 unknown_place carries status and code', async () => {
    global.fetch.mockResolvedValue(reply(400, { code: 'unknown_place' }));
    await expect(setLivesIn('XX', 'tok')).rejects.toMatchObject({ status: 400, code: 'unknown_place' });
  });

  it('400 invalid_request carries status and code', async () => {
    global.fetch.mockResolvedValue(reply(400, { code: 'invalid_request' }));
    await expect(setFindability(true, 'tok')).rejects.toMatchObject({ status: 400, code: 'invalid_request' });
  });

  it('an error body that is not JSON still rejects with status and null code', async () => {
    global.fetch.mockResolvedValue(reply(500));
    await expect(getPrivacy('tok')).rejects.toMatchObject({ status: 500, code: null });
  });

  it('a network failure is marked offline, with no status', async () => {
    global.fetch.mockRejectedValue(new TypeError('Network request failed'));
    await expect(getPrivacy('tok')).rejects.toMatchObject({ offline: true, status: null, code: null });
  });
});

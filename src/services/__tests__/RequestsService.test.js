/** 039 T022 -- the requests calls, against a mocked fetch. */
import { getSummary, getWaiting, respondFamily, respondFriend, dismissNote } from '../RequestsService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});

beforeEach(() => { global.fetch = jest.fn(); });

describe('getSummary', () => {
  it('GETs requests/summary with the token', async () => {
    global.fetch.mockResolvedValue(reply(200, { waitingCount: 3, newest: [{ id: 'a' }], confirmedNotes: [{ linkId: 'l' }] }));
    const s = await getSummary('tok');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/summary');
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(s).toEqual({ waitingCount: 3, newest: [{ id: 'a' }], confirmedNotes: [{ linkId: 'l' }] });
  });
  it('fills missing parts', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getSummary('t')).toEqual({ waitingCount: 0, newest: [], confirmedNotes: [] });
  });
  it('rejects with status and code', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'relationships_unavailable' }));
    await expect(getSummary('t')).rejects.toMatchObject({ status: 503, code: 'relationships_unavailable' });
  });
});

describe('getWaiting', () => {
  it('GETs requests/waiting and returns the list', async () => {
    global.fetch.mockResolvedValue(reply(200, [{ id: '1' }]));
    expect(await getWaiting('t')).toEqual([{ id: '1' }]);
    expect(global.fetch.mock.calls[0][0]).toContain('/users/me/requests/waiting');
  });
  it('a non-list answer is an empty list', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getWaiting('t')).toEqual([]);
  });
});

describe('respond', () => {
  it('respondFamily POSTs accept and word to the invitation', async () => {
    global.fetch.mockResolvedValue(reply(200, { status: 'connected' }));
    const r = await respondFamily('i 1', { accept: true, relationship: 'Parent' }, 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/family/invitations/i%201/respond');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ accept: true, relationship: 'Parent' });
    expect(r).toEqual({ status: 'connected' });
  });
  it('respondFamily passes awaiting_sender and declined through', async () => {
    global.fetch.mockResolvedValue(reply(200, { status: 'awaiting_sender' }));
    expect((await respondFamily('i', { accept: true }, 't')).status).toBe('awaiting_sender');
  });
  it('a 404 rejects with its status', async () => {
    global.fetch.mockResolvedValue(reply(404, {}));
    await expect(respondFamily('i', { accept: false }, 't')).rejects.toMatchObject({ status: 404 });
  });
  it('respondFriend POSTs to the friend request', async () => {
    global.fetch.mockResolvedValue(reply(200, { status: 'declined' }));
    await respondFriend('r1', { accept: false }, 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/friends/requests/r1/respond');
    expect(JSON.parse(opts.body)).toEqual({ accept: false });
  });
});

describe('dismissNote', () => {
  it('POSTs notes/{linkId}/dismiss', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await expect(dismissNote('L1', 't')).resolves.toBeUndefined();
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/notes/L1/dismiss');
    expect(opts.method).toBe('POST');
  });
});

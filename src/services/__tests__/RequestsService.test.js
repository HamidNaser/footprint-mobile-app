/** 039 T022 -- the requests calls, against a mocked fetch. */
import {
  getSummary, getWaiting, respondFamily, respondFriend, dismissNote,
  getSent, getDeclined, withdraw, withdrawInvitation, acceptLater, remove,
} from '../RequestsService';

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

describe('Sent and Declined (T028)', () => {
  it('getSent GETs requests/sent; a non-list is an empty list', async () => {
    global.fetch.mockResolvedValue(reply(200, [{ id: 's1', type: 'id', sentTo: 'USR-4F2K9A' }]));
    expect(await getSent('t')).toEqual([{ id: 's1', type: 'id', sentTo: 'USR-4F2K9A' }]);
    expect(global.fetch.mock.calls[0][0]).toContain('/users/me/requests/sent');
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getSent('t')).toEqual([]);
  });
  it('getDeclined GETs requests/declined', async () => {
    global.fetch.mockResolvedValue(reply(200, [{ id: 'd1' }]));
    expect(await getDeclined('t')).toEqual([{ id: 'd1' }]);
    expect(global.fetch.mock.calls[0][0]).toContain('/users/me/requests/declined');
  });
  it('an unreadable list rejects (never an empty list)', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'relationships_unavailable' }));
    await expect(getSent('t')).rejects.toMatchObject({ status: 503 });
    await expect(getDeclined('t')).rejects.toMatchObject({ status: 503 });
  });
  it('withdraw POSTs {id}/withdraw', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await withdraw('a b', 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/a%20b/withdraw');
    expect(opts.method).toBe('POST');
  });
  it('withdrawInvitation DELETEs users/me/invitations/{id}', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await withdrawInvitation('i1', 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/invitations/i1');
    expect(opts.method).toBe('DELETE');
  });
  it('acceptLater POSTs the word; remove POSTs {id}/remove', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await acceptLater('d1', { relationship: 'Child' }, 't');
    let [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/d1/accept-later');
    expect(JSON.parse(opts.body)).toEqual({ relationship: 'Child' });
    await remove('d1', 't');
    [url, opts] = global.fetch.mock.calls[1];
    expect(url).toContain('/users/me/requests/d1/remove');
    expect(opts.method).toBe('POST');
  });
  it('a 404 on accept-later rejects with its status', async () => {
    global.fetch.mockResolvedValue(reply(404, {}));
    await expect(acceptLater('d1', {}, 't')).rejects.toMatchObject({ status: 404 });
  });
});

describe('blocks (T034)', () => {
  it('block POSTs users/me/blocks/{userId} and resolves on 204', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await expect(require('../RequestsService').block('u 1', 'tok')).resolves.toBeUndefined();
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/blocks/u%201');
    expect(opts.method).toBe('POST');
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });
  it('unblock DELETEs it', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await require('../RequestsService').unblock('u1', 'tok');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/blocks/u1');
    expect(opts.method).toBe('DELETE');
  });
  it('getBlocks GETs the list; a non-list answer is empty', async () => {
    const { getBlocks } = require('../RequestsService');
    global.fetch.mockResolvedValue(reply(200, [{ userId: 'u1', name: 'Tarek', avatarUrl: null, blockedAt: 'x' }]));
    expect(await getBlocks('tok')).toHaveLength(1);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/users\/me\/blocks$/);
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await getBlocks('tok')).toEqual([]);
  });
  it('a failed block rejects with its status', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'relationships_unavailable' }));
    await expect(require('../RequestsService').block('u1', 't')).rejects.toMatchObject({ status: 503 });
  });
});

describe('counter-question answers (T044)', () => {
  const { changeMyWord, letGo } = require('../RequestsService');
  it('changeMyWord POSTs {id}/change-my-word with the word', async () => {
    global.fetch.mockResolvedValue(reply(200, { status: 'connected' }));
    await changeMyWord('a b', { relationship: 'Parent' }, 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/a%20b/change-my-word');
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ relationship: 'Parent' });
  });
  it('changeMyWord rejects with status and code', async () => {
    global.fetch.mockResolvedValue(reply(400, { code: 'word_required' }));
    await expect(changeMyWord('a', {}, 't')).rejects.toMatchObject({ status: 400, code: 'word_required' });
  });
  it('letGo POSTs {id}/let-go', async () => {
    global.fetch.mockResolvedValue(reply(204));
    await letGo('c1', 't');
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/users/me/requests/c1/let-go');
    expect(opts.method).toBe('POST');
  });
});

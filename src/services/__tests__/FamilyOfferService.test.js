/**
 * 066 T017 -- FamilyOfferService: the offers list, sharing in batches, dismissing, and the
 * refresh of local memories. Contract: contracts/api.md.
 */
jest.mock('../../sync', () => ({ SyncEngine: { sync: jest.fn(() => Promise.resolve({ success: true })) } }));

import { SyncEngine } from '../../sync';
import {
  getFamilyOffers, getFamilyOfferPage, shareAll, shareSome, dismissOffer, refreshLocalMemories,
} from '../FamilyOfferService';

const answer = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });
const bodyOf = (i) => JSON.parse(global.fetch.mock.calls[i][1].body);

beforeEach(() => { global.fetch = jest.fn(); jest.clearAllMocks(); });

describe('getFamilyOffers', () => {
  it('reads the offers with the token', async () => {
    global.fetch.mockResolvedValue(answer({ offers: [{ personId: 'p', count: 2, otherCount: 0, dismissed: false }] }));
    const offers = await getFamilyOffers('tok');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/journals\/family-offers$/);
    expect(options.headers.Authorization).toBe('Bearer tok');
    expect(offers).toEqual([{ personId: 'p', count: 2, otherCount: 0, dismissed: false }]);
  });

  it('throws on 503 and on a malformed answer, never an empty list', async () => {
    global.fetch.mockResolvedValue(answer(null, false, 503));
    await expect(getFamilyOffers('tok')).rejects.toThrow();
    global.fetch.mockResolvedValue(answer({ nope: 1 }));
    await expect(getFamilyOffers('tok')).rejects.toThrow();
  });
});

describe('getFamilyOfferPage', () => {
  it('reads a person\'s page, with the cursor when there is one', async () => {
    global.fetch.mockResolvedValue(answer({ offered: [{ entryId: 'a' }], others: [], nextCursor: '100' }));
    const page = await getFamilyOfferPage('u 1', '100', 'tok');
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/journals\/family-offers\/u%201\?cursor=100$/);
    expect(page).toEqual({ offered: [{ entryId: 'a' }], others: [], nextCursor: '100' });
    await getFamilyOfferPage('u1', null, 'tok');
    expect(global.fetch.mock.calls[1][0]).toMatch(/\/family-offers\/u1$/);
  });

  it('throws with the status on 404 and 503, and on a malformed answer', async () => {
    global.fetch.mockResolvedValue(answer(null, false, 404));
    await expect(getFamilyOfferPage('u1', null, 'tok')).rejects.toMatchObject({ status: 404 });
    global.fetch.mockResolvedValue(answer({ offered: 'x' }));
    await expect(getFamilyOfferPage('u1', null, 'tok')).rejects.toThrow();
  });
});

describe('shareAll', () => {
  it('posts with no ids and loops until nothing remains, adding up what was shared', async () => {
    global.fetch
      .mockResolvedValueOnce(answer({ shared: 100, failedIds: [], remaining: 50 }))
      .mockResolvedValueOnce(answer({ shared: 50, failedIds: [], remaining: 0 }));
    const result = await shareAll('u1', 'tok');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(global.fetch.mock.calls[0][0]).toMatch(/\/journals\/family-offers\/u1\/share$/);
    expect(bodyOf(0)).toEqual({});
    expect(result).toEqual({ shared: 150, failedIds: [], remaining: 0 });
  });

  it('stops when a call shares nothing, however much remains', async () => {
    global.fetch.mockResolvedValue(answer({ shared: 0, failedIds: ['a'], remaining: 3 }));
    const result = await shareAll('u1', 'tok');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ shared: 0, failedIds: ['a'], remaining: 3 });
  });

  it('collects failed ids across batches', async () => {
    global.fetch
      .mockResolvedValueOnce(answer({ shared: 97, failedIds: ['a', 'b', 'c'], remaining: 10 }))
      .mockResolvedValueOnce(answer({ shared: 10, failedIds: [], remaining: 0 }));
    expect(await shareAll('u1', 'tok')).toEqual({ shared: 107, failedIds: ['a', 'b', 'c'], remaining: 0 });
  });

  it('a failure part-way throws and says how many had already been shared', async () => {
    global.fetch
      .mockResolvedValueOnce(answer({ shared: 100, failedIds: [], remaining: 50 }))
      .mockRejectedValueOnce(new Error('Network request failed'));
    await expect(shareAll('u1', 'tok')).rejects.toMatchObject({ shared: 100 });
  });

  it('a failure on the first call says nothing was shared', async () => {
    global.fetch.mockResolvedValue(answer(null, false, 500));
    await expect(shareAll('u1', 'tok')).rejects.toMatchObject({ shared: 0 });
  });
});

describe('a memory that keeps failing', () => {
  it('is counted once however many batches re-offer it', async () => {
    global.fetch
      .mockResolvedValueOnce(answer({ shared: 97, failedIds: ['a', 'b', 'c'], remaining: 200 }))
      .mockResolvedValueOnce(answer({ shared: 97, failedIds: ['a', 'b', 'c'], remaining: 103 }))
      .mockResolvedValueOnce(answer({ shared: 6, failedIds: ['a', 'b', 'c'], remaining: 0 }));
    const result = await shareAll('u1', 'tok');
    expect(result.failedIds).toEqual(['a', 'b', 'c']);
    expect(result.shared).toBe(200);
  });
});

describe('shareSome', () => {
  it('posts exactly those ids, in batches of 100', async () => {
    const ids = Array.from({ length: 230 }, (_, i) => `e${i}`);
    global.fetch.mockImplementation(async (u, o) => answer({ shared: JSON.parse(o.body).entryIds.length, failedIds: [], remaining: 0 }));
    const result = await shareSome('u1', ids, 'tok');
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect([0, 1, 2].map((i) => bodyOf(i).entryIds.length)).toEqual([100, 100, 30]);
    expect(result).toEqual({ shared: 230, failedIds: [] });
  });
});

describe('shareSome failing part-way', () => {
  it('records the ids of the batches that did go through', async () => {
    const ids = Array.from({ length: 150 }, (_, i) => `e${i}`);
    global.fetch
      .mockResolvedValueOnce(answer({ shared: 99, failedIds: ['e5'], remaining: 0 }))
      .mockRejectedValueOnce(new Error('Network request failed'));
    const error = await shareSome('u1', ids, 'tok').catch((e) => e);
    expect(error.shared).toBe(99);
    expect(error.sharedIds).toHaveLength(99);
    expect(error.sharedIds).not.toContain('e5');
    expect(error.sharedIds).not.toContain('e120');
  });
});

describe('dismissOffer', () => {
  it('posts the dismissal and accepts 204', async () => {
    global.fetch.mockResolvedValue({ ok: true, status: 204, json: async () => { throw new Error('empty'); } });
    await dismissOffer('u1', 'tok');
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/journals\/family-offers\/u1\/dismiss$/);
    expect(options.method).toBe('POST');
  });

  it('throws when the server refuses', async () => {
    global.fetch.mockResolvedValue(answer(null, false, 500));
    await expect(dismissOffer('u1', 'tok')).rejects.toThrow();
  });
});

describe('refreshLocalMemories', () => {
  it('asks the sync engine to sync, and never throws', async () => {
    await refreshLocalMemories();
    expect(SyncEngine.sync).toHaveBeenCalledTimes(1);
    SyncEngine.sync.mockRejectedValueOnce(new Error('boom'));
    await expect(refreshLocalMemories()).resolves.toBeUndefined();
  });
});

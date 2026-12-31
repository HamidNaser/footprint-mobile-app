/**
 * EventsApi, event memories (feature 070 T043): the four calls under events/{id}/memories.
 * ApiClient is mocked, as in EventsApi.test.js.
 */
import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { EventsApi } from '../EventsApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));

const base = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}`;

const apiMemory = (id, extra = {}) => ({
  id,
  date: '2026-12-06',
  createdAt: '2026-12-07T10:00:00Z',
  userId: 'u1',
  author: { id: 'u1', name: 'Mira' },
  isMine: false,
  contentBlocks: [{ id: `${id}-b`, type: 'photo', media: [{ id: `${id}-m`, url: `https://img/${id}.jpg` }] }],
  ...extra,
});

beforeEach(() => {
  Object.values(ApiClient).forEach((f) => f.mockReset().mockResolvedValue(null));
});

describe('getEventMemories', () => {
  it('GETs events/{id}/memories with limit and cursor and maps the page', async () => {
    ApiClient.get.mockResolvedValue({
      total: 7,
      items: [apiMemory('m1', { isMine: true, eventAudience: 'chosen' }), apiMemory('m2')],
      nextCursor: 'c2',
    });
    const page = await EventsApi.getEventMemories('e1', { limit: 20, cursor: 'c1' });
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/events/e1/memories?limit=20&cursor=c1`);
    expect(page.total).toBe(7);
    expect(page.nextCursor).toBe('c2');
    expect(page.items).toHaveLength(2);
    expect(page.items[0]).toMatchObject({ serverId: 'm1', isMine: true, eventAudience: 'chosen' });
    expect(page.items[1]).toMatchObject({ serverId: 'm2', isMine: false, eventAudience: null });
  });

  it('sends no query when none is given, and encodes the id', async () => {
    ApiClient.get.mockResolvedValue({ total: 0, items: [], nextCursor: null });
    await EventsApi.getEventMemories('a/b');
    expect(ApiClient.get).toHaveBeenCalledWith(`${base}/events/a%2Fb/memories`);
  });

  it('maps an empty answer to no memories, never a guess', async () => {
    ApiClient.get.mockResolvedValue({});
    expect(await EventsApi.getEventMemories('e1')).toEqual({ total: 0, items: [], nextCursor: null });
  });

  it('lets a 404 and a 503 through untouched', async () => {
    const notFound = Object.assign(new Error('x'), { status: 404 });
    ApiClient.get.mockRejectedValueOnce(notFound);
    await expect(EventsApi.getEventMemories('e1')).rejects.toBe(notFound);
    const unavailable = Object.assign(new Error('x'), { status: 503, code: 'relationships_unavailable' });
    ApiClient.get.mockRejectedValueOnce(unavailable);
    await expect(EventsApi.getEventMemories('e1')).rejects.toBe(unavailable);
  });
});

describe('addEventMemories', () => {
  it('POSTs the ids, the audience and the chosen people, and returns the added ids', async () => {
    ApiClient.post.mockResolvedValue({ added: ['m1', 'm2'] });
    const added = await EventsApi.addEventMemories('e1', { entryIds: ['m1', 'm2'], audience: 'chosen', chosenIds: ['u2'] });
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/e1/memories`, {
      entryIds: ['m1', 'm2'], audience: 'chosen', chosenIds: ['u2'],
    });
    expect(added).toEqual(['m1', 'm2']);
  });

  it('defaults to everyone invited with no chosen people', async () => {
    ApiClient.post.mockResolvedValue({ added: ['m1'] });
    await EventsApi.addEventMemories('e1', { entryIds: ['m1'] });
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/e1/memories`, {
      entryIds: ['m1'], audience: 'everyone_invited', chosenIds: [],
    });
  });

  it('lets the server error through with its code', async () => {
    const err = Object.assign(new Error('x'), { status: 409, code: 'event_cancelled' });
    ApiClient.post.mockRejectedValue(err);
    await expect(EventsApi.addEventMemories('e1', { entryIds: ['m1'] })).rejects.toBe(err);
  });
});

describe('previewEventMemories', () => {
  it('POSTs to memories/preview and returns the items', async () => {
    ApiClient.post.mockResolvedValue({ items: [{ entryId: 'm1', newlySeeing: 3, alreadyKept: false }] });
    const items = await EventsApi.previewEventMemories('e1', { entryIds: ['m1'], audience: 'everyone_invited' });
    expect(ApiClient.post).toHaveBeenCalledWith(`${base}/events/e1/memories/preview`, {
      entryIds: ['m1'], audience: 'everyone_invited', chosenIds: [],
    });
    expect(items).toEqual([{ entryId: 'm1', newlySeeing: 3, alreadyKept: false }]);
  });

  it('gives an empty list when the answer has none', async () => {
    ApiClient.post.mockResolvedValue({});
    expect(await EventsApi.previewEventMemories('e1', { entryIds: [] })).toEqual([]);
  });
});

describe('takeOffEventMemory', () => {
  it('DELETEs memories/{entryId} and resolves true (204)', async () => {
    await expect(EventsApi.takeOffEventMemory('e1', 'm/1')).resolves.toBe(true);
    expect(ApiClient.delete).toHaveBeenCalledWith(`${base}/events/e1/memories/m%2F1`);
  });

  it('lets a failure through, 404 included (it is not "already gone" here)', async () => {
    const err = Object.assign(new Error('x'), { status: 404 });
    ApiClient.delete.mockRejectedValue(err);
    await expect(EventsApi.takeOffEventMemory('e1', 'm1')).rejects.toBe(err);
  });
});

/**
 * 065 T018/T019 -- `getMemoryCounts`: how many memories of each person the viewer may see, from
 * ONE request per 200 people to `POST /journals/counts-by-author`; never one per person.
 */
import { getMemoryCounts } from '../FamilyService';

const ids = (n) => Array.from({ length: n }, (_, i) => `u-${i}`);
const answerWith = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

beforeEach(() => { global.fetch = jest.fn(); });

describe('getMemoryCounts', () => {
  it('posts the ids once, with the token, and returns the counts by id', async () => {
    global.fetch.mockResolvedValue(answerWith({ counts: { 'u-0': 3, 'u-1': 0 } }));
    const counts = await getMemoryCounts('tok', ['u-0', 'u-1']);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toMatch(/\/journals\/counts-by-author$/);
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(options.body)).toEqual({ userIds: ['u-0', 'u-1'] });
    expect(counts).toEqual({ 'u-0': 3, 'u-1': 0 });
  });

  it('asks nothing for nobody', async () => {
    expect(await getMemoryCounts('tok', [])).toEqual({});
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('splits 450 people into three requests of at most 200 and merges the answers', async () => {
    global.fetch.mockImplementation(async (url, options) => {
      const { userIds } = JSON.parse(options.body);
      return answerWith({ counts: Object.fromEntries(userIds.map((id) => [id, 1])) });
    });
    const counts = await getMemoryCounts('tok', ids(450));
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(global.fetch.mock.calls.map(([, o]) => JSON.parse(o.body).userIds.length)).toEqual([200, 200, 50]);
    expect(Object.keys(counts)).toHaveLength(450);
  });

  it('throws when any request fails, so no partial counts are shown', async () => {
    global.fetch
      .mockResolvedValueOnce(answerWith({ counts: { 'u-0': 1 } }))
      .mockResolvedValueOnce(answerWith({ message: 'x' }, false, 503));
    await expect(getMemoryCounts('tok', ids(250))).rejects.toThrow();
  });

  it('throws on an answer with no counts object', async () => {
    global.fetch.mockResolvedValue(answerWith({}));
    await expect(getMemoryCounts('tok', ['u-0'])).rejects.toThrow();
  });
});

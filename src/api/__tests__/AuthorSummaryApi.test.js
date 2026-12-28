/**
 * 086 T011: the per-person summary call. ApiClient is mocked, as in PeopleApi.test.js.
 */
import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { getAuthorSummaries } from '../AuthorSummaryApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { post: jest.fn() },
}));

const URL = `${API_CONFIG.HUB_BASE_URL}${API_CONFIG.API_VERSION}/journals/author-summary`;
const summary = (count) => ({
  count, newestDate: '2026-12-01', newestDatePrecision: 'day', name: 'A B', avatarUrl: null,
});
const ids = (n) => Array.from({ length: n }, (_, i) => `u${i}`);

beforeEach(() => {
  ApiClient.post.mockReset().mockImplementation(async (url, body) => ({
    people: Object.fromEntries(body.userIds.map((id) => [id, summary(1)])),
  }));
});

describe('getAuthorSummaries', () => {
  it('posts the ids to the author-summary route and returns the people map', async () => {
    const result = await getAuthorSummaries(['a', 'b']);
    expect(ApiClient.post).toHaveBeenCalledTimes(1);
    expect(ApiClient.post).toHaveBeenCalledWith(URL, { userIds: ['a', 'b'] });
    expect(Object.keys(result)).toEqual(['a', 'b']);
    expect(result.a.count).toBe(1);
  });

  it('asks nothing for no ids', async () => {
    expect(await getAuthorSummaries([])).toEqual({});
    expect(ApiClient.post).not.toHaveBeenCalled();
  });

  it('sends chunks of 200 and merges the answers', async () => {
    const result = await getAuthorSummaries(ids(450));
    expect(ApiClient.post.mock.calls.map(([, b]) => b.userIds.length)).toEqual([200, 200, 50]);
    expect(Object.keys(result)).toHaveLength(450);
  });

  it('rejects on a 404 from an older server, with no partial result', async () => {
    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    ApiClient.post.mockRejectedValueOnce(notFound);
    await expect(getAuthorSummaries(['a'])).rejects.toBe(notFound);
  });

  it('rejects when a later chunk fails, never returning the earlier ones', async () => {
    ApiClient.post.mockImplementationOnce(async (url, body) => ({
      people: Object.fromEntries(body.userIds.map((id) => [id, summary(1)])),
    })).mockRejectedValueOnce(new Error('boom'));
    await expect(getAuthorSummaries(ids(300))).rejects.toThrow('boom');
  });

  it('rejects on a body that is not a people map', async () => {
    ApiClient.post.mockResolvedValueOnce({});
    await expect(getAuthorSummaries(['a'])).rejects.toThrow();
  });
});

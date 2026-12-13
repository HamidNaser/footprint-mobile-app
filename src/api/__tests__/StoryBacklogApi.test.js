/**
 * 046 T012 -- the story backlog and Skip / Put back calls (contracts/api.md).
 *
 * `ApiClient` is mocked, as in `PlacesApi.test.js`: what is tested is the URL each call builds
 * and that a failure is a failure. A failure is an error status from the Hub, and it must reach
 * the caller as a thrown error, never as an empty list -- "nothing left to write" and "could
 * not load" are different things to tell a person (FR-016).
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { getStoryBacklog, skipStory, unskipStory } from '../StoryBacklogApi';

jest.mock('../ApiClient', () => ({
  ApiClient: {
    get: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

const memory = (entryId, date, extra = {}) => ({
  entryId,
  journalId: 'j1',
  placeName: 'Toronto Zoo',
  date,
  datePrecision: 'day',
  photoCount: 22,
  thumbnailUrl: null,
  ...extra,
});

const response = () => ({
  count: 2,
  skippedCount: 1,
  latestImportId: 'batch-1',
  next: memory('e2', '2019-06-14'),
  places: [
    { placeId: 'p1', placeName: 'Toronto Zoo', memories: [memory('e2', '2019-06-14')] },
    { placeId: null, placeName: null, memories: [memory('e1', '2018-01-01', { placeName: null })] },
  ],
  skipped: [memory('e0', '2017-01-01')],
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('getStoryBacklog', () => {
  it('GETs /journals/story-backlog and hands the response back as the Hub sent it', async () => {
    ApiClient.get.mockResolvedValue(response());

    const result = await getStoryBacklog();

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/journals/story-backlog`);
    expect(result).toEqual(response());
  });

  it('passes `after` as a query parameter when given', async () => {
    ApiClient.get.mockResolvedValue(response());

    await getStoryBacklog({ after: 'abc123' });

    expect(ApiClient.get).toHaveBeenCalledWith(`${HUB}/journals/story-backlog?after=abc123`);
  });

  it('throws when the Hub answers with an error status, never an empty list', async () => {
    const failure = Object.assign(new Error('Request failed with status 500'), { status: 500 });
    ApiClient.get.mockRejectedValue(failure);

    await expect(getStoryBacklog()).rejects.toBe(failure);
  });

  it('throws on a body that is not a backlog, rather than reading it as empty', async () => {
    ApiClient.get.mockResolvedValue(null);
    await expect(getStoryBacklog()).rejects.toThrow(/story backlog/i);

    ApiClient.get.mockResolvedValue({ count: 0 });
    await expect(getStoryBacklog()).rejects.toThrow(/story backlog/i);
  });

  it('fills a missing skipped list with an empty one (an older Hub), keeping places', async () => {
    const { skipped, ...withoutSkipped } = response();
    ApiClient.get.mockResolvedValue(withoutSkipped);

    const result = await getStoryBacklog();

    expect(result.skipped).toEqual([]);
    expect(result.places).toHaveLength(2);
  });
});

describe('skipStory / unskipStory', () => {
  it('Skip PUTs /journals/entries/{id}/story-skip with the server id', async () => {
    ApiClient.put.mockResolvedValue(null);

    await skipStory('srv-1');

    expect(ApiClient.put).toHaveBeenCalledWith(`${HUB}/journals/entries/srv-1/story-skip`);
  });

  it('Put back DELETEs the same address', async () => {
    ApiClient.delete.mockResolvedValue(null);

    await unskipStory('srv-1');

    expect(ApiClient.delete).toHaveBeenCalledWith(`${HUB}/journals/entries/srv-1/story-skip`);
  });

  it('a failed Skip throws (offline, 403, 404) so the screen can say it did not happen', async () => {
    const offline = Object.assign(new Error('No internet connection'), { status: 0 });
    ApiClient.put.mockRejectedValue(offline);
    await expect(skipStory('srv-1')).rejects.toBe(offline);

    const notFound = Object.assign(new Error('Not found'), { status: 404 });
    ApiClient.delete.mockRejectedValue(notFound);
    await expect(unskipStory('srv-1')).rejects.toBe(notFound);
  });

  it('refuses to call without an id', async () => {
    await expect(skipStory('')).rejects.toThrow();
    await expect(unskipStory(undefined)).rejects.toThrow();
    expect(ApiClient.put).not.toHaveBeenCalled();
    expect(ApiClient.delete).not.toHaveBeenCalled();
  });
});

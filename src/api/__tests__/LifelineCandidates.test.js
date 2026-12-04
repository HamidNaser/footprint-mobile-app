import { ApiClient } from '../ApiClient';
import {
  getTimelineCandidates,
  dismissCandidate,
  restoreCandidate,
  setTimelineMark,
  clearTimelineMark,
  hideTrip,
  unhideTrip,
  setYearCaption,
  turnOffYearCaption,
  clearYearCaption,
} from '../LifelineApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

/**
 * The candidate calls, and the one asymmetry between them.
 *
 * Fetching may fail quietly -- a timeline missing its suggestions is a lesser harm than one
 * that will not load. Dismissing may not: a lost dismissal means showing the same memory
 * again to somebody who has already asked once to stop seeing it. Restoring (the undo) is
 * held to the same rule, for the same reason: a silently lost undo leaves a dismissed card
 * dismissed when the person on screen was told otherwise.
 */
describe('timeline candidates', () => {
  beforeEach(() => jest.clearAllMocks());

  it('fetches the suggestions', async () => {
    ApiClient.get.mockResolvedValue([{ candidateKey: 'gathering:stl:2022-06-14' }]);

    const found = await getTimelineCandidates();

    expect(found).toHaveLength(1);
    expect(ApiClient.get.mock.calls[0][0]).toContain('/lifeline/candidates');
  });

  it('returns nothing rather than inventing a suggestion', async () => {
    // Unlike the overview, this never falls back to mock data. Inventing one would mean
    // asking somebody about an afternoon that never happened.
    ApiClient.get.mockRejectedValue(new Error('offline'));

    expect(await getTimelineCandidates()).toEqual([]);
  });

  it('survives a response that is not a list', async () => {
    ApiClient.get.mockResolvedValue({ unexpected: true });

    expect(await getTimelineCandidates()).toEqual([]);
  });

  it('sends the key and the person when dismissing', async () => {
    ApiClient.post.mockResolvedValue(undefined);

    await dismissCandidate('gathering:stl:2022-06-14', 'person-1');

    const [url, body] = ApiClient.post.mock.calls[0];
    expect(url).toContain('/lifeline/candidates/dismiss');
    expect(body).toEqual({ candidateKey: 'gathering:stl:2022-06-14', personId: 'person-1' });
  });

  it('lets a failed dismissal surface', async () => {
    // The card puts itself back and says why. Swallowing this would silently lose the
    // dismissal and show the memory again.
    ApiClient.post.mockImplementation(async () => { throw new Error('Network down'); });

    await expect(dismissCandidate('gathering:stl:2022-06-14')).rejects.toThrow('Network down');
  });

  it('can undo a dismissal', async () => {
    ApiClient.post.mockResolvedValue(undefined);

    await restoreCandidate('trip:2007-07-01');

    expect(ApiClient.post.mock.calls[0][0]).toContain('/lifeline/candidates/restore');
  });

  it('lets a failed restore surface too, for the same reason as a failed dismissal', async () => {
    ApiClient.post.mockImplementation(async () => { throw new Error('Network down'); });

    await expect(restoreCandidate('trip:2007-07-01')).rejects.toThrow('Network down');
  });
});

/**
 * The Timeline's own writes (033 contracts/server-calls.md): star or hide one of the
 * caller's own memories, hide a whole trip, and set, turn off or clear a year's caption.
 * None of these may fail quietly -- a write a caller cannot tell failed cannot be retried
 * or reported, and the control that triggered it would otherwise look like it worked.
 */
describe('timeline marks', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sets a mark with its state', async () => {
    ApiClient.put.mockResolvedValue(undefined);

    await setTimelineMark('entry-1', 'starred');

    const [url, body] = ApiClient.put.mock.calls[0];
    expect(url).toContain('/lifeline/marks/entry-1');
    expect(body).toEqual({ state: 'starred' });
  });

  it('throws when setting a mark fails', async () => {
    ApiClient.put.mockImplementation(async () => { throw new Error('failed'); });

    await expect(setTimelineMark('entry-1', 'starred')).rejects.toThrow('failed');
  });

  it('clears a mark', async () => {
    ApiClient.delete.mockResolvedValue(undefined);

    await clearTimelineMark('entry-1');

    expect(ApiClient.delete.mock.calls[0][0]).toContain('/lifeline/marks/entry-1');
  });

  it('throws when clearing a mark fails', async () => {
    ApiClient.delete.mockImplementation(async () => { throw new Error('failed'); });

    await expect(clearTimelineMark('entry-1')).rejects.toThrow('failed');
  });
});

describe('timeline trip hides', () => {
  beforeEach(() => jest.clearAllMocks());

  it('hides a trip', async () => {
    ApiClient.put.mockResolvedValue(undefined);

    await hideTrip('trip:2007-07-01');

    expect(ApiClient.put.mock.calls[0][0]).toContain('/lifeline/trip-hides/trip%3A2007-07-01');
  });

  it('throws when hiding a trip fails', async () => {
    ApiClient.put.mockImplementation(async () => { throw new Error('failed'); });

    await expect(hideTrip('trip:2007-07-01')).rejects.toThrow('failed');
  });

  it('unhides a trip', async () => {
    ApiClient.delete.mockResolvedValue(undefined);

    await unhideTrip('trip:2007-07-01');

    expect(ApiClient.delete.mock.calls[0][0]).toContain('/lifeline/trip-hides/trip%3A2007-07-01');
  });

  it('throws when unhiding a trip fails', async () => {
    ApiClient.delete.mockImplementation(async () => { throw new Error('failed'); });

    await expect(unhideTrip('trip:2007-07-01')).rejects.toThrow('failed');
  });
});

describe('year captions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sets a caption', async () => {
    ApiClient.put.mockResolvedValue(undefined);

    await setYearCaption(2024, 'The year we moved');

    const [url, body] = ApiClient.put.mock.calls[0];
    expect(url).toContain('/lifeline/captions/2024');
    expect(body).toEqual({ text: 'The year we moved' });
  });

  it('throws when setting a caption fails', async () => {
    ApiClient.put.mockImplementation(async () => { throw new Error('failed'); });

    await expect(setYearCaption(2024, 'x')).rejects.toThrow('failed');
  });

  it('turns a caption off, as a distinct body on the same endpoint', async () => {
    ApiClient.put.mockResolvedValue(undefined);

    await turnOffYearCaption(2024);

    const [url, body] = ApiClient.put.mock.calls[0];
    expect(url).toContain('/lifeline/captions/2024');
    expect(body).toEqual({ off: true });
  });

  it('throws when turning a caption off fails', async () => {
    ApiClient.put.mockImplementation(async () => { throw new Error('failed'); });

    await expect(turnOffYearCaption(2024)).rejects.toThrow('failed');
  });

  it('clears a caption', async () => {
    ApiClient.delete.mockResolvedValue(undefined);

    await clearYearCaption(2024);

    expect(ApiClient.delete.mock.calls[0][0]).toContain('/lifeline/captions/2024');
  });

  it('throws when clearing a caption fails', async () => {
    ApiClient.delete.mockImplementation(async () => { throw new Error('failed'); });

    await expect(clearYearCaption(2024)).rejects.toThrow('failed');
  });
});

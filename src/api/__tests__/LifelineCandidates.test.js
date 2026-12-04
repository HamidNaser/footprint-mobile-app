import { ApiClient } from '../ApiClient';
import {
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
 * Dismissing a candidate, and restoring it (the undo).
 *
 * `getTimelineCandidates` (the fetch) was removed here in T027, along with
 * `TimelineCandidateCard.js` and the suggestion-card UI it fed -- FR-028 now names that flow
 * as something the phone Timeline MUST NOT show at all, and nothing else ever called it (see
 * the T027 report for the whole-repo search that proved that before deletion). Dismissing and
 * restoring stay: `HighlightList.js`/`MomentRow.js`/`TripRow.js`/`ShowAllList.js` now call
 * them for FR-014's "Not for me"/undo on trips and gathering-reason memories, unrelated to the
 * removed suggestion cards. Neither may fail quietly, for the same reason the old suggestion
 * flow held: a lost dismissal means showing the same memory again to somebody who has already
 * asked once to stop seeing it, and a silently lost restore leaves a dismissed card dismissed
 * when the person on screen was told otherwise.
 */
describe('timeline candidates', () => {
  beforeEach(() => jest.clearAllMocks());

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

/**
 * PhotoShareApi (068 T031) -- the closed-journal board's two new Hub routes
 * (specs/068-closed-journal-board/contracts/api.md): "what would sharing these people's photos
 * with this audience look like right now?" (`POST photo-shares/preview`) and "do it"
 * (`POST photo-shares`). Phone-side equivalent of the web's `photoShareService.js` (same
 * feature, Tasks 10-11 in foot-print-web, same backend contract) -- different client: this one
 * goes through `ApiClient.post`, which already throws on a failed response (status, code, and
 * the parsed problem body on `.data`), so there is no need for a module-specific error class
 * here -- same convention as `StoryBacklogApi.js`: `ApiClient` is mocked, what is tested is the
 * URL/body each call sends and that a failure reaches the caller as a thrown error, never as a
 * resolved partial result.
 *
 * `sharePhotos` takes an explicit `shareId` from its caller rather than minting one itself:
 * "sharing partly fails, can try again" (spec.md edge case) means a retry resends the *same*
 * attempt, and the Hub's own "repeating the same shareId shares nothing twice" promise
 * (contracts/api.md) only holds if the identical id comes back from the caller. A module that
 * minted a fresh id per call would make every retry its own, newly-successful share -- double
 * counting `shared` and double-notifying every recipient the first attempt actually reached.
 * Minting the id is the eventual share-flow hook's job, not this module's.
 *
 * RED: `PhotoShareApi.js` does not exist yet, so every test below must fail on the missing
 * module, not on a malformed assertion. A later task builds it.
 */

import { ApiClient } from '../ApiClient';
import { API_CONFIG } from '../../config/api.config';
import { previewShare, sharePhotos } from '../PhotoShareApi';

jest.mock('../ApiClient', () => ({
  ApiClient: {
    post: jest.fn(),
  },
}));

const HUB = `${API_CONFIG.HUB_BASE_URL}/api/v1`;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('previewShare', () => {
  it('POSTs personIds and mode to photo-shares/preview and hands back the Hub\'s response', async () => {
    const body = {
      recognition: 'on',
      included: 12,
      heldBack: { notNamed: 0, processing: 0, failed: 0 },
      waitingToProcess: 0,
    };
    ApiClient.post.mockResolvedValue(body);

    const result = await previewShare({ personIds: ['p1', 'p2'], mode: 'any' });

    expect(ApiClient.post).toHaveBeenCalledWith(
      `${HUB}/photo-shares/preview`,
      { personIds: ['p1', 'p2'], mode: 'any' },
    );
    expect(result).toEqual(body);
  });

  it('hands back heldBack split and waitingToProcess exactly as the Hub sent them (US1.6)', async () => {
    const body = {
      recognition: 'on',
      included: 8,
      heldBack: { notNamed: 3, processing: 1, failed: 0 },
      waitingToProcess: 2,
    };
    ApiClient.post.mockResolvedValue(body);

    const result = await previewShare({ personIds: ['p1'], mode: 'only' });

    expect(result).toEqual(body);
  });

  it('throws on 400 for an unknown person or an empty list, never an empty preview', async () => {
    const failure = Object.assign(
      new Error('personIds must name at least one person.'),
      { status: 400 },
    );
    ApiClient.post.mockRejectedValue(failure);

    await expect(previewShare({ personIds: [], mode: 'any' })).rejects.toBe(failure);
  });

  it('throws on 403, same as other Hub calls', async () => {
    const failure = Object.assign(new Error('Forbidden'), { status: 403 });
    ApiClient.post.mockRejectedValue(failure);

    await expect(previewShare({ personIds: ['p1'], mode: 'any' })).rejects.toBe(failure);
  });
});

describe('sharePhotos', () => {
  const baseRequest = {
    shareId: 'share-1',
    personIds: ['p1', 'p2'],
    mode: 'all',
    recipientIds: ['r1', 'r2'],
  };

  it('POSTs shareId, personIds, mode and recipientIds to photo-shares, not the preview route', async () => {
    const body = {
      shared: 5,
      memories: 2,
      recipients: [{ id: 'r1', name: 'Ana' }, { id: 'r2', name: 'Lee' }],
      heldBack: { notNamed: 0, processing: 0, failed: 0 },
      failed: 0,
    };
    ApiClient.post.mockResolvedValue(body);

    const result = await sharePhotos(baseRequest);

    expect(ApiClient.post).toHaveBeenCalledWith(`${HUB}/photo-shares`, baseRequest);
    expect(result).toEqual(body);
  });

  it('hands back the result, held-back counts and failed included, exactly as the Hub sent it (US1.6)', async () => {
    const body = {
      shared: 5,
      memories: 2,
      recipients: [{ id: 'r1', name: 'Ana' }],
      heldBack: { notNamed: 3, processing: 1, failed: 0 },
      failed: 1,
    };
    ApiClient.post.mockResolvedValue(body);

    const result = await sharePhotos(baseRequest);

    expect(result).toEqual(body);
  });

  it('throws on 400 recipient_not_connected, sharing nothing', async () => {
    const failure = Object.assign(
      new Error('Every recipient must be family or a friend.'),
      { status: 400, data: { reason: 'recipient_not_connected' } },
    );
    ApiClient.post.mockRejectedValue(failure);

    await expect(sharePhotos(baseRequest)).rejects.toBe(failure);
  });

  it('throws on 503 connections_unavailable, sharing nothing', async () => {
    const failure = Object.assign(
      new Error('Could not read who this person is connected to.'),
      { status: 503, data: { reason: 'connections_unavailable' } },
    );
    ApiClient.post.mockRejectedValue(failure);

    await expect(sharePhotos(baseRequest)).rejects.toBe(failure);
  });

  it('throws on 409 recognition_off; the apps show a message first', async () => {
    const failure = Object.assign(
      new Error('Recognition is off.'),
      { status: 409, data: { reason: 'recognition_off' } },
    );
    ApiClient.post.mockRejectedValue(failure);

    await expect(sharePhotos(baseRequest)).rejects.toBe(failure);
  });

  it('never resolves a partial result on failure -- the rejection is not swallowed', async () => {
    const failure = Object.assign(new Error('Recognition is off.'), { status: 409 });
    ApiClient.post.mockRejectedValue(failure);

    await expect(sharePhotos(baseRequest)).rejects.toThrow();
  });
});

describe('the shareId is reused on retry (spec.md edge case: sharing partly fails, try again)', () => {
  it('sends the identical shareId on a second call for the same attempt after the first failed', async () => {
    const shareId = 'share-retry-1';
    const request = {
      shareId, personIds: ['p1'], mode: 'any', recipientIds: ['r1'],
    };
    const failure = Object.assign(
      new Error('Could not read who this person is connected to.'),
      { status: 503 },
    );
    ApiClient.post.mockRejectedValueOnce(failure);

    await expect(sharePhotos(request)).rejects.toBe(failure);

    ApiClient.post.mockResolvedValueOnce({
      shared: 3,
      memories: 1,
      recipients: [{ id: 'r1', name: 'Ana' }],
      heldBack: { notNamed: 0, processing: 0, failed: 0 },
      failed: 0,
    });

    await sharePhotos(request);

    // Both the failed first attempt and the successful retry carried the same shareId -- the
    // mock's call history accumulates across both, so both requests are visible here.
    expect(ApiClient.post).toHaveBeenCalledTimes(2);
    expect(ApiClient.post).toHaveBeenNthCalledWith(1, `${HUB}/photo-shares`, request);
    expect(ApiClient.post).toHaveBeenNthCalledWith(2, `${HUB}/photo-shares`, request);
  });

  it('never swaps in a different shareId across repeated calls for the same attempt', async () => {
    const shareId = 'share-retry-2';
    const request = {
      shareId, personIds: ['p1'], mode: 'any', recipientIds: ['r1'],
    };
    ApiClient.post.mockResolvedValue({
      shared: 1, memories: 1, recipients: [], heldBack: { notNamed: 0, processing: 0, failed: 0 }, failed: 0,
    });

    await sharePhotos(request);
    await sharePhotos(request);

    const [[, firstBody], [, secondBody]] = ApiClient.post.mock.calls;
    expect(firstBody.shareId).toBe(shareId);
    expect(secondBody.shareId).toBe(shareId);
    expect(firstBody.shareId).toBe(secondBody.shareId);
  });
});

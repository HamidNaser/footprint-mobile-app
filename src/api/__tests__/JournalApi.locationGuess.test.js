/**
 * 098 T026 (FR-008, FR-009; contracts/phone-contract.md "Confirm a guess" / "Remove a guess"):
 * `confirmLocationGuess`/`removeLocationGuess`, modeled on `deleteEntry`'s own simplest
 * POST/DELETE pattern -- built with `buildUrl`, called through `ApiClient`, and treating a 404
 * ("the guess is already gone") as a no-op success rather than a thrown error, exactly as each
 * contract line describes. Any other failure (403: not the author) is rethrown, following
 * `JournalApi.verbs.test.js`'s own mocking convention for this module.
 */

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: () => false, initialize: jest.fn(async () => {}) },
  NetworkState: {},
}));

import { ApiClient } from '../ApiClient';
import { JournalApi, JournalApiResponseType } from '../JournalApi';

beforeEach(() => {
  jest.clearAllMocks();
});

describe('confirmLocationGuess', () => {
  it('POSTs to the confirm sub-path of the entry (contract: POST .../location-guess/confirm)', async () => {
    const post = jest.spyOn(ApiClient, 'post').mockResolvedValue({ id: 'entry-1' });

    await JournalApi.confirmLocationGuess('entry-1');

    expect(post).toHaveBeenCalledTimes(1);
    const [url] = post.mock.calls[0];
    expect(url).toContain('/journals/entries/entry-1/location-guess/confirm');
  });

  it('resolves to an UPDATED result on success', async () => {
    jest.spyOn(ApiClient, 'post').mockResolvedValue({ id: 'entry-1', location: { lat: 1, lng: 2 } });

    const result = await JournalApi.confirmLocationGuess('entry-1');

    expect(result.type).toBe(JournalApiResponseType.UPDATED);
  });

  it('treats a 404 ("the guess is already gone") as a no-op success, not a thrown error', async () => {
    const error = new Error('not found');
    error.status = 404;
    jest.spyOn(ApiClient, 'post').mockRejectedValue(error);

    await expect(JournalApi.confirmLocationGuess('entry-1')).resolves.toMatchObject({
      type: JournalApiResponseType.UPDATED,
    });
  });

  it('still throws a non-404 failure (403: not the author)', async () => {
    const error = new Error('forbidden');
    error.status = 403;
    jest.spyOn(ApiClient, 'post').mockRejectedValue(error);

    await expect(JournalApi.confirmLocationGuess('entry-1')).rejects.toThrow('forbidden');
  });
});

describe('removeLocationGuess', () => {
  it('DELETEs the location-guess sub-path of the entry (contract: DELETE .../location-guess)', async () => {
    const del = jest.spyOn(ApiClient, 'delete').mockResolvedValue({});

    await JournalApi.removeLocationGuess('entry-1');

    expect(del).toHaveBeenCalledTimes(1);
    const [url] = del.mock.calls[0];
    expect(url).toContain('/journals/entries/entry-1/location-guess');
    expect(url).not.toContain('/confirm');
  });

  it('resolves to a DELETED result on success (204)', async () => {
    jest.spyOn(ApiClient, 'delete').mockResolvedValue(undefined);

    const result = await JournalApi.removeLocationGuess('entry-1');

    expect(result.type).toBe(JournalApiResponseType.DELETED);
  });

  it('treats a repeat call (404, contract: "changes nothing") as a no-op success', async () => {
    const error = new Error('not found');
    error.status = 404;
    jest.spyOn(ApiClient, 'delete').mockRejectedValue(error);

    await expect(JournalApi.removeLocationGuess('entry-1')).resolves.toMatchObject({
      type: JournalApiResponseType.DELETED,
    });
  });

  it('still throws a non-404 failure (403: not the author)', async () => {
    const error = new Error('forbidden');
    error.status = 403;
    jest.spyOn(ApiClient, 'delete').mockRejectedValue(error);

    await expect(JournalApi.removeLocationGuess('entry-1')).rejects.toThrow('forbidden');
  });
});

/**
 * PrivacyService (038 T005) -- "My privacy" (research R7): who may open the caller's family
 * tree (`settings/family`, 032's `hub-family-settings.md`) and who may see each section of
 * their own profile (`users/me/profile-visibility`, 032's `users-profile-visibility.md`).
 *
 * Fails closed, per FR-023: a setting that cannot be read must show no choice selected,
 * disabled, with its own message -- so `getFamilyVisibility` turns anything but a clean 200
 * into `cannotRead`, never a guessed value. A save that fails must say so and let the screen
 * re-read what is actually stored, never assume the pick took -- so both writers turn anything
 * but a clean 200 into `failed`.
 *
 * `setProfileVisibility` must send **every key it is given**, not just the one changed: the
 * caller (T024) assembles the full set, and this function is only the wire. Tested with both
 * today's four keys and, ahead of 037 landing `origins`, five.
 */

import {
  getFamilyVisibility,
  setFamilyVisibility,
  setProfileVisibility,
} from '../PrivacyService';

const token = 'test-token';

function respondWith(status, payload = {}) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  });
}

function throwOnFetch() {
  global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('getFamilyVisibility', () => {
  it('200 -> ok, with the stored value', async () => {
    respondWith(200, { familyVisibility: 'CloseFamily' });

    expect(await getFamilyVisibility(token)).toEqual({ status: 'ok', value: 'CloseFamily' });
  });

  it('400 -> cannotRead', async () => {
    respondWith(400, { reason: 'invalid_value' });

    expect(await getFamilyVisibility(token)).toEqual({ status: 'cannotRead' });
  });

  it('503 -> cannotRead (the server\'s own fail-closed answer for an unreadable stored value)', async () => {
    respondWith(503, { reason: 'could_not_check' });

    expect(await getFamilyVisibility(token)).toEqual({ status: 'cannotRead' });
  });

  it('a thrown fetch (offline) -> cannotRead', async () => {
    throwOnFetch();

    expect(await getFamilyVisibility(token)).toEqual({ status: 'cannotRead' });
  });

  it('requests GET settings/family, with the bearer token', async () => {
    respondWith(200, { familyVisibility: 'OnlyMe' });

    await getFamilyVisibility(token);

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('settings/family');
    expect(options?.method ?? 'GET').toBe('GET');
    expect(options.headers.Authorization).toBe(`Bearer ${token}`);
  });
});

describe('setFamilyVisibility', () => {
  it('200 -> saved, with the value the server read back -- not the one sent', async () => {
    // The server is the authority on what took, the same rule SettingsApi already holds for
    // the suggestions switches: echoing the request back would let the screen show a choice
    // that was never actually stored.
    respondWith(200, { familyVisibility: 'AllConfirmedFamily' });

    const result = await setFamilyVisibility(token, 'OnlyMe');

    expect(result).toEqual({ status: 'saved', value: 'AllConfirmedFamily' });
  });

  it('400 -> failed', async () => {
    respondWith(400, { reason: 'invalid_value' });

    expect(await setFamilyVisibility(token, 'OnlyMe')).toEqual({ status: 'failed' });
  });

  it('503 -> failed', async () => {
    respondWith(503);

    expect(await setFamilyVisibility(token, 'OnlyMe')).toEqual({ status: 'failed' });
  });

  it('a thrown fetch (offline) -> failed', async () => {
    throwOnFetch();

    expect(await setFamilyVisibility(token, 'OnlyMe')).toEqual({ status: 'failed' });
  });

  it('PUTs settings/family with { familyVisibility: value }', async () => {
    respondWith(200, { familyVisibility: 'CloseFamily' });

    await setFamilyVisibility(token, 'CloseFamily');

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('settings/family');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual({ familyVisibility: 'CloseFamily' });
  });
});

describe('setProfileVisibility', () => {
  const fourKeys = {
    livesIn: 'FamilyAndFriends',
    birthday: 'OnlyMe',
    education: 'CloseFamily',
    work: 'FamilyAndFriends',
  };

  const fiveKeys = { ...fourKeys, origins: 'OnlyMe' };

  it('sends every one of four keys, and saves what the server reads back', async () => {
    respondWith(200, fourKeys);

    const result = await setProfileVisibility(token, fourKeys);

    expect(result).toEqual({ status: 'saved', values: fourKeys });

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain('users/me/profile-visibility');
    expect(options.method).toBe('PUT');
    expect(JSON.parse(options.body)).toEqual(fourKeys);
  });

  it('sends every one of five keys once a fifth (origins) is given, not just the first four', async () => {
    respondWith(200, fiveKeys);

    const result = await setProfileVisibility(token, fiveKeys);

    expect(result).toEqual({ status: 'saved', values: fiveKeys });

    const [, options] = global.fetch.mock.calls[0];
    const sentBody = JSON.parse(options.body);
    expect(sentBody).toEqual(fiveKeys);
    expect(sentBody).toHaveProperty('origins', 'OnlyMe');
  });

  it('400 -> failed (a member missing or not one of the three names)', async () => {
    respondWith(400, { message: 'livesIn, birthday, education and work are all required.' });

    expect(await setProfileVisibility(token, fourKeys)).toEqual({ status: 'failed' });
  });

  it('503 -> failed', async () => {
    respondWith(503);

    expect(await setProfileVisibility(token, fourKeys)).toEqual({ status: 'failed' });
  });

  it('a thrown fetch (offline) -> failed', async () => {
    throwOnFetch();

    expect(await setProfileVisibility(token, fourKeys)).toEqual({ status: 'failed' });
  });
});

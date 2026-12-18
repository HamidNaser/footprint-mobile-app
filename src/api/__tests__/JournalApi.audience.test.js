/**
 * 058 T004: what the phone sends for a memory's audience (contracts/phone.md, *Sending*).
 *
 * | Case                                       | Body                                               |
 * |--------------------------------------------|----------------------------------------------------|
 * | create (single or batch) with a list       | `audience: {kind:'people', userIds}`, no visibility |
 * | update of a custom memory, no new choice   | neither `visibility` nor `audience`                |
 * | update with a newly chosen list            | `audience` and `audienceChanged: true`             |
 * | the four words                             | unchanged; `audience` never sent with them         |
 *
 * A `custom` create with no list is sent as `private` (fails closed, FR-005). An update with
 * `custom` and no list sends neither -- nothing the Hub would read as "share with nobody" or as
 * a list the person never chose.
 *
 * The Hub's side, read on release/1.0: `CreateJournalEntryRequest.Visibility` defaults to
 * `private`, and `TranslateForStorageAsync` lets a present `audience` govern whatever word came
 * with it; on an edit the boundary opens on `visibility != null || audience != null || ...`.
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
import { JournalApi } from '../JournalApi';

const AUNTS = ['user-a', 'user-b'];
const WORDS = ['private', 'family', 'friends', 'public'];

const memory = (extra) => ({
  local_id: 'local-1',
  journal_id: 'journal-1',
  date: '2026-11-08',
  content_blocks: [{ type: 'text', content: 'The lake, late on', order: 0 }],
  ...extra,
});

/** The body as JSON would carry it: undefined keys gone. */
const onTheWire = (body) => JSON.parse(JSON.stringify(body));

let post;
let patch;

beforeEach(() => {
  jest.clearAllMocks();
  post = jest.spyOn(ApiClient, 'post').mockResolvedValue({
    id: 'srv-1', created: [], updated: [], deleted: [], conflicts: [],
  });
  patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'srv-1' });
});

afterEach(() => jest.restoreAllMocks());

const singleCreate = async (entry) => {
  await JournalApi.createEntry(entry);
  return onTheWire(post.mock.calls[0][1]);
};
const batchCreate = async (entry) => {
  await JournalApi.batchSync({ creates: [entry], updates: [], deletes: [] });
  return onTheWire(post.mock.calls[0][1].creates[0]);
};
const singleUpdate = async (entry) => {
  await JournalApi.updateEntry('srv-1', entry, '2026-11-08T17:00:00.000Z');
  return onTheWire(patch.mock.calls[0][1]);
};
const batchUpdate = async (entry) => {
  await JournalApi.batchSync({
    creates: [],
    updates: [{ entry, serverId: 'srv-1', lastModifiedAt: '2026-11-08T17:00:00.000Z' }],
    deletes: [],
  });
  return onTheWire(post.mock.calls[0][1].updates[0]);
};

describe.each([
  ['single create', singleCreate],
  ['batch create', batchCreate],
])('%s', (_, send) => {
  it('a list sends audience {kind: people, userIds} and no visibility', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS }));

    expect(body.audience).toEqual({ kind: 'people', userIds: AUNTS });
    expect(body).not.toHaveProperty('visibility');
    expect(body).not.toHaveProperty('sharedWith');
  });

  it('answering a memory request sends answersRequestId with the people audience, no visibility', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS, answersRequestId: 'req-1' }));

    expect(body.answersRequestId).toBe('req-1');
    expect(body.audience).toEqual({ kind: 'people', userIds: AUNTS });
    expect(body).not.toHaveProperty('visibility');
    expect(body).not.toHaveProperty('sharedWith');
  });

  it('custom with no list is sent as private, with no audience (fails closed)', async () => {
    for (const sharedWith of [undefined, null]) {
      post.mockClear();
      const body = await send(memory({ visibility: 'custom', sharedWith }));

      expect(body.visibility).toBe('private');
      expect(body).not.toHaveProperty('audience');
      expect(body).not.toHaveProperty('sharedWith');
    }
  });

  it.each([...WORDS, 'family_friends'])('the word %s is sent unchanged, never with audience', async (word) => {
    // Even a stale list left on the object is not sent with a word.
    const body = await send(memory({ visibility: word, sharedWith: AUNTS }));

    expect(body.visibility).toBe(word);
    expect(body).not.toHaveProperty('audience');
    expect(body).not.toHaveProperty('sharedWith');
  });

  it('never puts audienceChanged on a create', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS, audienceChanged: true }));
    expect(body).not.toHaveProperty('audienceChanged');
  });
});

describe.each([
  ['single update', singleUpdate],
  ['batch update', batchUpdate],
])('%s', (_, send) => {
  it('a text edit of a custom memory sends neither visibility nor audience (FR-011)', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS }));

    expect(body).not.toHaveProperty('visibility');
    expect(body).not.toHaveProperty('audience');
    expect(body).not.toHaveProperty('sharedWith');
    expect(body).not.toHaveProperty('audienceChanged');
  });

  it('a newly chosen list sends audience and audienceChanged: true, no visibility', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS, audienceChanged: true }));

    expect(body.audience).toEqual({ kind: 'people', userIds: AUNTS });
    expect(body.audienceChanged).toBe(true);
    expect(body).not.toHaveProperty('visibility');
    expect(body).not.toHaveProperty('sharedWith');
  });

  it('reads the flag as stored in SQLite too (audience_changed = 1)', async () => {
    const body = await send(memory({ visibility: 'custom', sharedWith: AUNTS, audience_changed: 1 }));

    expect(body.audience).toEqual({ kind: 'people', userIds: AUNTS });
    expect(body.audienceChanged).toBe(true);
  });

  it('custom with no list sends neither, and no flag, even when marked changed', async () => {
    for (const sharedWith of [undefined, null]) {
      patch.mockClear();
      post.mockClear();
      const body = await send(memory({ visibility: 'custom', sharedWith, audienceChanged: true }));

      expect(body).not.toHaveProperty('visibility');
      expect(body).not.toHaveProperty('audience');
      expect(body).not.toHaveProperty('sharedWith');
      expect(body).not.toHaveProperty('audienceChanged');
    }
  });

  it.each([...WORDS, 'family_friends'])('the word %s is sent unchanged, never with audience', async (word) => {
    const body = await send(memory({ visibility: word, sharedWith: AUNTS }));

    expect(body.visibility).toBe(word);
    expect(body).not.toHaveProperty('audience');
    expect(body).not.toHaveProperty('sharedWith');
    expect(body).not.toHaveProperty('audienceChanged');
  });

  it('a word newly chosen still carries audienceChanged (048 R4, unchanged)', async () => {
    const body = await send(memory({ visibility: 'family', audienceChanged: true }));

    expect(body.visibility).toBe('family');
    expect(body.audienceChanged).toBe(true);
    expect(body).not.toHaveProperty('audience');
  });
});

describe('formatEntryFromApi', () => {
  it('reads the server list of a custom memory', () => {
    const row = JournalApi.formatEntryFromApi({ id: 'srv-1', visibility: 'custom', sharedWith: AUNTS });
    expect(JSON.parse(row.shared_with)).toEqual(AUNTS);
  });

  it('keeps no list under a word, nor for a custom memory the server sent none for', () => {
    expect(JournalApi.formatEntryFromApi({ id: 'srv-1', visibility: 'family', sharedWith: AUNTS }).shared_with)
      .toBeNull();
    expect(JournalApi.formatEntryFromApi({ id: 'srv-1', visibility: 'custom' }).shared_with).toBeNull();
  });
});

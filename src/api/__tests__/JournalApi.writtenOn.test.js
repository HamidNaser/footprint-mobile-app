/**
 * 046 FR-012 and the stale-save rule, on the wire.
 *
 * - A content block carries its optional `id` and `writtenOn` (a civil day) to the Hub.
 * - `addedLater` is the server's verdict, read back and kept on the phone for display; the request
 *   has no such field, so it never goes out.
 * - An update carries `baseUpdatedAt` -- the server `updatedAt` of the copy the edit's blocks were
 *   read from -- on PATCH and on the batch, and only when the edit had one. A create never does.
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

const T1 = '2026-12-10T08:00:00.000Z';

const entry = (overrides = {}) => ({
  local_id: 'local-1',
  journal_id: 'journal-1',
  date: '2019-03-01',
  visibility: 'private',
  contentBlocks: [
    { id: 'b-1', type: 'text', content: 'old words', writtenOn: '2019-03-01', addedLater: false },
    { type: 'text', content: 'new words', writtenOn: '2026-12-12' },
  ],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('content blocks', () => {
  it('send id and writtenOn, and leave addedLater on the phone', () => {
    const { contentBlocks } = JournalApi._formatEntryForApi(entry());
    expect(contentBlocks[0]).toEqual({ id: 'b-1', type: 'text', content: 'old words', writtenOn: '2019-03-01' });
    expect(contentBlocks[1]).toEqual({ type: 'text', content: 'new words', writtenOn: '2026-12-12' });
  });
});

describe('baseUpdatedAt', () => {
  it('goes on PATCH when the edit carries one', async () => {
    const patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'e1' });
    await JournalApi.updateEntry('srv-1', entry({ baseUpdatedAt: T1 }));
    expect(patch.mock.calls[0][1].baseUpdatedAt).toBe(T1);
  });

  it('is absent from PATCH when the edit has none (an older draft, or any other update)', async () => {
    const patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'e1' });
    await JournalApi.updateEntry('srv-1', entry({ serverUpdatedAt: '2026-12-11T00:00:00.000Z' }));
    expect(patch.mock.calls[0][1]).not.toHaveProperty('baseUpdatedAt');
  });

  it('goes on a batch update item, and never on a create', async () => {
    const post = jest.spyOn(ApiClient, 'post').mockResolvedValue({ created: [], updated: [] });
    await JournalApi.batchSync({
      creates: [entry({ baseUpdatedAt: T1 })],
      updates: [
        { entry: entry({ baseUpdatedAt: T1 }), serverId: 'srv-1' },
        { entry: entry(), serverId: 'srv-2' },
      ],
    });
    const body = JSON.parse(JSON.stringify(post.mock.calls[0][1]));
    expect(body.creates[0]).not.toHaveProperty('baseUpdatedAt');
    expect(body.updates[0].baseUpdatedAt).toBe(T1);
    expect(body.updates[1]).not.toHaveProperty('baseUpdatedAt');
  });

  it('is never the stored serverUpdatedAt of the row', () => {
    const payload = JournalApi._formatEntryForApi(entry({ serverUpdatedAt: '2026-12-11T00:00:00.000Z' }));
    expect(payload).not.toHaveProperty('baseUpdatedAt');
    expect(payload).not.toHaveProperty('serverUpdatedAt');
  });
});

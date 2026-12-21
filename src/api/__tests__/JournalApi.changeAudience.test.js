/**
 * 071 T003: the audience-only update and readAudience (contracts/phone.md).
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

const memory = (extra) => ({
  local_id: 'local-1',
  journal_id: 'journal-1',
  date: '2026-11-08',
  content_blocks: [{ type: 'text', content: 'The lake', order: 0 }],
  ...extra,
});
const sent = () => JSON.parse(JSON.stringify(ApiClient.patch.mock.calls[0][1]));

beforeEach(() => {
  jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'srv-1', resolvedAudience: [{ userId: 'u1' }] });
});
afterEach(() => jest.restoreAllMocks());

describe('updateEntry with audienceOnly', () => {
  it('sends a people list as the audience alone, with no content', async () => {
    await JournalApi.updateEntry('srv-1', memory({ visibility: 'custom', sharedWith: ['u1', 'u2'] }), null, { audienceOnly: true });
    expect(sent()).toEqual({ audience: { kind: 'people', userIds: ['u1', 'u2'] }, audienceChanged: true });
  });

  it.each(['private', 'family', 'friends', 'family_friends'])('sends the word %s alone', async (word) => {
    await JournalApi.updateEntry('srv-1', memory({ visibility: word }), null, { audienceOnly: true });
    expect(sent()).toEqual({ visibility: word, audienceChanged: true });
  });

  it('sends immediate_family as an audience kind', async () => {
    await JournalApi.updateEntry('srv-1', memory({ visibility: 'family', pendingAudienceKind: 'immediate_family' }), null, { audienceOnly: true });
    expect(sent()).toEqual({ audience: { kind: 'immediate_family' }, audienceChanged: true });
  });

  it('returns the server answer', async () => {
    const r = await JournalApi.updateEntry('srv-1', memory({ visibility: 'friends' }), null, { audienceOnly: true });
    expect(r.type).toBe(JournalApiResponseType.UPDATED);
    expect(r.data.resolvedAudience).toEqual([{ userId: 'u1' }]);
  });

  it('throws and sends nothing for custom with no list', async () => {
    await expect(JournalApi.updateEntry('srv-1', memory({ visibility: 'custom' }), null, { audienceOnly: true })).rejects.toThrow();
    expect(ApiClient.patch).not.toHaveBeenCalled();
  });

  it('lets a failure through', async () => {
    ApiClient.patch.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
    await expect(JournalApi.updateEntry('srv-1', memory({ visibility: 'friends' }), null, { audienceOnly: true })).rejects.toThrow('boom');
  });

  it('leaves a full update unchanged', async () => {
    await JournalApi.updateEntry('srv-1', memory({ visibility: 'friends' }));
    expect(sent().contentBlocks || sent().content_blocks || sent().blocks).toBeDefined();
  });
});

describe('readAudience', () => {
  it('gives visibility and the stored list', async () => {
    jest.spyOn(ApiClient, 'get').mockResolvedValue({ id: 's', visibility: 'custom', sharedWith: ['u1'] });
    await expect(JournalApi.readAudience('s')).resolves.toEqual({ visibility: 'custom', sharedWith: ['u1'] });
  });
  it('gives null for a word memory', async () => {
    jest.spyOn(ApiClient, 'get').mockResolvedValue({ id: 's', visibility: 'family', sharedWith: null });
    await expect(JournalApi.readAudience('s')).resolves.toEqual({ visibility: 'family', sharedWith: null });
  });
  it('throws on failure', async () => {
    jest.spyOn(ApiClient, 'get').mockRejectedValue(new Error('offline'));
    await expect(JournalApi.readAudience('s')).rejects.toThrow('offline');
  });
});

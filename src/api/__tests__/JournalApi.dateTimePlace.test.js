/**
 * 067 T036 (RED for T037): the wire shape for a changed time of day and a removed place
 * (FR-008, FR-010; research R1; contracts/api.md).
 *
 * The backend already accepts both, on `PATCH journals/entries/{id}` and on the sync twin inside
 * `POST journals/sync` (`UpdateJournalEntryRequest` / `UpdateSyncEntry`, feature 060 and 067):
 *
 *   - `timeOfDay`: "HH:mm", 24-hour, zero-padded (`TimeOfDayFormat.IsValid`). Its own doc comment:
 *     "the phone does not know this field yet" -- this is the gap that closes.
 *   - `clearLocation: true`: removes the place; wins over `location` when both are sent
 *     (contracts/api.md, research R1: "a separate flag cannot be confused with not sent").
 *
 * `JournalApi._formatEntryForApi` sends neither today -- there is no `timeOfDay` anywhere in the
 * file, and `location` is simply `undefined` whenever `entry.location` has no lat/lng, which on
 * the wire means "unchanged", not "removed" (research R1's whole finding).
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

const entry = (overrides = {}) => ({
  local_id: 'local-1',
  journal_id: 'journal-1',
  date: '2026-11-08',
  visibility: 'private',
  contentBlocks: [{ type: 'text', content: 'the quay at dusk', order: 0 }],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('time of day on the wire (060, 067)', () => {
  it('sends a chosen time as "HH:mm", 24-hour and zero-padded', () => {
    const payload = JournalApi._formatEntryForApi(entry({ time: { hour: 9, minute: 5 } }));
    expect(payload.timeOfDay).toBe('09:05');
  });

  it('zero-pads a midnight hour and a single-digit minute together', () => {
    const payload = JournalApi._formatEntryForApi(entry({ time: { hour: 0, minute: 5 } }));
    expect(payload.timeOfDay).toBe('00:05');
  });

  it('sends no time at all for a memory that has never had one, rather than a guessed midnight', () => {
    const payload = JournalApi._formatEntryForApi(entry({ time: null }));
    expect(payload.timeOfDay).toBeFalsy();
  });

  it('goes out on PATCH for an update', async () => {
    const patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'e1' });

    await JournalApi.updateEntry('srv-1', entry({ time: { hour: 15, minute: 40 }, visibility: 'private' }));

    expect(patch.mock.calls[0][1].timeOfDay).toBe('15:40');
  });

  it('goes out on batch sync for an update too', async () => {
    const post = jest
      .spyOn(ApiClient, 'post')
      .mockResolvedValue({ created: [], updated: [], deleted: [] });

    await JournalApi.batchSync({
      creates: [],
      updates: [{ entry: entry({ time: { hour: 15, minute: 40 }, visibility: 'private' }), serverId: 'srv-1' }],
      deletes: [],
    });

    expect(post.mock.calls[0][1].updates[0].timeOfDay).toBe('15:40');
  });
});

describe('removing a place: clearLocation (research R1)', () => {
  it('sends clearLocation: true and no location, when the entry says the place was cleared', () => {
    const payload = JournalApi._formatEntryForApi(entry({ clearLocation: true, location: null }));

    expect(payload.clearLocation).toBe(true);
    expect(payload.location).toBeUndefined();
  });

  it('sends no clearLocation at all for an entry that was never asked to clear one', () => {
    // The 0,0 convention is explicitly rejected by research R1 as ambiguous with "not sent";
    // absence of the flag must be the ordinary case, not a value of false that still appears.
    const payload = JournalApi._formatEntryForApi(entry({ location: null }));
    expect(payload).not.toHaveProperty('clearLocation');
  });

  it('wins over a location on the same entry, per contracts/api.md ("wins over location if both are sent")', () => {
    const payload = JournalApi._formatEntryForApi(
      entry({ clearLocation: true, location: { lat: 38.7, lng: -9.1, name: 'Alfama' } }),
    );

    expect(payload.clearLocation).toBe(true);
    // Sending both leaves the server to pick: the client is the one place this ambiguity can be
    // removed for good, and the spec gives clearLocation the win, so the field it would not
    // apply must not travel at all.
    expect(payload.location).toBeUndefined();
  });

  it('goes out on PATCH for an update', async () => {
    const patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'e1' });

    await JournalApi.updateEntry('srv-1', entry({ clearLocation: true, location: null, visibility: 'private' }));

    expect(patch.mock.calls[0][1].clearLocation).toBe(true);
  });

  it('goes out on batch sync for an update too', async () => {
    const post = jest
      .spyOn(ApiClient, 'post')
      .mockResolvedValue({ created: [], updated: [], deleted: [] });

    await JournalApi.batchSync({
      creates: [],
      updates: [{ entry: entry({ clearLocation: true, location: null, visibility: 'private' }), serverId: 'srv-1' }],
      deletes: [],
    });

    expect(post.mock.calls[0][1].updates[0].clearLocation).toBe(true);
  });
});

/**
 * 098 T006 (RED for T010): `location.capturedAt` goes out with an entry's own place and each
 * content block's (and media item's) place, on create, update and `/sync` (FR-016;
 * specs/097-trip-locations-backend/contracts/trip-location-api.md,
 * specs/098-trip-locations-phone/contracts/phone-contract.md).
 *
 * `capturedAt` here is the device's own instant for the GPS fix (ISO 8601 UTC), nested under
 * `location` -- distinct from the piece-level `capturedAt` sequence `journalBlocks.js` already
 * uses for capture ordering on the block/media object itself. This file is only about the
 * nested `location.capturedAt`.
 *
 * FR-016 also says the phone "MUST NOT look up place names itself, since the server works them
 * out" -- so alongside `capturedAt` going out, this file pins that `_formatEntryForApi` sends a
 * `location.name` exactly as given (or none at all), never one invented at this layer.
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
  contentBlocks: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe("location.capturedAt on the entry's own place (FR-016)", () => {
  it('sends it alongside lat/lng/name when the location carries one', () => {
    const out = JournalApi._formatEntryForApi(entry({
      location: { lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-20T10:15:00.000Z' },
    }));
    expect(out.location).toEqual({
      lat: 38.7, lng: -9.1, name: 'Alfama', capturedAt: '2026-12-20T10:15:00.000Z',
    });
  });

  it('sends none when the location carries no capturedAt, rather than inventing one', () => {
    const out = JournalApi._formatEntryForApi(entry({
      location: { lat: 38.7, lng: -9.1, name: 'Alfama' },
    }));
    expect(out.location.capturedAt).toBeFalsy();
  });

  it('does not invent a place name at this layer -- a location with no name sends none, with its capturedAt still present', () => {
    const out = JournalApi._formatEntryForApi(entry({
      location: { lat: 1, lng: 2, capturedAt: '2026-12-20T10:15:00.000Z' },
    }));
    expect(out.location.name).toBeFalsy();
    expect(out.location.capturedAt).toBe('2026-12-20T10:15:00.000Z');
  });

  it('goes out on create', async () => {
    const post = jest.spyOn(ApiClient, 'post').mockResolvedValue({ id: 'e1' });

    await JournalApi.createEntry(entry({
      location: { lat: 1, lng: 2, capturedAt: '2026-12-20T10:15:00.000Z' },
    }));

    expect(post.mock.calls[0][1].location.capturedAt).toBe('2026-12-20T10:15:00.000Z');
  });

  it('goes out on PATCH for an update', async () => {
    const patch = jest.spyOn(ApiClient, 'patch').mockResolvedValue({ id: 'e1' });

    await JournalApi.updateEntry('srv-1', entry({
      location: { lat: 1, lng: 2, capturedAt: '2026-12-20T10:15:00.000Z' },
    }));

    expect(patch.mock.calls[0][1].location.capturedAt).toBe('2026-12-20T10:15:00.000Z');
  });

  it('goes out on batch sync for a create and an update', async () => {
    const post = jest
      .spyOn(ApiClient, 'post')
      .mockResolvedValue({ created: [], updated: [], deleted: [] });

    await JournalApi.batchSync({
      creates: [entry({ location: { lat: 1, lng: 2, capturedAt: '2026-12-20T10:15:00.000Z' } })],
      updates: [{
        entry: entry({ location: { lat: 3, lng: 4, capturedAt: '2026-12-21T08:00:00.000Z' } }),
        serverId: 'srv-2',
      }],
      deletes: [],
    });

    const body = post.mock.calls[0][1];
    expect(body.creates[0].location.capturedAt).toBe('2026-12-20T10:15:00.000Z');
    expect(body.updates[0].location.capturedAt).toBe('2026-12-21T08:00:00.000Z');
  });
});

describe("location.capturedAt on a content block's own place (FR-016)", () => {
  it('carries a content block location the same way', () => {
    const out = JournalApi._formatEntryForApi(entry({
      location: { lat: 1, lng: 2 },
      contentBlocks: [
        { type: 'text', content: 'a', location: { lat: 5, lng: 6, capturedAt: '2026-12-20T09:00:00.000Z' } },
        { type: 'text', content: 'b', location: { lat: 7, lng: 8 } },
        { type: 'text', content: 'c' },
      ],
    }));

    expect(out.contentBlocks[0].location).toEqual({ lat: 5, lng: 6, capturedAt: '2026-12-20T09:00:00.000Z' });
    expect(out.contentBlocks[1].location.capturedAt).toBeFalsy();
    expect('location' in out.contentBlocks[2]).toBe(false);
  });

  it("carries a media item's own location the same way (FR-013/FR-016)", () => {
    const out = JournalApi._formatEntryForApi(entry({
      location: { lat: 1, lng: 2 },
      contentBlocks: [
        {
          type: 'photo',
          location: { lat: 1, lng: 2 },
          media: [
            { uri: 'a', location: { lat: 9, lng: 10, capturedAt: '2026-12-20T09:05:00.000Z' } },
            { uri: 'b', location: { lat: 3, lng: 4 } },
            { uri: 'c' },
          ],
        },
      ],
    }));

    const media = out.contentBlocks[0].media;
    expect(media[0].location).toEqual({ lat: 9, lng: 10, capturedAt: '2026-12-20T09:05:00.000Z' });
    expect(media[1].location.capturedAt).toBeFalsy();
    expect('location' in media[2]).toBe(false);
  });
});

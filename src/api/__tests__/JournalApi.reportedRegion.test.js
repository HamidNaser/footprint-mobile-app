/**
 * The phone sends the place names the device already knows (feature 030, US5).
 *
 * `location.reported` carries city / region / country / countryCode exactly as the device
 * gave them, and only the ones present. Old entries without them send no `reported` at all,
 * so the server falls back to its own naming (FR-015). Content-block locations follow the
 * same rule, because the contract lists them among the places `reported` appears.
 */

import { JournalApi } from '../JournalApi';

jest.mock('../ApiClient', () => ({
  ApiClient: { post: jest.fn().mockResolvedValue({ id: 'server-1' }) },
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOnline: jest.fn().mockReturnValue(true) },
}));

const base = {
  localId: 'local-1',
  journalId: 'j1',
  contentBlocks: [],
  visibility: 'private',
  createdAt: '2026-08-05T12:00:00.000Z',
  updatedAt: '2026-08-05T12:00:00.000Z',
};

describe('_formatEntryForApi reported region', () => {
  it('sends the four values exactly as stored', () => {
    const out = JournalApi._formatEntryForApi({
      ...base,
      location: {
        lat: 38.88, lng: -94.66, name: 'Deanna Rose Farmstead',
        city: 'Overland Park', region: 'KS', country: 'United States', countryCode: 'US',
      },
    });
    expect(out.location).toEqual({
      lat: 38.88, lng: -94.66, name: 'Deanna Rose Farmstead',
      reported: { city: 'Overland Park', region: 'KS', country: 'United States', countryCode: 'US' },
    });
  });

  it('sends only the keys that are present, without normalising', () => {
    const out = JournalApi._formatEntryForApi({
      ...base,
      location: { lat: 1, lng: 2, name: 'x', city: '  paris ', region: null, country: '', countryCode: 'fr' },
    });
    expect(out.location.reported).toEqual({ city: '  paris ', countryCode: 'fr' });
  });

  it('sends no reported for an entry without any of them', () => {
    const out = JournalApi._formatEntryForApi({
      ...base,
      location: { lat: 1, lng: 2, name: 'x', city: null },
    });
    expect(out.location).toEqual({ lat: 1, lng: 2, name: 'x' });
    expect('reported' in out.location).toBe(false);
  });

  it('carries a content block location the same way', () => {
    const out = JournalApi._formatEntryForApi({
      ...base,
      location: { lat: 1, lng: 2, name: 'x' },
      contentBlocks: [
        { type: 'text', content: 'a', location: { lat: 1, lng: 2, name: 'x', city: 'Paris', countryCode: 'FR' } },
        { type: 'text', content: 'b', location: { lat: 1, lng: 2, name: 'x' } },
        { type: 'text', content: 'c' },
      ],
    });
    expect(out.contentBlocks[0].location).toEqual({
      lat: 1, lng: 2, name: 'x', reported: { city: 'Paris', countryCode: 'FR' },
    });
    expect(out.contentBlocks[1].location).toEqual({ lat: 1, lng: 2, name: 'x' });
    expect('location' in out.contentBlocks[2]).toBe(false);
  });

  it('carries media-item locations the same way (FR-013)', () => {
    const out = JournalApi._formatEntryForApi({
      ...base,
      location: { lat: 1, lng: 2, name: 'x' },
      contentBlocks: [
        {
          type: 'photo',
          location: { lat: 1, lng: 2, name: 'x' },
          media: [
            { uri: 'a', location: { lat: 1, lng: 2, name: 'x', city: 'Paris', region: 'IDF', country: 'France', countryCode: 'FR' } },
            { uri: 'b', location: { lat: 3, lng: 4 } },
            { uri: 'c' },
          ],
        },
      ],
    });
    const media = out.contentBlocks[0].media;
    expect(media[0].location).toEqual({
      lat: 1, lng: 2, name: 'x',
      reported: { city: 'Paris', region: 'IDF', country: 'France', countryCode: 'FR' },
    });
    expect(media[1].location).toEqual({ lat: 3, lng: 4 });
    expect('location' in media[2]).toBe(false);
  });
});

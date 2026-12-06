/** 037 T040 -- Hub place search: the call, the display form, and telling "unavailable" from "none". */
import { searchPlaces, placeDisplay } from '../PlaceSearchService';

const reply = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body)),
});
const AMMAN = { key: 'geo:JO.16.amman', name: 'Amman', region: 'Amman Governorate', country: 'Jordan', countryCode: 'JO' };

beforeEach(() => { global.fetch = jest.fn(); });

describe('searchPlaces', () => {
  it('calls places/search with the encoded, trimmed text, the limit and the token', async () => {
    global.fetch.mockResolvedValue(reply(200, { places: [AMMAN] }));
    await searchPlaces('  Ain Zeitun ', 'tok', 5);
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toContain('/places/search?q=Ain%20Zeitun&limit=5');
    expect(opts.headers.Authorization).toBe('Bearer tok');
  });

  it('defaults the limit to 8', async () => {
    global.fetch.mockResolvedValue(reply(200, { places: [] }));
    await searchPlaces('am', 'tok');
    expect(global.fetch.mock.calls[0][0]).toContain('limit=8');
  });

  it('returns the places', async () => {
    global.fetch.mockResolvedValue(reply(200, { places: [AMMAN] }));
    expect(await searchPlaces('amman', 'tok')).toEqual({ unavailable: false, places: [AMMAN] });
  });

  it('a missing places array is an empty list, not unavailable', async () => {
    global.fetch.mockResolvedValue(reply(200, {}));
    expect(await searchPlaces('zz', 'tok')).toEqual({ unavailable: false, places: [] });
  });

  it('does not call the Hub under 2 characters', async () => {
    expect(await searchPlaces(' a ', 'tok')).toEqual({ unavailable: false, places: [] });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('does not call the Hub over 100 characters, and is not "unavailable"', async () => {
    expect(await searchPlaces(` ${'a'.repeat(101)} `, 'tok')).toEqual({ unavailable: false, places: [] });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('503 places_not_loaded is unavailable', async () => {
    global.fetch.mockResolvedValue(reply(503, { code: 'places_not_loaded' }));
    expect(await searchPlaces('amman', 'tok')).toEqual({ unavailable: true, places: [] });
  });

  it('any other failure or a network error is unavailable, never "no places"', async () => {
    global.fetch.mockResolvedValue(reply(500, {}));
    expect((await searchPlaces('amman', 'tok')).unavailable).toBe(true);
    global.fetch.mockRejectedValue(new Error('offline'));
    expect((await searchPlaces('amman', 'tok')).unavailable).toBe(true);
  });
});

describe('placeDisplay', () => {
  it('is "name, region, country"', () => {
    expect(placeDisplay(AMMAN)).toBe('Amman, Amman Governorate, Jordan');
  });
  it('leaves out missing or repeated parts', () => {
    expect(placeDisplay({ name: 'Monaco', region: '', country: 'Monaco' })).toBe('Monaco');
    expect(placeDisplay({ name: 'X', region: null, country: 'Y' })).toBe('X, Y');
  });
});

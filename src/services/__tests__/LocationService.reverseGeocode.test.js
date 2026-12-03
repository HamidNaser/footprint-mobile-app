import * as Location from 'expo-location';
import { LocationService } from '../LocationService';

/**
 * FR-012 (feature 030): the phone sends the city, state, country and country code it
 * already has for a memory's position. `reverseGeocode` must hand the ISO country code
 * through from the device result, and null when the device omits it.
 */
jest.mock('expo-location', () => ({
  ...jest.requireActual('expo-location'),
  reverseGeocodeAsync: jest.fn(),
}));

describe('LocationService.reverseGeocode', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    Location.reverseGeocodeAsync.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns isoCountryCode from the device result', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([
      {
        name: 'Eiffel Tower',
        street: 'Champ de Mars',
        city: 'Paris',
        region: 'Ile-de-France',
        country: 'France',
        isoCountryCode: 'FR',
        postalCode: '75007',
      },
    ]);

    const address = await LocationService.reverseGeocode(48.8584, 2.2945);

    expect(address.isoCountryCode).toBe('FR');
    expect(address.country).toBe('France');
    expect(address.city).toBe('Paris');
  });

  it('returns isoCountryCode as null when the device omits it', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([
      {
        name: null,
        street: null,
        city: 'Paris',
        region: null,
        country: 'France',
        postalCode: null,
      },
    ]);

    const address = await LocationService.reverseGeocode(48.8584, 2.2945);

    expect(address).toHaveProperty('isoCountryCode', null);
    expect(address.country).toBe('France');
  });

  it('returns null overall when the device finds no result', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([]);

    await expect(LocationService.reverseGeocode(0, 0)).resolves.toBeNull();
  });
});

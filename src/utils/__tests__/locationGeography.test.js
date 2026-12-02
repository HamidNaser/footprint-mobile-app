import { geographyFromAddress } from '../locationGeography';

describe('geographyFromAddress (030 T026)', () => {
  it('maps a reverse-geocode result to city, region, country and countryCode, as returned', () => {
    expect(geographyFromAddress({
      name: '1 Main St', city: 'München', region: 'Bavaria', country: 'Germany',
      isoCountryCode: 'DE', formattedAddress: 'x',
    })).toEqual({ city: 'München', region: 'Bavaria', country: 'Germany', countryCode: 'DE' });
  });

  it('leaves out what the device did not give', () => {
    expect(geographyFromAddress({ city: 'Paris', region: null, country: undefined, isoCountryCode: null }))
      .toEqual({ city: 'Paris' });
  });

  it('gives nothing when there is no reverse-geocode result', () => {
    expect(geographyFromAddress(null)).toEqual({});
    expect(geographyFromAddress(undefined)).toEqual({});
  });
});

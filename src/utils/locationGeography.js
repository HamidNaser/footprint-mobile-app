/**
 * The place-geography fields a reverse-geocode result gives a selected location
 * (030 FR-012): city, region (state), country and country code.
 *
 * Values are kept exactly as the device returned them, with no normalising (FR-013).
 * A field the device did not give is left out, never invented, so a location that was
 * typed or searched for carries none of them.
 */
const FIELDS = [
  ['city', 'city'],
  ['region', 'region'],
  ['country', 'country'],
  ['countryCode', 'isoCountryCode'],
];

export function geographyFromAddress(address) {
  const geography = {};
  if (!address) return geography;
  for (const [key, source] of FIELDS) {
    const value = address[source];
    if (value !== undefined && value !== null && value !== '') geography[key] = value;
  }
  return geography;
}

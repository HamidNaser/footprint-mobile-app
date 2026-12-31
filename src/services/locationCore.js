/**
 * The parts of LocationService that touch no device: EXIF parsing, address and distance
 * formatting, map regions. Shared by `LocationService.js` (installed apps) and
 * `LocationService.web.js` (phone browser) so the two cannot drift apart (feature 076 T030).
 */

/**
 * EXIF `DateTimeOriginal` as a zone-less local wall clock (FR-017, research.md #9).
 *
 * The tag is a bare string — `"2018:07:04 15:22:00"` — with **no zone in it**. Handed to
 * `new Date()` it silently acquires the *device's* zone, so the same file read on a phone
 * in Toronto and in a browser in Tokyo yields instants fourteen hours apart; the
 * photographs then cluster into different entries from identical input, breaking SC-005
 * and FR-008, and invisibly to anyone testing in one timezone.
 *
 * So this moves a string to a string and never constructs a `Date`. There is no moment at
 * which a zone could attach. The instant is derived later, server-side, from this value
 * plus a resolved zone (research.md #10) — never the other way round, because for a
 * pre-2016 photograph with no offset tag and no GPS the wall clock is the only knowable
 * value there is.
 *
 * **This is a shared convention, not an implementation detail.**
 * `foot-print-web/src/utils/photoImport.js` carries a byte-equivalent version, and the
 * cross-client parity test (T015) pins the two to one fixture. Change one and change both.
 *
 * ⚠️ Pass the **raw tag**. `expo-image-picker` exposes `asset.exif`, whose date fields may
 * already have been revived into `Date` objects in device-local terms; a `Date` arriving
 * here means the zone damage happened upstream, so it is refused rather than guessed at.
 *
 * @param {string|null|undefined} tag Raw `DateTimeOriginal`, colon- or hyphen-separated.
 * @returns {string|null} `YYYY-MM-DDTHH:mm:ss`, or null when there is no usable date.
 */
export function parseExifLocalDateTime(tag) {
  if (typeof tag !== 'string') return null;

  // Sub-seconds are dropped rather than rejected: real cameras write them, and the extra
  // precision has nowhere to go in a civil date-time.
  const match = tag
    .trim()
    .match(/^(\d{4})[:-](\d{2})[:-](\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/);
  if (!match) return null;

  const [, year, month, day, hour, minute, second] = match.map(Number);

  // "0000:00:00 00:00:00" is what a camera writes when its clock was never set. It is a
  // real value in the file and not a date; it belongs in the holding area (FR-013), not
  // in the year zero.
  if (year === 0) return null;

  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  // An implausible year — a camera clock reset to its epoch — is *kept*. FR-016 stores
  // the value and flags it elsewhere; refusing it here would throw away the only date the
  // file carries.
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}`;
}

/** Arithmetic rather than a Date, so this stays as zone-free as its caller. */
function daysInMonth(year, month) {
  const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month !== 2) return lengths[month - 1];
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return leap ? 29 : 28;
}

/**
 * Permission status
 */
export const PermissionStatus = {
  GRANTED: 'granted',
  DENIED: 'denied',
  UNDETERMINED: 'undetermined',
};

export class LocationServiceBase {
  /**
   * Format address object to string
   * @param {Object} address
   * @returns {string}
   */
  formatAddress(address) {
    const parts = [];
    
    if (address.name && address.name !== address.street) {
      parts.push(address.name);
    }
    if (address.street) {
      parts.push(address.street);
    }
    if (address.city) {
      parts.push(address.city);
    }
    if (address.region) {
      parts.push(address.region);
    }
    
    return parts.join(', ') || 'Unknown location';
  }

  /**
   * Calculate distance between two points (in meters)
   * @param {number} lat1
   * @param {number} lon1
   * @param {number} lat2
   * @param {number} lon2
   * @returns {number}
   */
  calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  /**
   * Format distance for display
   * @param {number} meters
   * @returns {string}
   */
  formatDistance(meters) {
    if (meters < 1000) {
      return `${Math.round(meters)} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  }

  /**
   * Extract GPS coordinates from a media asset's EXIF metadata.
   *
   * Handles the shapes expo-image-picker returns across platforms:
   * - iOS: decimal-degree numbers (GPSLatitude/GPSLongitude) with N/S/E/W refs,
   *   sometimes nested under a `{GPS}` sub-dictionary.
   * - Android: DMS/rational strings ("40/1,42/1,1751/100") or space-separated triples.
   *
   * @param {Object|null|undefined} exif - asset.exif from expo-image-picker
   * @returns {{lat: number, lng: number} | null} block-location shape, or null if no usable fix
   */
  extractLocationFromExif(exif) {
    if (!exif) return null;

    // Some iOS versions nest GPS data under a "{GPS}" dictionary.
    const gps = exif['{GPS}'] || exif.GPS || exif;

    let lat = this._parseGpsCoordinate(
      gps.GPSLatitude ?? gps.Latitude ?? exif.GPSLatitude
    );
    let lng = this._parseGpsCoordinate(
      gps.GPSLongitude ?? gps.Longitude ?? exif.GPSLongitude
    );
    if (lat == null || lng == null) return null;

    const latRef = gps.GPSLatitudeRef ?? gps.LatitudeRef ?? exif.GPSLatitudeRef;
    const lngRef = gps.GPSLongitudeRef ?? gps.LongitudeRef ?? exif.GPSLongitudeRef;
    if (typeof latRef === 'string' && latRef.trim().toUpperCase().startsWith('S')) {
      lat = -Math.abs(lat);
    }
    if (typeof lngRef === 'string' && lngRef.trim().toUpperCase().startsWith('W')) {
      lng = -Math.abs(lng);
    }

    // Reject Null Island and out-of-range values (usually means "no fix").
    if (lat === 0 && lng === 0) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

    return { lat, lng };
  }

  /**
   * Parse a single EXIF GPS coordinate value into decimal degrees.
   * Accepts a number, a decimal string, a [deg, min, sec] array, or a
   * DMS/rational string like "40/1,42/1,1751/100".
   * @returns {number | null}
   */
  _parseGpsCoordinate(value) {
    if (value == null) return null;
    if (typeof value === 'number') return isFinite(value) ? value : null;
    if (Array.isArray(value)) return this._dmsToDecimal(value[0], value[1], value[2]);
    if (typeof value === 'string') {
      const s = value.trim();
      const parts = s.split(/[\s,]+/).filter(Boolean).map((p) => {
        if (p.includes('/')) {
          const [n, d] = p.split('/').map(Number);
          return d ? n / d : n;
        }
        return parseFloat(p);
      });
      if (parts.some((p) => !isFinite(p))) return null;
      if (parts.length >= 3) return this._dmsToDecimal(parts[0], parts[1], parts[2]);
      if (parts.length === 1) return parts[0];
      return null;
    }
    return null;
  }

  /**
   * Convert degrees/minutes/seconds to decimal degrees.
   * @returns {number}
   */
  _dmsToDecimal(d, m, s) {
    return (Number(d) || 0) + (Number(m) || 0) / 60 + (Number(s) || 0) / 3600;
  }

  /**
   * Get region for map centered on location
   * @param {number} latitude
   * @param {number} longitude
   * @param {number} radiusKm - Radius in kilometers
   * @returns {{latitude: number, longitude: number, latitudeDelta: number, longitudeDelta: number}}
   */
  getRegion(latitude, longitude, radiusKm = 1) {
    // Approximate degrees for the given radius
    const latDelta = radiusKm / 111; // 1 degree ≈ 111 km
    const lonDelta = radiusKm / (111 * Math.cos(latitude * (Math.PI / 180)));

    return {
      latitude,
      longitude,
      latitudeDelta: latDelta * 2,
      longitudeDelta: lonDelta * 2,
    };
  }
}

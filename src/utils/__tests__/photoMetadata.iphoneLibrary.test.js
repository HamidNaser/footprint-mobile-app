/**
 * An iPhone photo read from the library (expo-media-library) does not look like one from the picker:
 * the EXIF sits in "{Exif}", "{GPS}" and "{TIFF}" dictionaries, the location is also on the asset, and
 * the name is `filename`. Reading only the top level lost the time zone and the place of every import.
 */
import { buildPhotoMetadata } from '../photoMetadata';

const libraryAsset = (over = {}) => ({
  filename: 'IMG_1443.HEIC',
  creationTime: 1790000000000,
  location: { latitude: 38.98, longitude: -94.67 },
  exif: {
    '{Exif}': { DateTimeOriginal: '2026:11:25 14:00:05', OffsetTimeOriginal: '-06:00', LensModel: 'Back' },
    '{TIFF}': { Make: 'Apple', Model: 'iPhone' },
    '{GPS}': { Latitude: 38.9822, LatitudeRef: 'N', Longitude: 94.6708, LongitudeRef: 'W', Altitude: 320.5 },
  },
  ...over,
});

it('reads the date, time zone, place and camera from the nested dictionaries', () => {
  expect(buildPhotoMetadata(libraryAsset())).toMatchObject({
    takenAtLocal: '2026-11-25T14:00:05',
    takenAtSource: 'exif.DateTimeOriginal',
    takenAtOffsetMinutes: -360,
    rawLat: 38.9822,
    rawLng: -94.6708,
    altitude: 320.5,
    latLngSource: 'exif_gps',
    cameraMake: 'Apple',
    cameraModel: 'iPhone',
    lens: 'Back',
    originalFileName: 'IMG_1443.HEIC',
  });
});

it('signs southern and eastern coordinates, and a height below sea level', () => {
  const gps = { Latitude: 33.9, LatitudeRef: 'S', Longitude: 151.2, LongitudeRef: 'E', Altitude: 4, AltitudeRef: 1 };

  expect(buildPhotoMetadata(libraryAsset({ exif: { '{GPS}': gps } }))).toMatchObject({
    rawLat: -33.9, rawLng: 151.2, altitude: -4,
  });
});

it('takes the place the library holds when the file has none', () => {
  expect(buildPhotoMetadata(libraryAsset({ exif: {} }))).toMatchObject({
    rawLat: 38.98, rawLng: -94.67, latLngSource: 'device_fix',
  });
});

it('keeps the whole file payload as it was', () => {
  const asset = libraryAsset();

  expect(buildPhotoMetadata(asset).rawMetadata).toBe(asset.exif);
});

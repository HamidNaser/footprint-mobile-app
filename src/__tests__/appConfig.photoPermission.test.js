/** 080 T012 -- Android 13+ photograph permission, declared through the expo-media-library config plugin. */
const fs = require('fs');
const path = require('path');

const APP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'app.json'), 'utf8'));
const entry = APP.expo.plugins.find((p) => (Array.isArray(p) ? p[0] : p) === 'expo-media-library');

describe('app.json: expo-media-library plugin (080)', () => {
  it('is listed with photographs-only granular permission, so READ_MEDIA_IMAGES is declared', () => {
    expect(Array.isArray(entry)).toBe(true);
    expect(entry[1].granularPermissions).toEqual(['photo']);
  });

  it('leaves the iPhone photo-library text exactly as it was', () => {
    expect(entry[1].photosPermission).toBe(APP.expo.ios.infoPlist.NSPhotoLibraryUsageDescription);
    // Without savePhotosPermission the plugin would add its own default "save photos" text.
    expect(entry[1].savePhotosPermission).toBe(APP.expo.ios.infoPlist.NSPhotoLibraryUsageDescription);
    expect(APP.expo.ios.infoPlist.NSPhotoLibraryUsageDescription).toBe(
      'FootPrint needs photo library access to save and share your memories.',
    );
  });
});

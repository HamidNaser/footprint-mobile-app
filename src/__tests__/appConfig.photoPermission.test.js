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

  it('declares ACCESS_MEDIA_LOCATION, without which Android 10+ cannot read a chosen photograph', () => {
    // expo-media-library's Android getAssetInfoAsync always reads EXIF location through
    // MediaStore.setRequireOriginal, which throws without ACCESS_MEDIA_LOCATION. With the permission
    // in the manifest, requestPermissionsAsync(false, ['photo']) asks for it automatically.
    expect(entry[1].isAccessMediaLocationEnabled).toBe(true);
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

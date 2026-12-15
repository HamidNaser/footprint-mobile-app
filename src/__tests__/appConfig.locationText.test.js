/** 054 T022 -- iOS location permission text (FR-014, FR-023): plain words, no company named. */
const fs = require('fs');
const path = require('path');

const APP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'app.json'), 'utf8'));
const TEXT =
  'FootPrint uses your location to tag your memories and to check whether a local privacy rule applies. It does not keep your location for that check.';

describe('iOS location usage strings', () => {
  const plist = APP.expo.ios.infoPlist;
  const keys = Object.keys(plist).filter((k) => /^NSLocation.*UsageDescription$/.test(k));

  it('has at least one location usage string', () => {
    expect(keys.length).toBeGreaterThan(0);
  });

  it.each(keys)('%s is the agreed text and names no company', (k) => {
    expect(plist[k]).toBe(TEXT);
    expect(plist[k]).not.toMatch(/google|apple|amazon|aws|mapbox|nominatim|openstreetmap/i);
  });
});

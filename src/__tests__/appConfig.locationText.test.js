/** 054 T022 -- iOS location permission text (FR-014, FR-023): plain words, no company named. */
const fs = require('fs');
const path = require('path');

const APP = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'app.json'), 'utf8'));
const TEXT =
  'Save where you are with each entry. Many features, like your trips and your Timeline, work best with it. You choose who sees it. FootPrint also uses your location to check whether a local privacy rule applies, and does not keep it for that check.';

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

import appConfig from '../../app.json';

describe('appConfig.location', () => {
  describe('iOS location usage descriptions', () => {
    it('should have NSLocationWhenInUseUsageDescription with the agreed FR-001 text', () => {
      const expectedText = 'Save where you are with each entry. Many features, like your trips and your Timeline, work best with it. You choose who sees it. FootPrint also uses your location to check whether a local privacy rule applies, and does not keep it for that check.';
      const actual = appConfig.expo.ios.infoPlist.NSLocationWhenInUseUsageDescription;
      expect(actual).toBe(expectedText);
    });

    it('should have NSLocationAlwaysAndWhenInUseUsageDescription with the agreed FR-001 text', () => {
      const expectedText = 'Save where you are with each entry. Many features, like your trips and your Timeline, work best with it. You choose who sees it. FootPrint also uses your location to check whether a local privacy rule applies, and does not keep it for that check.';
      const actual = appConfig.expo.ios.infoPlist.NSLocationAlwaysAndWhenInUseUsageDescription;
      expect(actual).toBe(expectedText);
    });

    it('should keep both iOS location descriptions identical', () => {
      const whenInUse = appConfig.expo.ios.infoPlist.NSLocationWhenInUseUsageDescription;
      const alwaysAndWhenInUse = appConfig.expo.ios.infoPlist.NSLocationAlwaysAndWhenInUseUsageDescription;
      expect(whenInUse).toBe(alwaysAndWhenInUse);
    });
  });

  describe('Android location permissions', () => {
    it('should still declare ACCESS_FINE_LOCATION', () => {
      const permissions = appConfig.expo.android.permissions;
      expect(permissions).toContain('ACCESS_FINE_LOCATION');
    });

    it('should still declare ACCESS_COARSE_LOCATION', () => {
      const permissions = appConfig.expo.android.permissions;
      expect(permissions).toContain('ACCESS_COARSE_LOCATION');
    });
  });
});

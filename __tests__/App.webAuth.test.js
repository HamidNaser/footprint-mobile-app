// 076 T019: on the phone version (web) App.js completes a Google sign-in redirect once, at the
// root, so the person lands back in the app. On iOS and Android nothing changes (FR-014).
const mockComplete = jest.fn(() => ({ type: 'dismiss' }));

jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: (...a) => mockComplete(...a) }));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: () => null }));
jest.mock('../src/context/AuthContext', () => ({ AuthProvider: () => null }));
jest.mock('../src/context/SyncContext', () => ({ SyncProvider: () => null }));
jest.mock('../src/context/RealtimeContext', () => ({ RealtimeProvider: () => null }));
jest.mock('../src/navigation/AppNavigator', () => () => null);
jest.mock('../src/theme/LookProvider', () => ({
  LookProvider: () => null,
  readLook: jest.fn(async () => 'white'),
  useLook: () => ({ look: 'white' }),
}));
jest.mock('../src/theme/fonts', () => ({ loadJournalFonts: jest.fn() }));

const loadApp = (os) => {
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    require('../App');
  });
};

describe('App root sign-in completion', () => {
  beforeEach(() => mockComplete.mockClear());

  it('completes the auth session once on web', () => {
    loadApp('web');
    expect(mockComplete).toHaveBeenCalledTimes(1);
  });

  it.each(['ios', 'android'])('does not call it from the root on %s', (os) => {
    loadApp(os);
    expect(mockComplete).not.toHaveBeenCalled();
  });
});

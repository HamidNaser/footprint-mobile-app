/**
 * 059 T009: the navigator follows the look (FR-004) and is unchanged on White (FR-002).
 *
 * - The navigation container's theme is built from the palette. On White it is React
 *   Navigation's own `DefaultTheme`, exactly -- today the container has no theme prop and so draws
 *   DefaultTheme; the `nav*` roles hold those very values on White.
 * - The tab bar tints, and the loading screen's spinner and background, read the palette: on
 *   White the same pixels as today's `'#2B7DE9'`, `'gray'` and `'#fff'`.
 *
 * Same mocking discipline as the other AppNavigator suites: `jest.doMock` + `resetModules` +
 * `require`, leaf screens replaced by stand-ins.
 */
const { normaliseColour } = require('../../../scripts/colourBaseline');

const SCREEN_NAMES = [
  'HomeScreen', 'JournalScreen', 'PersonJournalScreen', 'FamilySummaryScreen', 'FamilyScreen',
  'FriendsScreen', 'PlacesScreen', 'TimelineScreen', 'ProfileScreen', 'SettingsScreen',
  'DeleteAccountScreen', 'ChangePasswordScreen', 'HelpScreen', 'PeopleScreen', 'FacePersonScreen', 'ImportScreen', 'ChoosePhotosScreen', 'SharePhotosScreen', 'UndatedPhotosScreen',
  'StoryBacklogScreen', 'LoginScreen', 'InterviewModeScreen', 'EventsScreen', 'EventDetailScreen',
  'EventFormScreen', 'EventMemoriesScreen', 'AddEventMemoryScreen', 'capture/CaptureScreen', 'PlaceMemoryScreen',
];

const mockThemes = [];
const mockTabScreenOptions = [];
let mockAuthState;

function setUp() {
  jest.resetModules();
  mockThemes.length = 0;
  mockTabScreenOptions.length = 0;

  SCREEN_NAMES.forEach((name) => {
    jest.doMock(`../../screens/${name}`, () => {
      const ReactLib = require('react');
      const { Text } = require('react-native');
      const Stub = () => ReactLib.createElement(Text, null, name);
      Stub.displayName = name;
      return { __esModule: true, default: Stub };
    });
  });
  jest.doMock('../../context/AuthContext', () => ({ useAuth: () => mockAuthState }));
  jest.doMock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) },
  }));
  jest.doMock('@react-navigation/native', () => {
    const actual = jest.requireActual('@react-navigation/native');
    const ReactLib = require('react');
    const NavigationContainer = ReactLib.forwardRef((props, ref) => {
      mockThemes.push(props.theme);
      return ReactLib.createElement(actual.NavigationContainer, { ...props, ref });
    });
    return { ...actual, NavigationContainer };
  });
  // The root stack renders MainTabs only, so the tab navigator's options can be read.
  jest.doMock('@react-navigation/native-stack', () => ({
    createNativeStackNavigator: () => ({
      Navigator: ({ children }) => children,
      Screen: ({ name, component: C }) => {
        const ReactLib = require('react');
        return name === 'MainTabs' ? ReactLib.createElement(C) : null;
      },
    }),
  }));
  jest.doMock('@react-navigation/bottom-tabs', () => ({
    createBottomTabNavigator: () => ({
      Navigator: ({ screenOptions }) => {
        mockTabScreenOptions.push(screenOptions);
        return null;
      },
      Screen: () => null,
    }),
  }));

  const React = require('react');
  const { create, act } = require('react-test-renderer');
  const { DefaultTheme } = require('@react-navigation/native');
  const { LookProvider, useLook } = require('../../theme/LookProvider');
  const { palettes } = require('../../theme/palettes');
  const nav = require('../AppNavigator');
  return { React, create, act, DefaultTheme, LookProvider, useLook, palettes, nav };
}

async function render(env, look) {
  const { React, create, act, LookProvider, useLook, nav } = env;
  const handle = {};
  function Grab() {
    handle.setLook = useLook().setLook;
    return null;
  }
  const app = React.createElement(nav.default);
  const element = look
    ? React.createElement(LookProvider, { initialLook: look }, app, React.createElement(Grab))
    : app;
  await act(async () => {
    handle.tree = create(element);
  });
  return handle;
}

function tabOptions() {
  const screenOptions = mockTabScreenOptions[mockTabScreenOptions.length - 1];
  return screenOptions({ route: { name: 'Home' } });
}

describe('navigationTheme', () => {
  it('on White is exactly React Navigation\'s DefaultTheme (what the container drew with no theme)', () => {
    const env = setUp();
    expect(env.nav.navigationTheme(env.palettes.white, 'white')).toEqual(env.DefaultTheme);
  });

  it('on Dark is a dark theme built from the Dark palette', () => {
    const env = setUp();
    const theme = env.nav.navigationTheme(env.palettes.dark, 'dark');
    const p = env.palettes.dark;
    expect(theme.dark).toBe(true);
    expect(theme.fonts).toEqual(env.DefaultTheme.fonts);
    expect(theme.colors).toEqual({
      primary: p.navPrimary,
      background: p.navBackground,
      card: p.navCard,
      text: p.navText,
      border: p.navBorder,
      notification: p.navNotification,
    });
  });
});

describe('the app on White (no change from today)', () => {
  beforeEach(() => {
    mockAuthState = { isAuthenticated: true, isLoading: false };
  });

  it('gives the container DefaultTheme', async () => {
    const env = setUp();
    const { tree } = await render(env, null);
    expect(mockThemes[mockThemes.length - 1]).toEqual(env.DefaultTheme);
    await env.act(async () => tree.unmount());
  });

  it('tints the tab bar as today', async () => {
    const env = setUp();
    const { tree } = await render(env, null);
    const o = tabOptions();
    expect(normaliseColour(o.tabBarActiveTintColor)).toBe(normaliseColour('#2B7DE9'));
    expect(normaliseColour(o.tabBarInactiveTintColor)).toBe(normaliseColour('gray'));
    expect(o.headerShown).toBe(false);
    await env.act(async () => tree.unmount());
  });

  it('draws the loading screen as today', async () => {
    mockAuthState = { isAuthenticated: false, isLoading: true };
    const env = setUp();
    const { tree } = await render(env, null);
    const { ActivityIndicator, StyleSheet } = require('react-native');
    const spinner = tree.root.findByType(ActivityIndicator);
    expect(normaliseColour(spinner.props.color)).toBe(normaliseColour('#2B7DE9'));
    const bg = StyleSheet.flatten(spinner.parent.props.style).backgroundColor;
    expect(normaliseColour(bg)).toBe(normaliseColour('#fff'));
    await env.act(async () => tree.unmount());
  });
});

describe('the app on Dark', () => {
  beforeEach(() => {
    mockAuthState = { isAuthenticated: true, isLoading: false };
  });

  it('gives the container the dark navigation theme', async () => {
    const env = setUp();
    const { tree } = await render(env, 'dark');
    expect(mockThemes[mockThemes.length - 1]).toEqual(env.nav.navigationTheme(env.palettes.dark, 'dark'));
    await env.act(async () => tree.unmount());
  });

  it('tints the tab bar from the Dark palette', async () => {
    const env = setUp();
    const { tree } = await render(env, 'dark');
    const o = tabOptions();
    expect(o.tabBarActiveTintColor).toBe(env.palettes.dark.brand);
    expect(o.tabBarInactiveTintColor).toBe(env.palettes.dark.tabInactive);
    await env.act(async () => tree.unmount());
  });

  it('draws the loading screen dark', async () => {
    mockAuthState = { isAuthenticated: false, isLoading: true };
    const env = setUp();
    const { tree } = await render(env, 'dark');
    const { ActivityIndicator, StyleSheet } = require('react-native');
    const spinner = tree.root.findByType(ActivityIndicator);
    expect(spinner.props.color).toBe(env.palettes.dark.brand);
    expect(StyleSheet.flatten(spinner.parent.props.style).backgroundColor).toBe(env.palettes.dark.surface);
    await env.act(async () => tree.unmount());
  });

  it('repaints at once when the look changes', async () => {
    const env = setUp();
    const handle = await render(env, 'white');
    expect(mockThemes[mockThemes.length - 1]).toEqual(env.DefaultTheme);
    await env.act(async () => {
      handle.setLook('dark');
    });
    expect(mockThemes[mockThemes.length - 1].dark).toBe(true);
    expect(tabOptions().tabBarActiveTintColor).toBe(env.palettes.dark.brand);
    await env.act(async () => handle.tree.unmount());
  });
});

// 059 T008: App.js holds the splash, reads the look before the first screen, wraps the app in
// LookProvider, hides the splash once the app has laid out, and sets the status bar from the
// look (FR-006, SC-004, US3 acceptance 1 and 2).
const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key) => (key in mockStore ? mockStore[key] : null)),
    setItem: jest.fn(async (key, value) => {
      mockStore[key] = value;
    }),
    removeItem: jest.fn(async () => {}),
    multiRemove: jest.fn(async () => {}),
  },
}));

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
}));

jest.mock('expo-status-bar', () => {
  const StatusBar = () => null;
  return { StatusBar };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children, ...rest }) => ReactLib.createElement(View, { testID: 'safe-area', ...rest }, children),
  };
});

const pass = (name) => {
  const ReactLib = require('react');
  const C = ({ children }) => ReactLib.createElement(ReactLib.Fragment, null, children);
  C.displayName = name;
  return C;
};
jest.mock('../src/context/AuthContext', () => ({ AuthProvider: pass('AuthProvider'), useAuth: () => ({ user: null }) }));
jest.mock('../src/context/SyncContext', () => ({ SyncProvider: pass('SyncProvider') }));
jest.mock('../src/context/RealtimeContext', () => ({ RealtimeProvider: pass('RealtimeProvider') }));

// The navigator stands in for every screen: it records each look it is rendered with.
const mockLooks = [];
let mockSetLook;
jest.mock('../src/navigation/AppNavigator', () => {
  const { useLook } = require('../src/theme/LookProvider');
  return function MockNavigator() {
    const { look, setLook } = useLook();
    mockLooks.push(look);
    mockSetLook = setLook;
    return null;
  };
});

// eslint-disable-next-line import/first
import React from 'react';
// eslint-disable-next-line import/first
import { create, act } from 'react-test-renderer';
// eslint-disable-next-line import/first
import AsyncStorage from '@react-native-async-storage/async-storage';
// eslint-disable-next-line import/first
import * as SplashScreen from 'expo-splash-screen';
// eslint-disable-next-line import/first
import { StatusBar } from 'expo-status-bar';
// eslint-disable-next-line import/first
import App from '../App';

const KEY = '@footprint/theme';

async function launch() {
  let tree;
  await act(async () => {
    tree = create(<App />);
  });
  return tree;
}

async function layOut(tree) {
  await act(async () => {
    tree.root.findByProps({ testID: 'safe-area' }).props.onLayout({ nativeEvent: { layout: {} } });
  });
}

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockLooks.length = 0;
  AsyncStorage.getItem.mockClear();
  SplashScreen.hideAsync.mockClear();
});

it('holds the splash as soon as App.js loads', () => {
  expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalled();
});

it('opens on White when nothing is stored, with today\'s status bar', async () => {
  const tree = await launch();
  expect(mockLooks[0]).toBe('white');
  expect(tree.root.findByType(StatusBar).props.style).toBe('auto');
  await act(async () => tree.unmount());
});

it('opens a stored Dark dark from the first frame, with light status bar content', async () => {
  mockStore[KEY] = 'dark';
  const tree = await launch();
  expect(mockLooks.length).toBeGreaterThan(0);
  expect(new Set(mockLooks)).toEqual(new Set(['dark']));
  expect(tree.root.findByType(StatusBar).props.style).toBe('light');
  await act(async () => tree.unmount());
});

it('keeps the splash until the app has laid out, then hides it once', async () => {
  const tree = await launch();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  await layOut(tree);
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  await layOut(tree);
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});

it('opens on White, and still hides the splash, when the look cannot be read', async () => {
  AsyncStorage.getItem.mockImplementationOnce(async () => {
    throw new Error('disk unreadable');
  });
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const tree = await launch();
  expect(mockLooks[0]).toBe('white');
  await layOut(tree);
  expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  warn.mockRestore();
  await act(async () => tree.unmount());
});

it('changes the status bar at once when the look changes', async () => {
  const tree = await launch();
  await act(async () => {
    mockSetLook('dark');
  });
  expect(tree.root.findByType(StatusBar).props.style).toBe('light');
  await act(async () => tree.unmount());
});

it('opens on White and releases the splash when reading the look never settles', async () => {
  jest.useFakeTimers();
  try {
    AsyncStorage.getItem.mockImplementationOnce(() => new Promise(() => {}));
    let tree;
    await act(async () => {
      tree = create(<App />);
    });
    expect(mockLooks.length).toBe(0);
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(mockLooks[0]).toBe('white');
    await layOut(tree);
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    await act(async () => tree.unmount());
  } finally {
    jest.useRealTimers();
  }
});

// 059 T011 (extends the T008 tests above; the stored-Dark-from-the-first-render case is already
// covered there): while the stored look is still being read nothing is rendered at all, so no
// White frame can appear; the first frame drawn afterwards is already Dark.
it('renders nothing while a stored Dark is still being read, then only ever renders Dark', async () => {
  let resolveRead;
  AsyncStorage.getItem.mockImplementationOnce(
    () => new Promise((resolve) => { resolveRead = resolve; }),
  );
  let tree;
  await act(async () => {
    tree = create(<App />);
  });
  expect(mockLooks).toEqual([]);
  expect(tree.toJSON()).toBeNull();
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  await act(async () => {
    resolveRead('dark');
  });
  expect(mockLooks.length).toBeGreaterThan(0);
  expect(new Set(mockLooks)).toEqual(new Set(['dark']));
  expect(tree.root.findByType(StatusBar).props.style).toBe('light');
  await act(async () => tree.unmount());
});

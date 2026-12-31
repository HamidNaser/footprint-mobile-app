// 076 T031 (FR-009, FR-014): App.js mounts the no-connection notice above the screens on the
// phone browser only. iOS and Android keep the tree they had.
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
    multiRemove: jest.fn(async () => {}),
  },
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => {}),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: ({ children }) => children }));
jest.mock('../src/context/AuthContext', () => ({ AuthProvider: ({ children }) => children, useAuth: () => ({ user: null }) }));
jest.mock('../src/context/SyncContext', () => ({ SyncProvider: ({ children }) => children }));
jest.mock('../src/context/RealtimeContext', () => ({ RealtimeProvider: ({ children }) => children }));
jest.mock('../src/navigation/AppNavigator', () => function MockNavigator() { return null; });
jest.mock('../src/components/NoConnectionBanner', () => function MockBanner() { return null; });

import React from 'react';
import { Platform } from 'react-native';
import { create, act } from 'react-test-renderer';
import App from '../App';
import NoConnectionBanner from '../src/components/NoConnectionBanner';

async function launch(os) {
  const restore = jest.replaceProperty(Platform, 'OS', os);
  let tree;
  await act(async () => {
    tree = createTracked(<App />);
  });
  restore.restore();
  return tree;
}

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

describe('App no-connection notice', () => {
  it('is mounted on the phone browser', async () => {
    const tree = await launch('web');
    expect(tree.root.findAllByType(NoConnectionBanner)).toHaveLength(1);
  });

  it.each(['ios', 'android'])('is not mounted on %s', async (os) => {
    const tree = await launch(os);
    expect(tree.root.findAllByType(NoConnectionBanner)).toHaveLength(0);
  });
});

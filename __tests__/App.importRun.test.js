// 080 T044 (FR-019, FR-020): App.js holds the import run above the screens, inside AuthProvider,
// so leaving the Import page does not stop it and the screens can read it from anywhere.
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
jest.mock('../src/context/AuthContext', () => ({
  AuthProvider: function MockAuthProvider({ children }) { return children; },
  // 080 T054: the run holder reads the signed-in person for the remembered import.
  useAuth: () => ({ user: null }),
}));
jest.mock('../src/context/SyncContext', () => ({ SyncProvider: ({ children }) => children }));
jest.mock('../src/context/RealtimeContext', () => ({ RealtimeProvider: ({ children }) => children }));
jest.mock('../src/navigation/AppNavigator', () => {
  const { useImportRun } = require('../src/context/ImportRunContext');
  return function MockNavigator() {
    mockRun.current = useImportRun();
    return null;
  };
});

import React from 'react';
import { create, act } from 'react-test-renderer';
import App from '../App';
import { AuthProvider } from '../src/context/AuthContext';
import { ImportRunProvider } from '../src/context/ImportRunContext';

const mockRun = { current: null };

const mounted = [];
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
});

async function launch() {
  let tree;
  await act(async () => { tree = create(<App />); });
  mounted.push(tree);
  return tree;
}

describe('App and the import run', () => {
  it('mounts one ImportRunProvider, inside AuthProvider', async () => {
    const tree = await launch();
    const providers = tree.root.findAllByType(ImportRunProvider);
    expect(providers).toHaveLength(1);
    expect(tree.root.findByType(AuthProvider).findAllByType(ImportRunProvider)).toHaveLength(1);
  });

  it('lets the screens read the run', async () => {
    mockRun.current = null;
    await launch();
    expect(mockRun.current).toMatchObject({ running: false, outcome: null });
    expect(typeof mockRun.current.start).toBe('function');
    expect(typeof mockRun.current.stop).toBe('function');
  });
});

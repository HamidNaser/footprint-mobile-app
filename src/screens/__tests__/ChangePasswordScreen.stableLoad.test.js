/**
 * Feature 055 (T010 review fix, round 2): `AuthContext`'s provider builds a fresh `value`
 * object -- and so fresh `getPasswordState`/`changePassword` closures -- on every render (no
 * `useMemo`/`useCallback` there). `ChangePasswordScreen.test.js`'s mock hands back the *same*
 * function references every call, which happens to hide two different bugs this file exists to
 * catch:
 *
 * 1. A `load` that depends on `getPasswordState` directly re-fires its mount effect (and resets
 *    to the loading spinner) on every provider re-render -- fixed by keeping `load` itself
 *    referentially stable (`useCallback(..., [])`).
 * 2. But a `load` whose *closure* is frozen at mount forever would keep calling the
 *    `getPasswordState` (and so the `accessToken`) captured at that first render, even after a
 *    background token rotation -- so Retry, pressed well after the mount effect ran, would keep
 *    sending a stale token. Fixed by routing through a ref that is kept current every render.
 *
 * This file's mock deliberately returns a brand-new wrapper function from `useAuth()` on every
 * call -- forwarding to the same underlying jest.fn trackers, but with a new identity each
 * time, the way the real provider's `value` object does -- and that wrapper closes over
 * whichever token was current *at the render that created it*, the way the real
 * `getPasswordState` closes over `accessToken`.
 */
jest.setTimeout(30000);

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

const mockGetPasswordState = jest.fn();
const mockChangePassword = jest.fn();
// What `accessToken` the mocked provider's *next* render will close over -- changed between
// renders to simulate a background token rotation (ApiClient.onTokensChanged -> setAccessToken).
let mockCurrentToken = 'tok-initial';
// A new `useAuth` call -- and so a new returned object, with new function identities, closing
// over whatever `mockCurrentToken` is *right now* -- every single render, exactly as the real
// AuthProvider's un-memoized `value` (and its token-capturing `getPasswordState` closure) does.
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => {
    const token = mockCurrentToken;
    return {
      getPasswordState: (...args) => mockGetPasswordState(token, ...args),
      changePassword: (...args) => mockChangePassword(token, ...args),
    };
  },
}));

import ChangePasswordScreen from '../ChangePasswordScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockCurrentToken = 'tok-initial';
});

it('reads the password state once on mount, and a parent re-render never re-triggers it or resets the screen to loading', async () => {
  mockGetPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });

  let r;
  await act(async () => {
    r = TestRenderer.create(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  expect(mockGetPasswordState).toHaveBeenCalledTimes(1);
  expect(() => byId(r, 'current-password')).not.toThrow();

  // Force a re-render with a brand-new `useAuth()` object underneath -- the exact shape of a
  // provider re-render (a background token refresh, or changePassword's own saveAuth).
  await act(async () => {
    r.update(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  expect(mockGetPasswordState).toHaveBeenCalledTimes(1);
  // Still the form -- never collapsed back to the loading spinner.
  expect(() => byId(r, 'current-password')).not.toThrow();
  expect(texts(r)).not.toMatch(/We couldn't check just now/);
});

it('does not replace a just-shown "done" message with the loading spinner on a parent re-render', async () => {
  mockGetPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });
  mockChangePassword.mockResolvedValue({ accessToken: 'a', refreshToken: 'b' });

  let r;
  await act(async () => {
    r = TestRenderer.create(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  await act(async () => { byId(r, 'current-password').props.onChangeText('oldpassword'); });
  await act(async () => { byId(r, 'new-password').props.onChangeText('newpassword1'); });
  await act(async () => { byId(r, 'new-password-again').props.onChangeText('newpassword1'); });
  await act(async () => { byId(r, 'submit').props.onPress(); });
  await flush();

  expect(texts(r)).toMatch(/Your password is changed\. Your other devices will be signed out\./);
  expect(mockGetPasswordState).toHaveBeenCalledTimes(1);

  // Simulate the provider re-render changePassword's own session replacement causes.
  await act(async () => {
    r.update(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  expect(mockGetPasswordState).toHaveBeenCalledTimes(1);
  expect(texts(r)).toMatch(/Your password is changed\. Your other devices will be signed out\./);
});

it('Retry after a background token rotation calls through to the freshest getPasswordState, not the one frozen at mount', async () => {
  mockCurrentToken = 'tok-1';
  mockGetPasswordState.mockRejectedValueOnce(new Error('503'));

  let r;
  await act(async () => {
    r = TestRenderer.create(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  expect(texts(r)).toMatch(/We couldn't check just now\. Try again\./);
  expect(mockGetPasswordState).toHaveBeenLastCalledWith('tok-1');

  // A background token rotation while the screen sits on the error state -- plausible, since
  // noticing the error and tapping Retry takes real time. This is a provider re-render, the same
  // shape the other tests in this file use, except this one changes what the fresh closure would
  // actually do (a different token), not just its identity.
  mockCurrentToken = 'tok-2';
  await act(async () => {
    r.update(<ChangePasswordScreen navigation={{ goBack: jest.fn() }} />);
  });
  await flush();

  mockGetPasswordState.mockResolvedValueOnce({ hasPassword: true, signInWith: ['google'] });
  await act(async () => { byId(r, 'retry').props.onPress(); });
  await flush();

  // The freshest token at the moment Retry was pressed -- not the one `load`'s closure would
  // have frozen on at mount, which was 'tok-1' and by now is stale.
  expect(mockGetPasswordState).toHaveBeenLastCalledWith('tok-2');
  expect(() => byId(r, 'current-password')).not.toThrow();
});

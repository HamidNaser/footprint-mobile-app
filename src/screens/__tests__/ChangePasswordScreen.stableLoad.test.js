/**
 * Feature 055 (T010 review fix): `AuthContext`'s provider builds a fresh `value` object -- and
 * so fresh `getPasswordState`/`changePassword` function identities -- on every render (no
 * `useMemo`/`useCallback` there). `ChangePasswordScreen.test.js`'s mock hands back the *same*
 * function references every call, which happens to hide exactly this bug: it cannot tell a
 * `load` that only runs once from one that re-fires whenever its `useCallback` dependency
 * changes identity.
 *
 * This file's mock deliberately returns a brand-new wrapper function from `useAuth()` on every
 * call -- forwarding to the same underlying jest.fn trackers, but with a new identity each
 * time, the way the real provider's `value` object does. It must still only read the password
 * state once per mount, and a provider re-render while the screen is open (a background token
 * refresh, or `changePassword`'s own post-success `saveAuth`) must never reset the screen back
 * to its loading spinner.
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
// A new `useAuth` call -- and so a new returned object, with new function identities -- every
// single render, exactly as the real AuthProvider's un-memoized `value` does.
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    getPasswordState: (...args) => mockGetPasswordState(...args),
    changePassword: (...args) => mockChangePassword(...args),
  }),
}));

import ChangePasswordScreen from '../ChangePasswordScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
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

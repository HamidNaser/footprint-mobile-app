/**
 * Feature 055 (T010, FR-001/FR-007/FR-012): the phone's Change password screen, under
 * Settings' Account group.
 *
 * Same wording table as the web Security panel (SecurityPanel.jsx, 055 T005) -- both platforms
 * must use identical words. `getPasswordState`/`changePassword` live on AuthContext (055 T009);
 * this screen never guesses the password state and never shows the form while it is unknown.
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
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    getPasswordState: mockGetPasswordState,
    changePassword: mockChangePassword,
  }),
}));

import ChangePasswordScreen from '../ChangePasswordScreen';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');
const byId = (r, id) => r.root.findByProps({ testID: id });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

let mockNav;
async function mount() {
  let r;
  mockNav = { goBack: jest.fn() };
  await act(async () => {
    r = TestRenderer.create(<ChangePasswordScreen navigation={mockNav} />);
  });
  await flush();
  return r;
}

const typeInto = async (r, id, value) => {
  await act(async () => { byId(r, id).props.onChangeText(value); });
};
const press = async (r, id) => {
  await act(async () => { byId(r, id).props.onPress(); });
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ChangePasswordScreen: reading the password state', () => {
  it('shows a loading state before the read resolves', async () => {
    let resolve;
    mockGetPasswordState.mockReturnValue(new Promise((res) => { resolve = res; }));
    const r = await mount();
    expect(() => byId(r, 'current-password')).toThrow();
    await act(async () => { resolve({ hasPassword: true, signInWith: [] }); });
  });

  it('shows the form when the account has a password', async () => {
    mockGetPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });
    const r = await mount();
    expect(() => byId(r, 'current-password')).not.toThrow();
    expect(() => byId(r, 'new-password')).not.toThrow();
    expect(() => byId(r, 'new-password-again')).not.toThrow();
    expect(texts(r)).toMatch(/Current password/);
    expect(texts(r)).toMatch(/New password/);
    expect(texts(r)).toMatch(/New password again/);
    expect(texts(r)).toMatch(/Change password/);
    expect(texts(r)).toMatch(/Your other devices will be signed out within 15 minutes\./);
  });

  it('shows only the no-password message, naming the one provider, when there is no password', async () => {
    mockGetPasswordState.mockResolvedValue({ hasPassword: false, signInWith: ['google'] });
    const r = await mount();
    expect(texts(r)).toMatch(/You sign in with Google\. There is no password to change here\./);
    expect(() => byId(r, 'current-password')).toThrow();
    expect(() => byId(r, 'submit')).toThrow();
  });

  it('joins more than one provider in the no-password message', async () => {
    mockGetPasswordState.mockResolvedValue({ hasPassword: false, signInWith: ['google', 'apple'] });
    const r = await mount();
    expect(texts(r)).toMatch(/You sign in with Google and Apple\. There is no password to change here\./);
  });

  it('shows the read-failure message and a retry, never the form, when the read fails', async () => {
    mockGetPasswordState.mockRejectedValue(new Error('503'));
    const r = await mount();
    expect(texts(r)).toMatch(/We couldn't check just now\. Try again\./);
    expect(() => byId(r, 'current-password')).toThrow();

    // Retry re-reads, and can succeed the second time.
    mockGetPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });
    await press(r, 'retry');
    expect(() => byId(r, 'current-password')).not.toThrow();
  });
});

describe('ChangePasswordScreen: changing the password', () => {
  async function mountReady() {
    mockGetPasswordState.mockResolvedValue({ hasPassword: true, signInWith: ['google'] });
    return mount();
  }

  it('validates length client-side, without calling changePassword', async () => {
    const r = await mountReady();
    await typeInto(r, 'current-password', 'oldpassword');
    await typeInto(r, 'new-password', 'short');
    await typeInto(r, 'new-password-again', 'short');
    await press(r, 'submit');
    expect(texts(r)).toMatch(/Use at least 8 characters\./);
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('validates the two new passwords match, without calling changePassword', async () => {
    const r = await mountReady();
    await typeInto(r, 'current-password', 'oldpassword');
    await typeInto(r, 'new-password', 'newpassword1');
    await typeInto(r, 'new-password-again', 'newpassword2');
    await press(r, 'submit');
    expect(texts(r)).toMatch(/The two new passwords are not the same\./);
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('calls changePassword with the current and new password, and shows the done message', async () => {
    mockChangePassword.mockResolvedValue({ accessToken: 'a', refreshToken: 'b' });
    const r = await mountReady();
    await typeInto(r, 'current-password', 'oldpassword');
    await typeInto(r, 'new-password', 'newpassword1');
    await typeInto(r, 'new-password-again', 'newpassword1');
    await press(r, 'submit');
    expect(mockChangePassword).toHaveBeenCalledWith('oldpassword', 'newpassword1');
    expect(texts(r)).toMatch(/Your password is changed\. Your other devices will be signed out\./);
  });

  it.each([
    [{ status: 400, code: 'INVALID_CREDENTIALS' }, "That is not your current password."],
    [{ status: 429, code: 'RATE_LIMITED' }, 'Too many tries. Wait 15 minutes and try again.'],
    [{ status: 409, code: 'ACCOUNT_DELETION_PENDING' }, 'This account is waiting to be deleted, so the password cannot be changed.'],
    [{ status: 503 }, "We couldn't check just now. Try again."],
    [{ status: 400, code: 'SOMETHING_UNDOCUMENTED' }, "We couldn't check just now. Try again."],
  ])('shows the documented words for %j', async (errorShape, expectedMessage) => {
    const error = new Error('failed');
    Object.assign(error, errorShape);
    mockChangePassword.mockRejectedValue(error);
    const r = await mountReady();
    await typeInto(r, 'current-password', 'oldpassword');
    await typeInto(r, 'new-password', 'newpassword1');
    await typeInto(r, 'new-password-again', 'newpassword1');
    await press(r, 'submit');
    expect(texts(r)).toContain(expectedMessage);
  });

  it('says it could not tell whether the change worked when the connection drops with no server response', async () => {
    mockChangePassword.mockRejectedValue(new Error('Network request failed'));
    const r = await mountReady();
    await typeInto(r, 'current-password', 'oldpassword');
    await typeInto(r, 'new-password', 'newpassword1');
    await typeInto(r, 'new-password-again', 'newpassword1');
    await press(r, 'submit');
    expect(texts(r)).toMatch(/We couldn't tell if that worked\. If you're signed out, sign in with your new password\./);
  });
});

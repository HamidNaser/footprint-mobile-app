/**
 * 042 I-2 / M-2 / M-4: the "your account will be deleted on ..." screen. Shared by the delete
 * flow's last step and the signed-out side, so the date survives a sign-out underneath it.
 */
import React from 'react';
import { BackHandler } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  return { Ionicons: ({ name }) => ReactLib.createElement(Text, null, name ?? '') };
});

import AccountDeletionDone from '../AccountDeletionDone';

const leaves = (n) => (n == null ? [] : typeof n === 'string' ? [n]
  : Array.isArray(n) ? n.flatMap(leaves) : leaves(n.children));
const texts = (r) => leaves(r.toJSON()).join('');

let removeSpy;
let handlers;
beforeEach(() => {
  handlers = [];
  removeSpy = jest.fn();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((ev, h) => {
    handlers.push([ev, h]);
    return { remove: removeSpy };
  });
});
afterEach(() => jest.restoreAllMocks());

async function mount(props) {
  let r;
  await act(async () => { r = TestRenderer.create(<AccountDeletionDone {...props} />); });
  return r;
}

test('shows the date, says the email is on its way without claiming it arrived (M-2)', async () => {
  const r = await mount({ dueDate: '26 December 2026', wiped: true, onFinish: jest.fn() });
  const t = texts(r);
  expect(t).toMatch(/Your account will be deleted on 26 December 2026/);
  expect(t).toMatch(/emailing you this date/);
  expect(t).toMatch(/keep a note of it/);
  expect(t).not.toMatch(/we have emailed you/);
  expect(t).toMatch(/This phone has been wiped/);
  expect(t).toMatch(/Sign in any time before then/);
});

test('an incomplete wipe is said plainly', async () => {
  const r = await mount({ dueDate: 'd', wiped: false, onFinish: jest.fn() });
  expect(texts(r)).not.toMatch(/has been wiped/);
  expect(texts(r)).toMatch(/could not clear everything/);
});

test('Go to sign in calls onFinish', async () => {
  const onFinish = jest.fn();
  const r = await mount({ dueDate: 'd', wiped: true, onFinish });
  await act(async () => { r.root.findByProps({ testID: 'finish' }).props.onPress(); });
  expect(onFinish).toHaveBeenCalledTimes(1);
});

test('the hardware back button cannot leave it, and the back gesture is off (M-4)', async () => {
  const navigation = { setOptions: jest.fn() };
  const r = await mount({ dueDate: 'd', wiped: true, onFinish: jest.fn(), navigation });
  expect(navigation.setOptions).toHaveBeenCalledWith(expect.objectContaining({ gestureEnabled: false }));
  const back = handlers.find(([ev]) => ev === 'hardwareBackPress');
  expect(back).toBeTruthy();
  expect(back[1]()).toBe(true);
  await act(async () => { r.unmount(); });
  expect(removeSpy).toHaveBeenCalled();
});

/** 039 T056 -- PersonSheet's word and remove rows. */
import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('../../Avatar', () => () => null);

import PersonSheet from '../PersonSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;
const row = (kind) => ({ kind, enabled: true, reason: null });

it.each([
  ['changeWord', 'Change my word', 'onChangeWord'],
  ['removeFamily', 'Remove from family', 'onRemove'],
  ['removeFriend', 'Remove friend', 'onRemove'],
])('the %s row reads %s and reports to %s', (kind, label, cb) => {
  const fn = jest.fn();
  let tree;
  act(() => {
    tree = renderer.create(<PersonSheet visible person={{ name: 'Karim Haddad' }} rows={[row(kind)]} onClose={jest.fn()} {...{ [cb]: fn }} />);
  });
  const r = tree.root.findByProps({ testID: `person-sheet-row-${kind}` });
  expect(r.props.accessibilityLabel).toBe(label);
  act(() => r.props.onPress());
  expect(fn).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

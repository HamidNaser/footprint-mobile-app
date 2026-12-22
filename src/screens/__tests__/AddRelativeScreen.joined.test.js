/** 072 T024: editing a box that was joined (409 joined) says so and offers the joined screen. */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ addRelative: jest.fn(), updateRelative: jest.fn(), getJoins: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import AddRelativeScreen from '../AddRelativeScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { useAuth } from '../../context/AuthContext';
import { updateRelative, getJoins } from '../../services/FamilyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const JOIN = { id: 'j1', kept: false, keep: { id: 'b1' }, absorbed: { id: 'b2' }, result: { id: 'b1' } };
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-mira' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({ peopleData: { people: [{ id: 'mira', name: 'Mira', isMe: true }] } });
  updateRelative.mockRejectedValue(Object.assign(new Error('joined'), { status: 409, reason: 'joined', joinId: 'j1' }));
});
const mount = () => {
  let r;
  act(() => { r = renderer.create(<AddRelativeScreen navigation={navigation} route={{ params: { edit: { id: 'b2', name: 'Yusuf' } } }} />); });
  mounted.push(r);
  return r;
};
const byId = (r, id) => r.root.findByProps({ testID: id });
const press = async (r, id) => { await act(async () => { byId(r, id).props.onPress(); }); };
const allText = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join(' | ');

describe('a joined box cannot be edited by the absorbed owner', () => {
  it('says to undo the join and offers the joined screen', async () => {
    const r = mount();
    await press(r, 'relative-save');
    expect(allText(r)).toContain('This box is joined; undo the join to edit it');
    expect(navigation.goBack).not.toHaveBeenCalled();
    getJoins.mockResolvedValue([{ id: 'other' }, JOIN]);
    await press(r, 'relative-open-joined');
    expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join: JOIN });
  });

  it('says so when the joined screen cannot be opened', async () => {
    const r = mount();
    await press(r, 'relative-save');
    getJoins.mockRejectedValue(Object.assign(new Error('x'), { offline: true }));
    await press(r, 'relative-open-joined');
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(allText(r)).toContain('A connection is needed');
  });
});

/** 071 T009 -- Settings -> Sharing -> Groups (FR-009, FR-012, FR-013). */
import React from 'react';
import { Text, Alert } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/AudienceService', () => ({ listGroups: jest.fn(), deleteGroup: jest.fn(), connections: jest.fn() }));
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => { focused.delete(effect); };
      }, [effect]);
    },
    __refocus: () => { [...focused.keys()].forEach((effect) => effect()); },
  };
});

import GroupsScreen from '../GroupsScreen';
import { useAuth } from '../../context/AuthContext';
import { listGroups, deleteGroup, connections } from '../../services/AudienceService';
import * as nav from '@react-navigation/native';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

const CLOSE = { id: 'g1', name: 'Close family', memberIds: ['a', 'b', 'c'], memberCount: 3 };
const SOLO = { id: 'g2', name: 'Book club', memberIds: ['a'], memberCount: 1 };

let tree;
let navigation;
const mount = async () => {
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  act(() => { tree = renderer.create(<GroupsScreen navigation={navigation} />); });
  await flush();
  return tree.root;
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  listGroups.mockResolvedValue([CLOSE, SOLO]);
  deleteGroup.mockResolvedValue(undefined);
  connections.mockResolvedValue([{ userId: 'a', name: 'Nadia' }, { userId: 'b', name: 'Omar' }]);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => { act(() => tree.unmount()); });

describe('GroupsScreen', () => {
  it('075 T016: shows each group\'s round picture beside its name (emoji, or initials) and never offers to change it', async () => {
    listGroups.mockResolvedValue([{ ...CLOSE, picture: 'emoji:house' }, SOLO]);
    const root = await mount();
    const pic = (id) => byId(root, `group-row-${id}`).findAll((n) => typeof n.type === 'string' && n.props.testID === 'group-picture');
    expect(pic('g1')).toHaveLength(1);
    expect(pic('g2')).toHaveLength(1);
    expect(texts(byId(root, 'group-row-g1'))).toContain('\u{1F3E0}');
    expect(texts(byId(root, 'group-row-g2'))).toContain('BC');
    expect(texts(root).join('|')).not.toMatch(/change picture/i);
    // the pencil still opens the Edit screen with the whole group
    act(() => { byId(root, 'group-edit-g1').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('GroupEdit', { group: expect.objectContaining({ id: 'g1', picture: 'emoji:house' }) });
  });

  it('lists the groups the server returns with their number of people, a pencil, a bin and New group', async () => {
    const root = await mount();
    expect(listGroups).toHaveBeenCalledWith('tok');
    const all = texts(root);
    expect(all).toContain('Close family');
    expect(all).toContain('3 people');
    expect(all).toContain('Book club');
    expect(all).toContain('1 person');
    expect(byId(root, 'group-edit-g1')).toBeTruthy();
    expect(byId(root, 'group-delete-g1')).toBeTruthy();
    expect(byId(root, 'group-new')).toBeTruthy();
    expect(all).toContain('New group');
  });

  it('lists only what the server returns (no group of anyone else is invented)', async () => {
    listGroups.mockResolvedValue([SOLO]);
    const root = await mount();
    expect(texts(root)).not.toContain('Close family');
    expect(root.findAllByProps({ testID: 'group-edit-g1' })).toHaveLength(0);
  });

  it('the pencil opens GroupEdit with the group; New group opens it empty', async () => {
    const root = await mount();
    act(() => { byId(root, 'group-edit-g1').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('GroupEdit', { group: CLOSE });
    act(() => { byId(root, 'group-new').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('GroupEdit', {});
  });

  it('the bin asks plainly that memories already shared stay shared, and deletes nothing yet', async () => {
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = Alert.alert.mock.calls[0];
    expect(title).toBe('Delete Close family?');
    expect(message).toMatch(/already shared with Close family will stay shared/i);
    expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Delete']);
    expect(deleteGroup).not.toHaveBeenCalled();
  });

  it('confirming deletes the group then reloads the list', async () => {
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    listGroups.mockResolvedValue([SOLO]);
    await act(async () => { await Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(deleteGroup).toHaveBeenCalledWith('g1', 'tok');
    expect(listGroups).toHaveBeenCalledTimes(2);
    expect(texts(root)).not.toContain('Close family');
  });

  it('cancelling keeps the group and calls nothing', async () => {
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    const cancel = Alert.alert.mock.calls[0][2][0];
    if (cancel.onPress) cancel.onPress();
    expect(cancel.style).toBe('cancel');
    expect(deleteGroup).not.toHaveBeenCalled();
    expect(texts(root)).toContain('Close family');
  });

  it('says so, and keeps the group, when the delete fails', async () => {
    deleteGroup.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    await act(async () => { await Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(texts(root)).toContain("We couldn't delete that group. Try again.");
    expect(texts(root)).toContain('Close family');
  });

  it('reloads when the screen comes back into focus', async () => {
    await mount();
    expect(listGroups).toHaveBeenCalledTimes(1);
    await act(async () => { nav.__refocus(); });
    await flush();
    expect(listGroups).toHaveBeenCalledTimes(2);
  });

  it('shows the no-groups state with New group still offered', async () => {
    listGroups.mockResolvedValue([]);
    const root = await mount();
    expect(texts(root)).toContain("You haven't made any groups yet.");
    expect(byId(root, 'group-new')).toBeTruthy();
  });

  it('says it could not load, never "no groups", and retries', async () => {
    listGroups.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
    const root = await mount();
    expect(texts(root)).toContain("We couldn't load your groups.");
    expect(texts(root)).not.toContain("You haven't made any groups yet.");
    listGroups.mockResolvedValue([CLOSE]);
    await act(async () => { byId(root, 'groups-retry').props.onPress(); });
    await flush();
    expect(texts(root)).toContain('Close family');
  });

  it('says it is offline when the server cannot be reached', async () => {
    listGroups.mockRejectedValue(new TypeError('Network request failed'));
    const root = await mount();
    expect(texts(root)).toContain("You're offline. Connect to the internet to see your groups.");
    expect(texts(root)).not.toContain("You haven't made any groups yet.");
  });

  it('an answer it cannot understand is a failure, never "offline"', async () => {
    listGroups.mockRejectedValue(Object.assign(new Error('Unexpected answer from the server'), { code: 'malformed_response', status: undefined }));
    const root = await mount();
    expect(texts(root)).toContain("We couldn't load your groups.");
    expect(texts(root)).not.toContain("You're offline. Connect to the internet to see your groups.");
  });

  it('a delete confirmed twice while it runs deletes once', async () => {
    let finish;
    deleteGroup.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    const confirm = Alert.alert.mock.calls[0][2][1];
    await act(async () => { confirm.onPress(); confirm.onPress(); });
    expect(deleteGroup).toHaveBeenCalledTimes(1);
    listGroups.mockResolvedValue([SOLO]);
    await act(async () => { finish(); });
    await flush();
    expect(listGroups).toHaveBeenCalledTimes(2);
    // Once it is done, another delete goes through.
    act(() => { byId(root, 'group-delete-g2').props.onPress(); });
    deleteGroup.mockResolvedValue(undefined);
    await act(async () => { await Alert.alert.mock.calls[1][2][1].onPress(); });
    expect(deleteGroup).toHaveBeenCalledTimes(2);
  });

  it('offline on delete says so', async () => {
    deleteGroup.mockRejectedValue(new TypeError('Network request failed'));
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    await act(async () => { await Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(texts(root)).toContain("You're offline. Connect to the internet and try again.");
  });

  it('shows member names under the count; ids not among the connections are left out, count stays the servers', async () => {
    const root = await mount();
    expect(connections).toHaveBeenCalledWith('tok');
    expect(textOf(byId(root, 'group-names-g1'))).toBe('Nadia, Omar');
    expect(texts(root)).toContain('3 people');
    expect(texts(root).join('|')).not.toMatch(/c/);
  });

  it('omits the names line, but still lists the groups, when the people cannot be read', async () => {
    connections.mockRejectedValue(new Error('x'));
    const root = await mount();
    expect(texts(root)).toContain('Close family');
    expect(root.findAllByProps({ testID: 'group-names-g1' })).toHaveLength(0);
  });

  it('shows a loading indicator while the list loads', async () => {
    listGroups.mockReturnValue(new Promise(() => {}));
    const root = await mount();
    expect(byId(root, 'groups-loading')).toBeTruthy();
  });

  it('clears an old delete failure when the list reloads', async () => {
    deleteGroup.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    const root = await mount();
    act(() => { byId(root, 'group-delete-g1').props.onPress(); });
    await act(async () => { await Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(texts(root)).toContain("We couldn't delete that group. Try again.");
    await act(async () => { nav.__refocus(); });
    await flush();
    expect(texts(root)).not.toContain("We couldn't delete that group. Try again.");
  });
});

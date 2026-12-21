/** 071 T010 -- one full screen to make or edit a group (FR-010, FR-011, FR-014, FR-018; screens 08, 09). */
import React from 'react';
import { Text, TextInput, Image } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/AudienceService', () => ({
  connections: jest.fn(),
  listGroups: jest.fn(),
  createGroup: jest.fn(),
  renameGroup: jest.fn(),
  addGroupMembers: jest.fn(),
  removeGroupMember: jest.fn(),
}));
jest.mock('../../services/HomeService', () => ({ getConnections: jest.fn() }));
jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: jest.fn(() => false) },
}));

import GroupEditScreen, { GROUP_EDIT_LINES } from '../GroupEditScreen';
import { useAuth } from '../../context/AuthContext';
import {
  connections, listGroups, createGroup, renameGroup, addGroupMembers, removeGroupMember,
} from '../../services/AudienceService';
import { getConnections } from '../../services/HomeService';
import { NetworkMonitor } from '../../sync/NetworkMonitor';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const ticked = (root, id) => byId(root, `group-person-${id}`).props.accessibilityState.checked;
const saveDisabled = (root) => byId(root, 'group-save').props.disabled;

const PEOPLE = [
  { userId: 'dana', name: 'Dana Sample' },
  { userId: 'leo', name: 'Leo Sample' },
  { userId: 'nadia', name: 'Nadia Sample' },
  { userId: 'omar', name: 'Omar Sample' },
  { userId: 'yusuf', name: 'Yusuf Sample' },
];
const CLOSE = { id: 'g1', name: 'Close family', memberIds: ['nadia', 'omar', 'yusuf'], memberCount: 3 };

let tree;
let navigation;
const mount = async (params = {}) => {
  navigation = { goBack: jest.fn(), navigate: jest.fn(), setParams: jest.fn(), setOptions: jest.fn(), addListener: jest.fn(() => () => {}) };
  act(() => {
    tree = renderer.create(<GroupEditScreen navigation={navigation} route={{ params }} />);
  });
  await flush();
  return tree.root;
};
const typeName = (root, value) => act(() => { byId(root, 'group-name').props.onChangeText(value); });
const tap = (root, id) => act(() => { byId(root, `group-person-${id}`).props.onPress(); });
const save = async (root) => {
  await act(async () => { byId(root, 'group-save').props.onPress(); });
  await flush();
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ accessToken: 'tok' });
  connections.mockResolvedValue(PEOPLE);
  // Nadia is both family and a friend: listed once, under Family.
  getConnections.mockResolvedValue({ self: 'me', family: ['nadia', 'omar', 'yusuf'], friends: ['dana', 'leo', 'nadia'], past: [] });
  NetworkMonitor.isOffline.mockReturnValue(false);
  createGroup.mockImplementation(async (name, ids) => ({ id: 'new', name, memberIds: ids, memberCount: ids.length }));
  renameGroup.mockResolvedValue({});
  addGroupMembers.mockResolvedValue({});
  removeGroupMember.mockResolvedValue({});
});
afterEach(() => { act(() => tree.unmount()); });

describe('GroupEditScreen: the picture (075 T017)', () => {
  const picNode = (root) => root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'group-picture');
  const choose = (root, key) => {
    // what the chooser's Save does: navigate back to GroupEdit with merge -> new route params
    act(() => { tree.update(<GroupEditScreen navigation={navigation} route={{ params: { ...routeParams, chosenPicture: key } }} />); });
  };
  let routeParams;
  const mountP = async (params) => { routeParams = params; return mount(params); };

  it('shows the picture at the top with Change picture under it; members show Avatar (photo or initials)', async () => {
    const root = await mountP({ group: { ...CLOSE, picture: 'emoji:house', members: [{ id: 'nadia', avatarUrl: 'https://x/n.jpg' }, { id: 'omar', avatarUrl: null }, { id: 'yusuf', avatarUrl: null }] } });
    expect(picNode(root)).toHaveLength(1);
    expect(texts(byId(root, 'group-edit-picture'))).toContain('\u{1F3E0}');
    expect(texts(byId(root, 'group-edit-picture'))).toContain('Change picture');
    expect(byId(root, 'group-person-nadia').findAllByType(Image).map((i) => i.props.source.uri)).toEqual(['https://x/n.jpg']);
    expect(texts(byId(root, 'group-person-omar'))).toContain('OS');
  });

  it('Change picture opens the chooser with the name and current picture', async () => {
    const root = await mountP({ group: { ...CLOSE, picture: 'icon:paw' } });
    act(() => { byId(root, 'group-change-picture').props.onPress(); });
    expect(navigation.navigate).toHaveBeenCalledWith('GroupPicture', { name: 'Close family', picture: 'icon:paw' });
  });

  it('offline: Change picture says it needs a connection and changes nothing', async () => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    const root = await mountP({ group: CLOSE });
    act(() => { byId(root, 'group-change-picture').props.onPress(); });
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(texts(root)).toContain(GROUP_EDIT_LINES.pictureOffline);
  });

  it('a chosen picture is held, shown, and saved with the name in ONE PATCH', async () => {
    const root = await mountP({ group: CLOSE });
    typeName(root, 'Close crew');
    choose(root, 'emoji:cat');
    expect(texts(byId(root, 'group-edit-picture'))).toContain('\u{1F431}');
    expect(renameGroup).not.toHaveBeenCalled();
    await save(root);
    expect(renameGroup).toHaveBeenCalledTimes(1);
    expect(renameGroup).toHaveBeenCalledWith('g1', 'Close crew', 'tok', 'emoji:cat');
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a picture change alone is one PATCH with the unchanged name; "" goes back to initials', async () => {
    const root = await mountP({ group: { ...CLOSE, picture: 'emoji:house' } });
    choose(root, '');
    await save(root);
    expect(renameGroup).toHaveBeenCalledWith('g1', 'Close family', 'tok', '');
  });

  it('no picture change: the PATCH carries no picture (unchanged)', async () => {
    const root = await mountP({ group: CLOSE });
    typeName(root, 'Renamed');
    await save(root);
    expect(renameGroup).toHaveBeenCalledWith('g1', 'Renamed', 'tok');
  });

  it('applies a chosen picture once and clears the param, so choosing the same one again after a failure works', async () => {
    renameGroup.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 500 }));
    const root = await mountP({ group: { ...CLOSE, picture: 'emoji:house' } });
    choose(root, 'emoji:cat');
    expect(navigation.setParams).toHaveBeenCalledWith({ chosenPicture: undefined });
    await save(root); // fails: nothing stored; the choice stays
    expect(texts(byId(root, 'group-edit-picture'))).toContain('\u{1F431}');
    // the param was cleared (as navigation does), then the chooser hands back the same key
    act(() => { tree.update(<GroupEditScreen navigation={navigation} route={{ params: routeParams }} />); });
    choose(root, 'emoji:cat');
    expect(texts(byId(root, 'group-edit-picture'))).toContain('\u{1F431}');
  });

  it('a failed create keeps the chosen picture for the retry', async () => {
    createGroup.mockRejectedValueOnce(Object.assign(new Error('nope'), { status: 400 }));
    const root = await mountP({});
    typeName(root, 'Book club');
    choose(root, 'icon:book');
    await save(root);
    createGroup.mockClear();
    await save(root);
    expect(createGroup).toHaveBeenCalledWith('Book club', [], 'tok', 'icon:book');
  });

  it('a new group is created with the picture chosen before it exists', async () => {
    const root = await mountP({});
    typeName(root, 'Book club');
    choose(root, 'icon:book');
    await save(root);
    expect(createGroup).toHaveBeenCalledWith('Book club', [], 'tok', 'icon:book');
  });

  it('a refused save changes nothing on the server, tells the person, keeps their choice, and a retry sends it', async () => {
    renameGroup.mockRejectedValueOnce(Object.assign(new Error('Unknown picture'), { status: 400 }));
    const root = await mountP({ group: { ...CLOSE, picture: 'emoji:house' } });
    choose(root, 'emoji:cat');
    await save(root);
    expect(texts(root)).toContain('Unknown picture');
    expect(texts(byId(root, 'group-edit-picture'))).toContain('\u{1F431}'); // their choice is kept, like the typed name
    expect(navigation.goBack).not.toHaveBeenCalled();
    renameGroup.mockClear();
    await save(root);
    expect(renameGroup).toHaveBeenCalledWith('g1', 'Close family', 'tok', 'emoji:cat');
  });
});

describe('GroupEditScreen: the screen', () => {
  it('a new group: one screen with the name, family and friends to tick, the from-then-on line, Cancel and Save', async () => {
    const root = await mount({});
    const all = texts(root);
    expect(all).toContain(GROUP_EDIT_LINES.newTitle);
    expect(all).toContain(GROUP_EDIT_LINES.nameLabel);
    expect(all).toContain(GROUP_EDIT_LINES.family);
    expect(all).toContain(GROUP_EDIT_LINES.friends);
    expect(all).toContain(GROUP_EDIT_LINES.fromThenOn);
    expect(GROUP_EDIT_LINES.fromThenOn).toMatch(/from then on/i);
    expect(GROUP_EDIT_LINES.fromThenOn).toMatch(/not what was shared before/i);
    expect(has(root, 'group-cancel')).toBe(true);
    expect(has(root, 'group-save')).toBe(true);
    expect(connections).toHaveBeenCalledWith('tok');
    expect(getConnections).toHaveBeenCalledWith('tok');
    for (const p of PEOPLE) expect(ticked(root, p.userId)).toBe(false);
  });

  it('each person is listed once; someone both family and friend is under Family', async () => {
    const root = await mount({});
    expect(all(root, 'Nadia Sample')).toBe(1);
    const family = byId(root, 'group-section-family');
    const friends = byId(root, 'group-section-friends');
    expect(family.findAllByProps({ testID: 'group-person-nadia' }).length).toBeGreaterThan(0);
    expect(friends.findAllByProps({ testID: 'group-person-nadia' })).toHaveLength(0);
    expect(friends.findAllByProps({ testID: 'group-person-dana' }).length).toBeGreaterThan(0);
  });

  it('editing: the title, the name and the members are filled in from the group', async () => {
    const root = await mount({ group: CLOSE });
    expect(texts(root)).toContain(GROUP_EDIT_LINES.editTitle);
    expect(byId(root, 'group-name').props.value).toBe('Close family');
    expect(ticked(root, 'nadia')).toBe(true);
    expect(ticked(root, 'omar')).toBe(true);
    expect(ticked(root, 'dana')).toBe(false);
  });

  it('the name is limited to 60 characters, as the server', async () => {
    const root = await mount({});
    expect(byId(root, 'group-name').props.maxLength).toBe(60);
  });

  it('Cancel and Save sit outside the scrolling list, so they stay reachable', async () => {
    const root = await mount({});
    const list = byId(root, 'group-edit-scroll');
    expect(list.findAllByProps({ testID: 'group-save' })).toHaveLength(0);
    expect(list.findAllByProps({ testID: 'group-cancel' })).toHaveLength(0);
  });

  it('when the people cannot be read it says so and offers to try again; Save is unavailable', async () => {
    getConnections.mockRejectedValueOnce(new Error('down'));
    const root = await mount({ group: CLOSE });
    expect(texts(root)).toContain(GROUP_EDIT_LINES.loadFailed);
    expect(saveDisabled(root)).toBe(true);
    await act(async () => { byId(root, 'group-retry').props.onPress(); });
    await flush();
    expect(texts(root)).not.toContain(GROUP_EDIT_LINES.loadFailed);
    expect(ticked(root, 'omar')).toBe(true);
    expect(saveDisabled(root)).toBe(false);
  });

  it('with nobody to pick it says so', async () => {
    connections.mockResolvedValue([]);
    getConnections.mockResolvedValue({ self: 'me', family: [], friends: [], past: [] });
    const root = await mount({});
    expect(texts(root)).toContain(GROUP_EDIT_LINES.nobody);
  });
});

function all(root, name) {
  return texts(root).filter((t) => t === name).length;
}

describe('GroupEditScreen: Save', () => {
  it('Save is unavailable while the name is empty or only spaces', async () => {
    const root = await mount({});
    expect(saveDisabled(root)).toBe(true);
    typeName(root, '   ');
    expect(saveDisabled(root)).toBe(true);
    typeName(root, 'Book club');
    expect(saveDisabled(root)).toBe(false);
  });

  it('a new group is made with the trimmed name and the ticked people, then the screen closes', async () => {
    const root = await mount({});
    typeName(root, '  Weekend friends ');
    tap(root, 'dana');
    tap(root, 'leo');
    await save(root);
    expect(createGroup).toHaveBeenCalledTimes(1);
    expect(createGroup).toHaveBeenCalledWith('Weekend friends', ['dana', 'leo'], 'tok');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a group with nobody ticked is allowed', async () => {
    const root = await mount({});
    typeName(root, 'Later');
    await save(root);
    expect(createGroup).toHaveBeenCalledWith('Later', [], 'tok');
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a refused name shows the server\'s message and stays open', async () => {
    const refused = Object.assign(new Error('You already have a group with this name.'), { status: 409, code: 'duplicate_name' });
    createGroup.mockRejectedValueOnce(refused);
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(texts(root)).toContain('You already have a group with this name.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(saveDisabled(root)).toBe(false);
  });

  it('a refused rename shows the server\'s message and nothing else is sent', async () => {
    renameGroup.mockRejectedValueOnce(Object.assign(new Error('Name is too long.'), { status: 400 }));
    const root = await mount({ group: CLOSE });
    typeName(root, 'Close');
    tap(root, 'dana');
    await save(root);
    expect(texts(root)).toContain('Name is too long.');
    expect(addGroupMembers).not.toHaveBeenCalled();
    expect(removeGroupMember).not.toHaveBeenCalled();
    expect(listGroups).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('editing sends only what changed, in order: rename, then adds, then removes one at a time', async () => {
    const order = [];
    renameGroup.mockImplementation(async (...a) => { order.push(['rename', ...a]); return {}; });
    addGroupMembers.mockImplementation(async (...a) => { order.push(['add', ...a]); return {}; });
    removeGroupMember.mockImplementation(async (...a) => { order.push(['remove', ...a]); return {}; });
    const root = await mount({ group: CLOSE });
    typeName(root, 'Family');
    tap(root, 'dana');
    tap(root, 'omar');
    tap(root, 'yusuf');
    await save(root);
    expect(order).toEqual([
      ['rename', 'g1', 'Family', 'tok'],
      ['add', 'g1', ['dana'], 'tok'],
      ['remove', 'g1', 'omar', 'tok'],
      ['remove', 'g1', 'yusuf', 'tok'],
    ]);
    expect(createGroup).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('an unchanged name is not renamed; only the member change is sent', async () => {
    const root = await mount({ group: CLOSE });
    typeName(root, ' Close family ');
    tap(root, 'leo');
    await save(root);
    expect(renameGroup).not.toHaveBeenCalled();
    expect(addGroupMembers).toHaveBeenCalledWith('g1', ['leo'], 'tok');
    expect(removeGroupMember).not.toHaveBeenCalled();
  });

  it('nothing changed: Save sends nothing and closes', async () => {
    const root = await mount({ group: CLOSE });
    await save(root);
    expect(renameGroup).not.toHaveBeenCalled();
    expect(addGroupMembers).not.toHaveBeenCalled();
    expect(removeGroupMember).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a member no longer in the people list is never removed by saving', async () => {
    const root = await mount({ group: { ...CLOSE, memberIds: [...CLOSE.memberIds, 'gone'] } });
    tap(root, 'dana');
    await save(root);
    expect(removeGroupMember).not.toHaveBeenCalled();
    expect(addGroupMembers).toHaveBeenCalledWith('g1', ['dana'], 'tok');
  });

  it('a failure halfway stops, reloads the group and says some changes were not saved, showing what is saved', async () => {
    renameGroup.mockResolvedValue({});
    addGroupMembers.mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 }));
    listGroups.mockResolvedValue([
      { id: 'other', name: 'Book club', memberIds: ['leo'], memberCount: 1 },
      { id: 'g1', name: 'Family', memberIds: ['nadia', 'omar', 'yusuf'], memberCount: 3 },
    ]);
    const root = await mount({ group: CLOSE });
    typeName(root, 'Family');
    tap(root, 'dana');
    tap(root, 'omar');
    await save(root);
    expect(renameGroup).toHaveBeenCalledTimes(1);
    expect(addGroupMembers).toHaveBeenCalledTimes(1);
    expect(removeGroupMember).not.toHaveBeenCalled();
    expect(listGroups).toHaveBeenCalledWith('tok');
    expect(texts(root)).toContain(GROUP_EDIT_LINES.partial);
    expect(navigation.goBack).not.toHaveBeenCalled();
    // The reloaded state: the new name saved, the members as the server has them.
    expect(byId(root, 'group-name').props.value).toBe('Family');
    expect(ticked(root, 'dana')).toBe(false);
    expect(ticked(root, 'omar')).toBe(true);
    // Saving again starts from the reloaded group: only what still differs is sent.
    tap(root, 'leo');
    await save(root);
    expect(renameGroup).toHaveBeenCalledTimes(1);
    expect(addGroupMembers).toHaveBeenLastCalledWith('g1', ['leo'], 'tok');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a failure halfway whose reload also fails says so and Save stays unavailable', async () => {
    removeGroupMember.mockRejectedValueOnce(new Error('x'));
    listGroups.mockRejectedValueOnce(new Error('y'));
    const root = await mount({ group: CLOSE });
    tap(root, 'dana');
    tap(root, 'omar');
    await save(root);
    expect(texts(root)).toContain(GROUP_EDIT_LINES.partialUnknown);
    expect(saveDisabled(root)).toBe(true);
  });

  it('offline: says it needs a connection and sends nothing', async () => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(texts(root)).toContain(GROUP_EDIT_LINES.offline);
    expect(createGroup).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a create with no answer that did not land: the list is read again and it says it could not be saved', async () => {
    createGroup.mockRejectedValueOnce(new TypeError('Network request failed'));
    listGroups.mockResolvedValueOnce([{ id: 'other', name: 'Family', memberIds: [], memberCount: 0 }]);
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(listGroups).toHaveBeenCalledWith('tok');
    expect(texts(root)).toContain(GROUP_EDIT_LINES.notSent);
    expect(texts(root)).not.toContain(GROUP_EDIT_LINES.offline);
    expect(saveDisabled(root)).toBe(false);
  });

  it('a create with no answer that may have landed: never says nothing was saved, and Save stays unavailable', async () => {
    createGroup.mockRejectedValueOnce(new TypeError('Network request failed'));
    listGroups.mockResolvedValueOnce([{ id: 'new', name: 'Book club', memberIds: [], memberCount: 0 }]);
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(texts(root)).toContain(GROUP_EDIT_LINES.maybeCreated);
    expect(texts(root).join(' ')).not.toMatch(/nothing was saved/i);
    expect(saveDisabled(root)).toBe(true);
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a create with no answer whose re-read fails says it may have been saved', async () => {
    createGroup.mockRejectedValueOnce(new TypeError('Network request failed'));
    listGroups.mockRejectedValueOnce(new TypeError('Network request failed'));
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(texts(root)).toContain(GROUP_EDIT_LINES.maybeCreated);
    expect(saveDisabled(root)).toBe(true);
  });

  it('an edit whose first call gets no answer reloads the group and says changes may not have been saved', async () => {
    renameGroup.mockRejectedValueOnce(new TypeError('Network request failed'));
    listGroups.mockResolvedValueOnce([{ id: 'g1', name: 'Family', memberIds: ['nadia', 'omar', 'yusuf'], memberCount: 3 }]);
    const root = await mount({ group: CLOSE });
    typeName(root, 'Family');
    tap(root, 'dana');
    await save(root);
    expect(addGroupMembers).not.toHaveBeenCalled();
    expect(texts(root)).toContain(GROUP_EDIT_LINES.maybePartial);
    expect(byId(root, 'group-name').props.value).toBe('Family');
    expect(ticked(root, 'dana')).toBe(false);
  });

  it('a first-call failure that is not a refusal shows the plain failed line, not the raw text', async () => {
    createGroup.mockRejectedValueOnce(Object.assign(new Error('Request failed (500)'), { status: 500 }));
    const root = await mount({});
    typeName(root, 'Book club');
    await save(root);
    expect(texts(root)).toContain(GROUP_EDIT_LINES.failed);
    expect(texts(root)).not.toContain('Request failed (500)');
    expect(listGroups).not.toHaveBeenCalled();
    expect(saveDisabled(root)).toBe(false);
  });

  it('while saving, Cancel and the back arrow are unavailable and going back is held', async () => {
    let finish;
    createGroup.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const root = await mount({});
    typeName(root, 'Book club');
    await act(async () => { byId(root, 'group-save').props.onPress(); });
    expect(byId(root, 'group-cancel').props.disabled).toBe(true);
    expect(byId(root, 'group-back').props.disabled).toBe(true);
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
    const listener = navigation.addListener.mock.calls.find(([name]) => name === 'beforeRemove')[1];
    const event = { data: { action: { type: 'GO_BACK' } }, preventDefault: jest.fn() };
    listener(event);
    expect(event.preventDefault).toHaveBeenCalled();
    await act(async () => { finish({ id: 'new', name: 'Book club', memberIds: [], memberCount: 0 }); });
    await flush();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });
    const after = { data: { action: { type: 'GO_BACK' } }, preventDefault: jest.fn() };
    listener(after);
    expect(after.preventDefault).not.toHaveBeenCalled();
  });

  it('a double tap on Save saves once', async () => {
    let finish;
    createGroup.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const root = await mount({});
    typeName(root, 'Book club');
    await act(async () => {
      byId(root, 'group-save').props.onPress();
      byId(root, 'group-save').props.onPress();
    });
    await act(async () => { finish({ id: 'new', name: 'Book club', memberIds: [], memberCount: 0 }); });
    await flush();
    expect(createGroup).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('GroupEditScreen: Cancel and back', () => {
  it('Cancel after changes saves nothing and closes', async () => {
    const root = await mount({ group: CLOSE });
    typeName(root, 'Other');
    tap(root, 'dana');
    act(() => { byId(root, 'group-cancel').props.onPress(); });
    await flush();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(renameGroup).not.toHaveBeenCalled();
    expect(addGroupMembers).not.toHaveBeenCalled();
  });

  it('the header back arrow saves nothing and closes', async () => {
    const root = await mount({});
    typeName(root, 'Book club');
    act(() => { byId(root, 'group-back').props.onPress(); });
    await flush();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(createGroup).not.toHaveBeenCalled();
  });

  it('the name field is a text input', async () => {
    const root = await mount({});
    expect(byId(root, 'group-name').type).toBe(TextInput);
  });
});

/** 072 T015: the full "Add a relative" page (and its edit mode for one's own hand-added box). */
jest.setTimeout(30000);

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, { testID: `icon-${name}` }, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});
jest.mock('../../hooks/useFamilyTree', () => ({ useFamilyTree: jest.fn() }));
jest.mock('../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/FamilyService', () => ({ addRelative: jest.fn(), updateRelative: jest.fn() }));

import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import AddRelativeScreen from '../AddRelativeScreen';
import { useFamilyTree } from '../../hooks/useFamilyTree';
import { readCachedFamilyPeople } from '../../services/familyTreeCache';
import { useAuth } from '../../context/AuthContext';
import { addRelative, updateRelative } from '../../services/FamilyService';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE = [
  { id: 'mira', name: 'Mira Sample', isMe: true },
  { id: 'yusuf', name: 'Yusuf Sample' },
  { id: 'user:u-omar', name: 'Omar Sample' },
];
let navigation;
const mounted = [];
afterEach(() => { mounted.splice(0).forEach((r) => act(() => r.unmount())); });
beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn() };
  useAuth.mockReturnValue({ user: { id: 'u-mira' }, accessToken: 'tok' });
  useFamilyTree.mockReturnValue({ peopleData: { people: [] } });
});

const mount = (params) => {
  let r;
  act(() => { r = renderer.create(<AddRelativeScreen navigation={navigation} route={{ params: { people: PEOPLE, ...params } }} />); });
  mounted.push(r);
  return r;
};
const byId = (r, id) => r.root.findByProps({ testID: id });
const press = async (r, id) => { await act(async () => { byId(r, id).props.onPress(); }); };
const type = (r, id, text) => act(() => { byId(r, id).props.onChangeText(text); });
const allText = (r) => r.root.findAllByType(Text).map((t) => [].concat(t.props.children).join('')).join(' | ');

describe('add mode', () => {
  it('is a full page with Name, how related, to whom, years, has died, no account, Cancel and Save', () => {
    const r = mount();
    const text = allText(r);
    ['Add a relative', 'Name', 'Cancel', 'Save', 'Has died', 'no account'].forEach((w) => expect(text).toContain(w));
    expect(byId(r, 'relative-name')).toBeTruthy();
    expect(byId(r, 'relative-birth-year')).toBeTruthy();
    expect(byId(r, 'relative-death-year')).toBeTruthy();
    expect(byId(r, 'relative-person-yusuf')).toBeTruthy();
    expect(byId(r, 'relative-word-Parent')).toBeTruthy();
    expect(byId(r, 'relative-word-unknown')).toBeTruthy();
  });

  it('Save is off until there is a name', () => {
    const r = mount();
    expect(byId(r, 'relative-save').props.disabled).toBe(true);
    type(r, 'relative-name', 'Hamza Sample');
    expect(byId(r, 'relative-save').props.disabled).toBe(false);
  });

  it('saves name, word, the chosen person and years, tells the tree (service), and goes back', async () => {
    addRelative.mockResolvedValue({ id: 'b1' });
    const r = mount();
    type(r, 'relative-name', ' Hamza Sample ');
    await press(r, 'relative-word-Parent');
    await press(r, 'relative-person-yusuf');
    type(r, 'relative-birth-year', '1921');
    await press(r, 'relative-has-died');
    type(r, 'relative-death-year', '2019');
    await press(r, 'relative-save');
    expect(addRelative).toHaveBeenCalledWith('tok', {
      name: 'Hamza Sample', birthYear: 1921, hasDied: true, deathYear: 2019, relatedToId: 'yusuf', relationship: 'Parent',
    });
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('relates to the viewer by default', async () => {
    addRelative.mockResolvedValue({ id: 'b1' });
    const r = mount();
    type(r, 'relative-name', 'Sami');
    await press(r, 'relative-word-Child');
    await press(r, 'relative-save');
    expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Sami', relatedToId: 'mira', relationship: 'Child' });
  });

  it('"connection not known yet" sends neither; a tick with no year is allowed', async () => {
    addRelative.mockResolvedValue({ id: 'b2' });
    const r = mount();
    type(r, 'relative-name', 'Rana');
    await press(r, 'relative-word-unknown');
    await press(r, 'relative-has-died');
    await press(r, 'relative-save');
    expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Rana', hasDied: true });
  });

  it('asks for a connection (or "not known yet") before saving, and does not call the server', async () => {
    const r = mount();
    type(r, 'relative-name', 'Rana');
    await press(r, 'relative-save');
    expect(addRelative).not.toHaveBeenCalled();
    expect(allText(r)).toMatch(/how .* related|Not known yet/i);
  });

  it('Cancel adds nothing and goes back', async () => {
    const r = mount();
    type(r, 'relative-name', 'Rana');
    await press(r, 'relative-cancel');
    expect(addRelative).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("a 400 keeps everything and shows the server's reason", async () => {
    addRelative.mockRejectedValue(Object.assign(new Error('x'), { status: 400, reason: 'Year of death cannot be before birth.' }));
    const r = mount();
    type(r, 'relative-name', 'Hamza');
    await press(r, 'relative-word-Parent');
    type(r, 'relative-birth-year', '2000');
    type(r, 'relative-death-year', '1990');
    await press(r, 'relative-save');
    expect(allText(r)).toContain('Year of death cannot be before birth.');
    expect(allText(r)).toMatch(/not saved/i);
    expect(byId(r, 'relative-name').props.value).toBe('Hamza');
    expect(byId(r, 'relative-birth-year').props.value).toBe('2000');
    expect(byId(r, 'relative-death-year').props.value).toBe('1990');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(byId(r, 'relative-save').props.disabled).toBe(false);
  });

  it('a failed save (503) says it was not saved and keeps what was typed', async () => {
    addRelative.mockRejectedValue(Object.assign(new Error('x'), { status: 503 }));
    const r = mount();
    type(r, 'relative-name', 'Hamza');
    await press(r, 'relative-word-unknown');
    await press(r, 'relative-save');
    expect(allText(r)).toMatch(/not saved/i);
    expect(byId(r, 'relative-name').props.value).toBe('Hamza');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('offline says a connection is needed', async () => {
    addRelative.mockRejectedValue(Object.assign(new Error('No connection'), { offline: true }));
    const r = mount();
    type(r, 'relative-name', 'Hamza');
    await press(r, 'relative-word-unknown');
    await press(r, 'relative-save');
    expect(allText(r)).toMatch(/connection is needed/i);
    expect(allText(r)).toMatch(/not saved/i);
    expect(byId(r, 'relative-name').props.value).toBe('Hamza');
  });
});

describe('edit mode (own hand-added box)', () => {
  const edit = { id: 'b1', name: 'Hamza Sample', birthYear: 1921, deathYear: 2019, hasDied: true };

  it('is the same page, filled from the box, with no relationship choice', () => {
    const r = mount({ edit });
    expect(byId(r, 'relative-name').props.value).toBe('Hamza Sample');
    expect(byId(r, 'relative-birth-year').props.value).toBe('1921');
    expect(byId(r, 'relative-death-year').props.value).toBe('2019');
    expect(r.root.findAllByProps({ testID: 'relative-word-Parent' })).toHaveLength(0);
    expect(allText(r)).toContain('Edit details');
  });

  it('saves with PATCH and goes back', async () => {
    updateRelative.mockResolvedValue({ id: 'b1' });
    const r = mount({ edit });
    type(r, 'relative-name', 'Hamza S');
    await press(r, 'relative-save');
    expect(addRelative).not.toHaveBeenCalled();
    expect(updateRelative).toHaveBeenCalledWith('tok', 'b1', { name: 'Hamza S', birthYear: 1921, hasDied: true, deathYear: 2019 });
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('unticking "has died" clears the year', async () => {
    updateRelative.mockResolvedValue({ id: 'b1' });
    const r = mount({ edit });
    await press(r, 'relative-has-died');
    await press(r, 'relative-save');
    expect(updateRelative).toHaveBeenCalledWith('tok', 'b1', { name: 'Hamza Sample', birthYear: 1921, hasDied: false });
  });

  it('clearing the year while still ticked sends deathYear 0 with hasDied true', async () => {
    updateRelative.mockResolvedValue({ id: 'b1' });
    const r = mount({ edit });
    type(r, 'relative-death-year', '');
    await press(r, 'relative-save');
    expect(updateRelative).toHaveBeenCalledWith('tok', 'b1', { name: 'Hamza Sample', birthYear: 1921, hasDied: true, deathYear: 0 });
  });

  it('a 403 says it was not saved', async () => {
    updateRelative.mockRejectedValue(Object.assign(new Error('x'), { status: 403 }));
    const r = mount({ edit });
    await press(r, 'relative-save');
    expect(allText(r)).toMatch(/not saved/i);
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});

describe('place mode (072 T018, US5.2)', () => {
  const place = { id: 'box1', name: 'Aunt Rana' };

  it('asks only for the connection: word and whom, no name or years, no Not known yet', () => {
    const r = mount({ place });
    const text = allText(r);
    expect(text).toContain('Place in the tree');
    expect(text).toContain('Aunt Rana');
    expect(byId(r, 'relative-word-Parent')).toBeTruthy();
    expect(byId(r, 'relative-person-yusuf')).toBeTruthy();
    expect(r.root.findAll((n) => n.props?.testID === 'relative-name')).toHaveLength(0);
    expect(r.root.findAll((n) => n.props?.testID === 'relative-word-unknown')).toHaveLength(0);
    expect(r.root.findAll((n) => n.props?.testID === 'relative-birth-year')).toHaveLength(0);
  });

  it('saves relatedToId and relationship by PATCH and goes back', async () => {
    updateRelative.mockResolvedValue({ id: 'box1' });
    const r = mount({ place });
    expect(byId(r, 'relative-save').props.disabled).toBe(true);
    await press(r, 'relative-word-Aunt');
    await press(r, 'relative-person-yusuf');
    await press(r, 'relative-save');
    expect(updateRelative).toHaveBeenCalledWith('tok', 'box1', { relatedToId: 'yusuf', relationship: 'Aunt' });
    expect(addRelative).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('does not offer the person as their own relative', () => {
    const r = mount({ place: { id: 'yusuf', name: 'Yusuf Sample' } });
    expect(r.root.findAll((n) => n.props?.testID === 'relative-person-yusuf')).toHaveLength(0);
  });

  it('a failed save keeps the choice and says it was not saved', async () => {
    updateRelative.mockRejectedValue(new Error('x'));
    const r = mount({ place });
    await press(r, 'relative-word-Aunt');
    await press(r, 'relative-person-yusuf');
    await press(r, 'relative-save');
    expect(allText(r)).toContain('This was not saved.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(r.root.findAll((n) => n.props?.testID === 'relative-word-Aunt' && n.props.accessibilityState)[0].props.accessibilityState.selected).toBe(true);
    expect(r.root.findAll((n) => n.props?.testID === 'relative-person-yusuf' && n.props.accessibilityState)[0].props.accessibilityState.selected).toBe(true);
  });

  it('offline says a connection is needed', async () => {
    updateRelative.mockRejectedValue(Object.assign(new Error('No connection'), { offline: true }));
    const r = mount({ place });
    await press(r, 'relative-word-Aunt');
    await press(r, 'relative-save');
    expect(allText(r)).toContain('A connection is needed');
  });
});

describe('"Of whom?" makes no family read of its own (final review)', () => {
  it('never mounts the family hook, and fills the chips from the route', () => {
    const r = mount();
    expect(useFamilyTree).not.toHaveBeenCalled();
    expect(readCachedFamilyPeople).not.toHaveBeenCalled();
    expect(byId(r, 'relative-person-yusuf')).toBeTruthy();
  });

  it('without people in the route it reads the saved copy, still with no network read', async () => {
    readCachedFamilyPeople.mockResolvedValueOnce(PEOPLE);
    let r;
    await act(async () => { r = renderer.create(<AddRelativeScreen navigation={navigation} route={{ params: {} }} />); });
    mounted.push(r);
    expect(useFamilyTree).not.toHaveBeenCalled();
    expect(byId(r, 'relative-person-yusuf')).toBeTruthy();
  });
});

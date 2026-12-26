// 088 T019: NewAddRelativeScreen. White and Dark. Same checks, messages and request bodies as Classic.
import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useFocusEffect: jest.fn() }));
jest.mock('../../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../../components/Avatar', () => () => null);
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../../services/familyTreeCache', () => ({ readCachedFamilyPeople: jest.fn(async () => []) }));
jest.mock('../../../services/FamilyService', () => ({ addRelative: jest.fn(), updateRelative: jest.fn(), getJoins: jest.fn() }));

const { useAuth } = require('../../../context/AuthContext');
const { addRelative, updateRelative, getJoins } = require('../../../services/FamilyService');
const NewAddRelativeScreen = require('../NewAddRelativeScreen').default;
const AddRelativeScreen = require('../../../screens/AddRelativeScreen').default;
const { FAMILY_WORD_CHOICES } = require('../../../components/requests/requestsWording');
const { screenStyleColours } = require('../../../theme/screenStyleColours');

global.IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE = [
  { id: 'mira', name: 'Mira Sample', isMe: true },
  { id: 'yusuf', name: 'Yusuf Sample' },
  { id: 'user:u-omar', name: 'Omar Sample' },
];
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const flat = (style) => Object.assign({}, ...[].concat(style || []).flat(Infinity).filter(Boolean));
const byId = (root, id) => root.findByProps({ testID: id });
// The Pressable itself, with the props the screen gave it (the View under it carries RN's rewritten copies).
const pressable = (root, id) => root.findAll((n) => n.props.testID === id && (n.type.displayName || n.type.name) === 'Pressable')[0];
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const press = (root, id) => act(async () => { byId(root, id).props.onPress(); });
const type = (root, id, value) => act(() => { byId(root, id).props.onChangeText(value); });
const texts = (root) => root.findAllByType(Text).map(textOf);

let trees = [];
let navigation;
const mountScreen = (Screen, params) => {
  const nav = { goBack: jest.fn(), navigate: jest.fn() };
  let t;
  act(() => { t = renderer.create(<Screen navigation={nav} route={{ name: 'x', params: { people: PEOPLE, ...params } }} />); });
  trees.push(t);
  return { root: t.root, nav };
};
const mount = (params) => {
  const m = mountScreen(NewAddRelativeScreen, params);
  navigation = m.nav;
  return m.root;
};

describe.each(['white', 'dark'])('NewAddRelativeScreen (%s)', (look) => {
  beforeEach(() => {
    mockLook = look;
    jest.clearAllMocks();
    useAuth.mockReturnValue({ accessToken: 'tok', user: { id: 'u-mira' } });
    addRelative.mockResolvedValue({ id: 'b1' });
    updateRelative.mockResolvedValue({ id: 'b1' });
  });
  afterEach(() => { trees.splice(0).forEach((t) => act(() => t.unmount())); });

  describe('add', () => {
    it('stacks today\'s texts, fields and buttons, with no Modal', () => {
      const root = mount();
      const t = texts(root);
      expect(t).toEqual(expect.arrayContaining([
        'Add a relative',
        'For someone who has no account, or who has died. If they join later, they can be linked to this box.',
        'Name', 'Is the \u2026 of', 'Whose relative', 'Born (year)', 'Year of death', 'Has died', 'Has no account',
        'Shown in the tree as \u201CAdded by hand\u201D. Nobody else has to confirm a person with no account.',
        'Cancel', 'Save',
      ]));
      expect(t.join(' ')).not.toMatch(/FootPrint/);
      const order = ['Name', 'Is the \u2026 of', 'Whose relative', 'Born (year)', 'Year of death', 'Has died', 'Has no account'].map((s) => t.indexOf(s));
      expect([...order].sort((a, b) => a - b)).toEqual(order);
      expect(root.findAllByType(Modal)).toHaveLength(0);
    });

    it('"Is the \u2026 of" shows Choose\u2026 with nothing preselected, and offers 16 words plus Not known yet in the page', async () => {
      const root = mount();
      expect(texts(byId(root, 'new-relative-word'))).toEqual(['Choose\u2026']);
      expect(has(root, 'new-relative-word-Parent')).toBe(false);
      expect(byId(root, 'new-relative-word').props.accessibilityState.expanded).toBe(false);
      await press(root, 'new-relative-word');
      expect(byId(root, 'new-relative-word').props.accessibilityState.expanded).toBe(true);
      expect(FAMILY_WORD_CHOICES).toHaveLength(16);
      FAMILY_WORD_CHOICES.forEach((c) => expect(has(root, `new-relative-word-${c.relationship}`)).toBe(true));
      expect(has(root, 'new-relative-word-unknown')).toBe(true);
      expect(texts(byId(root, 'new-relative-word-unknown'))).toEqual(['Not known yet']);
    });

    it('"Whose relative" has you preselected and lists today\'s people; hidden for Not known yet', async () => {
      const root = mount();
      expect(texts(byId(root, 'new-relative-person'))).toEqual(['Mira Sample (you)']);
      await press(root, 'new-relative-person');
      PEOPLE.forEach((p) => expect(has(root, `new-relative-person-${p.id}`)).toBe(true));
      await press(root, 'new-relative-person-yusuf');
      expect(texts(byId(root, 'new-relative-person'))).toEqual(['Yusuf Sample']);
      expect(has(root, 'new-relative-person-yusuf')).toBe(false); // the list closed
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-unknown');
      expect(has(root, 'new-relative-person')).toBe(false);
      expect(texts(byId(root, 'new-relative-word'))).toEqual(['Not known yet']);
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Parent');
      expect(has(root, 'new-relative-person')).toBe(true);
    });

    it('"Has no account" is ticked, disabled and announced so', () => {
      const root = mount();
      const tick = pressable(root, 'new-relative-no-account');
      expect(tick.props.accessibilityRole).toBe('checkbox');
      expect(tick.props.accessibilityState).toEqual({ checked: true, disabled: true });
      expect(tick.props.disabled).toBe(true);
      expect(pressable(root, 'new-relative-has-died').props.accessibilityState).toEqual({ checked: false, disabled: false });
    });

    it('Save is off while the name is blank', () => {
      const root = mount();
      expect(byId(root, 'new-relative-save').props.disabled).toBe(true);
      type(root, 'new-relative-name', '   ');
      expect(byId(root, 'new-relative-save').props.disabled).toBe(true);
      type(root, 'new-relative-name', 'Hamza');
      expect(byId(root, 'new-relative-save').props.disabled).toBe(false);
    });

    it('Cancel goes back and saves nothing', async () => {
      const root = mount();
      type(root, 'new-relative-name', 'Rana');
      await press(root, 'new-relative-cancel');
      expect(addRelative).not.toHaveBeenCalled();
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('with no word chosen it asks for one and does not call the server', async () => {
      const root = mount();
      type(root, 'new-relative-name', 'Rana');
      await press(root, 'new-relative-save');
      expect(addRelative).not.toHaveBeenCalled();
      expect(texts(root)).toContain('Choose how they are related, or Not known yet.');
    });

    it('typing the year of death ticks Has died; unticking clears it', async () => {
      const root = mount();
      type(root, 'new-relative-death-year', '2019');
      expect(pressable(root, 'new-relative-has-died').props.accessibilityState.checked).toBe(true);
      await press(root, 'new-relative-has-died');
      expect(byId(root, 'new-relative-death-year').props.value).toBe('');
    });

    it('saves and goes back; the request is Classic\'s', async () => {
      const root = mount();
      type(root, 'new-relative-name', ' Hamza Sample ');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Parent');
      await press(root, 'new-relative-person');
      await press(root, 'new-relative-person-yusuf');
      type(root, 'new-relative-birth-year', '1921');
      await press(root, 'new-relative-has-died');
      type(root, 'new-relative-death-year', '2019');
      await press(root, 'new-relative-save');
      const body = addRelative.mock.calls[0];
      expect(body).toEqual(['tok', {
        name: 'Hamza Sample', birthYear: 1921, hasDied: true, deathYear: 2019, relatedToId: 'yusuf', relationship: 'Parent',
      }]);
      expect(navigation.goBack).toHaveBeenCalledTimes(1);

      addRelative.mockClear();
      const classic = mountScreen(AddRelativeScreen, {});
      type(classic.root, 'relative-name', ' Hamza Sample ');
      await press(classic.root, 'relative-word-Parent');
      await press(classic.root, 'relative-person-yusuf');
      type(classic.root, 'relative-birth-year', '1921');
      await press(classic.root, 'relative-has-died');
      type(classic.root, 'relative-death-year', '2019');
      await press(classic.root, 'relative-save');
      expect(addRelative.mock.calls[0]).toEqual(body);
    });

    it('Not known yet sends neither word nor person (Classic\'s body)', async () => {
      const root = mount();
      type(root, 'new-relative-name', 'Rana');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-unknown');
      await press(root, 'new-relative-save');
      expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Rana' });
      addRelative.mockClear();
      const classic = mountScreen(AddRelativeScreen, {});
      type(classic.root, 'relative-name', 'Rana');
      await press(classic.root, 'relative-word-unknown');
      await press(classic.root, 'relative-save');
      expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Rana' });
    });

    it('you are the default person (Classic\'s body)', async () => {
      const root = mount();
      type(root, 'new-relative-name', 'Sami');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Child');
      await press(root, 'new-relative-save');
      expect(addRelative).toHaveBeenCalledWith('tok', { name: 'Sami', relatedToId: 'mira', relationship: 'Child' });
    });

    it('a bad year is refused with today\'s message', async () => {
      const root = mount();
      type(root, 'new-relative-name', 'Rana');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-unknown');
      type(root, 'new-relative-birth-year', '19x');
      await press(root, 'new-relative-save');
      expect(addRelative).not.toHaveBeenCalled();
      expect(texts(root)).toContain('Years are four digits, like 1952.');
    });

    it('a failed save shows today\'s message and keeps every typed value', async () => {
      addRelative.mockRejectedValue(Object.assign(new Error('x'), { status: 400, reason: 'Year of death cannot be before birth.' }));
      const root = mount();
      type(root, 'new-relative-name', 'Hamza');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Parent');
      type(root, 'new-relative-birth-year', '2000');
      type(root, 'new-relative-death-year', '1990');
      await press(root, 'new-relative-save');
      expect(textOf(byId(root, 'new-relative-error'))).toBe('This was not saved. Year of death cannot be before birth.');
      expect(byId(root, 'new-relative-name').props.value).toBe('Hamza');
      expect(byId(root, 'new-relative-birth-year').props.value).toBe('2000');
      expect(byId(root, 'new-relative-death-year').props.value).toBe('1990');
      expect(texts(byId(root, 'new-relative-word'))).toEqual(['Parent']);
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(byId(root, 'new-relative-save').props.disabled).toBe(false);

      addRelative.mockRejectedValue(Object.assign(new Error('No connection'), { offline: true }));
      await press(root, 'new-relative-save');
      expect(textOf(byId(root, 'new-relative-error'))).toMatch(/A connection is needed to save/);
    });

    it('keeps the field above the keyboard: taps persist and the page avoids the keyboard', () => {
      const root = mount();
      const scroll = root.findAll((n) => n.props.keyboardShouldPersistTaps === 'handled');
      expect(scroll.length).toBeGreaterThan(0);
      const { KeyboardAvoidingView } = require('react-native');
      expect(root.findAllByType(KeyboardAvoidingView)).toHaveLength(1);
    });

    it('fields are 34px inside 44px touch areas; the buttons are at least 44', () => {
      const root = mount();
      ['new-relative-name', 'new-relative-birth-year', 'new-relative-death-year'].forEach((id) => {
        expect(flat(byId(root, `${id}-area`).props.style).minHeight).toBeGreaterThanOrEqual(44);
      });
      ['new-relative-cancel', 'new-relative-save'].forEach((id) => {
        expect(flat(pressable(root, id).props.style).minHeight).toBeGreaterThanOrEqual(44);
      });
      expect(flat(pressable(root, 'new-relative-has-died').props.style).minHeight).toBeGreaterThanOrEqual(44);
    });

    it('every Text has a colour, from the look', () => {
      const root = mount();
      const colours = screenStyleColours(look, null);
      root.findAllByType(Text).forEach((n) => expect(flat(n.props.style).color).toBeTruthy());
      const label = root.findAllByType(Text).find((n) => textOf(n) === 'Name');
      expect(flat(label.props.style).color).toBe(colours.panel.text);
    });
  });

  describe('while saving', () => {
    it('disables both lists and shows a spinner on Save, then restores them', async () => {
      let finish;
      addRelative.mockReturnValue(new Promise((r) => { finish = r; }));
      const root = mount();
      type(root, 'new-relative-name', 'Rana');
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Parent');
      expect(has(root, 'new-relative-save-busy')).toBe(false);
      await press(root, 'new-relative-save');
      expect(pressable(root, 'new-relative-word').props.disabled).toBe(true);
      expect(pressable(root, 'new-relative-person').props.disabled).toBe(true);
      expect(has(root, 'new-relative-save-busy')).toBe(true);
      expect(byId(root, 'new-relative-save').props.disabled).toBe(true);
      await act(async () => { finish({ id: 'b1' }); });
      expect(pressable(root, 'new-relative-word').props.disabled).toBe(false);
      expect(has(root, 'new-relative-save-busy')).toBe(false);
    });
  });

  describe('edit', () => {
    const edit = { id: 'b1', name: 'Hamza Sample', birthYear: 1921, deathYear: 2019, hasDied: true };

    it('is the same page: today\'s title, fields filled, no relationship fields', () => {
      const root = mount({ edit });
      expect(texts(root)).toContain('Edit details');
      expect(byId(root, 'new-relative-name').props.value).toBe('Hamza Sample');
      expect(byId(root, 'new-relative-birth-year').props.value).toBe('1921');
      expect(byId(root, 'new-relative-death-year').props.value).toBe('2019');
      expect(has(root, 'new-relative-word')).toBe(false);
      expect(has(root, 'new-relative-person')).toBe(false);
    });

    it('sends Classic\'s body and goes back', async () => {
      const root = mount({ edit });
      type(root, 'new-relative-name', 'Hamza S');
      await press(root, 'new-relative-save');
      const call = updateRelative.mock.calls[0];
      expect(call).toEqual(['tok', 'b1', { name: 'Hamza S', birthYear: 1921, hasDied: true, deathYear: 2019 }]);
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
      updateRelative.mockClear();
      const classic = mountScreen(AddRelativeScreen, { edit });
      type(classic.root, 'relative-name', 'Hamza S');
      await press(classic.root, 'relative-save');
      expect(updateRelative.mock.calls[0]).toEqual(call);
    });

    it('a joined box shows today\'s message and the way to the joined screen', async () => {
      const JOIN = { id: 'j1', keep: { id: 'b1' }, absorbed: { id: 'b2' }, result: { id: 'b1' } };
      updateRelative.mockRejectedValue(Object.assign(new Error('joined'), { status: 409, reason: 'joined', joinId: 'j1' }));
      const root = mount({ edit });
      await press(root, 'new-relative-save');
      expect(textOf(byId(root, 'new-relative-error'))).toBe('This box is joined; undo the join to edit it.');
      getJoins.mockResolvedValue([{ id: 'other' }, JOIN]);
      await press(root, 'new-relative-open-joined');
      expect(navigation.navigate).toHaveBeenCalledWith('JoinedIntoOne', { join: JOIN });
      expect(navigation.goBack).not.toHaveBeenCalled();
    });
  });

  describe('place in the tree', () => {
    const place = { id: 'box1', name: 'Hamza' };

    it('has today\'s title and intro, only the connection fields, and no wording of "Not known yet"', async () => {
      const root = mount({ place });
      const t = texts(root);
      expect(t).toContain('Place in the tree');
      expect(t).toContain('How is Hamza related? They move into the tree once you save.');
      expect(has(root, 'new-relative-name')).toBe(false);
      expect(has(root, 'new-relative-birth-year')).toBe(false);
      expect(has(root, 'new-relative-no-account')).toBe(false);
      await press(root, 'new-relative-word');
      expect(has(root, 'new-relative-word-Parent')).toBe(true);
      expect(has(root, 'new-relative-word-unknown')).toBe(false);
      expect(byId(root, 'new-relative-save').props.disabled).toBe(true);
    });

    it('sends Classic\'s body and goes back', async () => {
      const root = mount({ place });
      await press(root, 'new-relative-word');
      await press(root, 'new-relative-word-Parent');
      await press(root, 'new-relative-person');
      await press(root, 'new-relative-person-yusuf');
      expect(byId(root, 'new-relative-save').props.disabled).toBe(false);
      await press(root, 'new-relative-save');
      const call = updateRelative.mock.calls[0];
      expect(call).toEqual(['tok', 'box1', { relatedToId: 'yusuf', relationship: 'Parent' }]);
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
      updateRelative.mockClear();
      const classic = mountScreen(AddRelativeScreen, { place });
      await press(classic.root, 'relative-word-Parent');
      await press(classic.root, 'relative-person-yusuf');
      await press(classic.root, 'relative-save');
      expect(updateRelative.mock.calls[0]).toEqual(call);
    });
  });
});

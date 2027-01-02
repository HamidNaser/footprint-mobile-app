// 088 T009: NewPersonActions, the three-dots actions drawn under a person. White and Dark.
import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(() => Promise.resolve([])), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
const { Ionicons } = require('@expo/vector-icons');
const { NewPersonActions } = require('../NewPersonActions');
const { labelFor } = require('../../family/PersonSheet');

global.IS_REACT_ACT_ENVIRONMENT = true;
const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });
const has = (root, id) => root.findAllByProps({ testID: id }).length > 0;
const press = (root, id) => act(() => { byId(root, id).props.onPress(); });

const PERSON = { id: 'p1', name: 'Salma Haddad', avatar: null, linkedUserId: 'u9', linkId: 'l1' };
const ROWS = [
  { kind: 'viewProfile', enabled: true, reason: null },
  { kind: 'viewDetails', enabled: true, reason: null },
  { kind: 'showFamily', enabled: false, reason: 'Salma has not shared her family.' },
  { kind: 'editBox', enabled: true, reason: null },
  { kind: 'suggestBox', enabled: true, reason: null },
  { kind: 'joinedInto', enabled: true, reason: null },
  { kind: 'changeWord', enabled: true, reason: null },
  { kind: 'removeFamily', enabled: true, reason: null },
  { kind: 'block', enabled: true, reason: null },
];
let tree;
const mount = (props) => {
  const handlers = { onViewProfile: jest.fn(), onShowFamily: jest.fn(), onEdit: jest.fn(), onSuggest: jest.fn(), onJoined: jest.fn() };
  const p = { person: PERSON, kind: 'family', rows: ROWS, view: 'list', onView: jest.fn(), handlers, onClose: jest.fn(), ...props };
  act(() => { tree = renderer.create(<NewPersonActions {...p} />); });
  return { root: tree.root, p };
};

describe.each(['white', 'dark'])('NewPersonActions (%s)', (look) => {
  beforeEach(() => { mockLook = look; });
  afterEach(() => { act(() => tree.unmount()); });

  it('list shows every row with its label and reason, no Modal', () => {
    const { root } = mount();
    const t = texts(root);
    ROWS.forEach((r) => expect(t).toContain(labelFor(r.kind, PERSON)));
    expect(t).toContain('Salma has not shared her family.');
    expect(root.findAllByType(Modal)).toHaveLength(0);
  });

  it('a disabled row does nothing', () => {
    const { root, p } = mount();
    expect(byId(root, 'person-actions-row-showFamily').props.accessibilityState.disabled).toBe(true);
    act(() => { byId(root, 'person-actions-row-showFamily').props.onPress(); });
    expect(p.handlers.onShowFamily).not.toHaveBeenCalled();
    expect(p.onView).not.toHaveBeenCalled();
  });

  it('rows call their handlers', () => {
    const enabled = ROWS.map((r) => ({ ...r, enabled: true }));
    const { root, p } = mount({ rows: enabled });
    press(root, 'person-actions-row-viewProfile');
    press(root, 'person-actions-row-showFamily');
    press(root, 'person-actions-row-editBox');
    press(root, 'person-actions-row-suggestBox');
    press(root, 'person-actions-row-joinedInto');
    const h = p.handlers;
    expect([h.onViewProfile, h.onShowFamily, h.onEdit, h.onSuggest, h.onJoined].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 1, 1]);
    expect(p.onView).not.toHaveBeenCalled();
  });

  it('details, word, remove and block go through onView', () => {
    const { root, p } = mount();
    press(root, 'person-actions-row-viewDetails');
    press(root, 'person-actions-row-changeWord');
    press(root, 'person-actions-row-removeFamily');
    press(root, 'person-actions-row-block');
    expect(p.onView.mock.calls.map((c) => c[0])).toEqual(['details', 'word', 'remove', 'block']);
  });

  it('a friend row removeFriend goes to remove', () => {
    const { root, p } = mount({ kind: 'friend', rows: [{ kind: 'removeFriend', enabled: true, reason: null }] });
    press(root, 'person-actions-row-removeFriend');
    expect(p.onView).toHaveBeenCalledWith('remove');
  });

  it('Cancel on the list closes', () => {
    const { root, p } = mount();
    press(root, 'person-actions-cancel');
    expect(p.onClose).toHaveBeenCalled();
  });

  it('details view draws name, years, recorded by and Close', () => {
    const { root, p } = mount({ view: 'details', details: { birthYear: 1908, deathYear: 1979, recordedByFirstName: 'Hamid' } });
    const t = texts(root);
    expect(t).toContain('Salma Haddad');
    expect(t).toContain('1908 – 1979');
    expect(t).toContain('Recorded by Hamid');
    press(root, 'person-actions-details-close');
    expect(p.onClose).toHaveBeenCalled();
  });

  it('remove view draws both reasons in place; Cancel closes', () => {
    const { root, p } = mount({ view: 'remove' });
    expect(texts(root)).toContain('I added the wrong person');
    expect(has(root, 'inline-remove')).toBe(true);
    press(root, 'inline-remove-cancel');
    expect(p.onClose).toHaveBeenCalled();
  });

  it('block view draws the explanation', () => {
    const { root } = mount({ view: 'block' });
    expect(has(root, 'inline-block')).toBe(true);
    expect(root.findAllByType(Modal)).toHaveLength(0);
  });

  it('word view draws the own-word field', () => {
    const { root } = mount({ view: 'word' });
    expect(has(root, 'inline-change-word')).toBe(true);
  });
});

// 126 T004: the optional `sheet` prop (FR-016). Without it, everything above is unchanged.
describe('NewPersonActions sheet (126 T004)', () => {
  const ICONS = {
    viewProfile: 'person-circle-outline', viewDetails: 'information-circle-outline', editBox: 'create-outline',
    suggestBox: 'chatbox-ellipses-outline', joinedInto: 'git-merge-outline', showFamily: 'people-outline',
    changeWord: 'pricetag-outline', removeFamily: 'person-remove-outline', removeFriend: 'person-remove-outline', block: 'ban-outline',
  };
  const iconNames = (root) => root.findAllByType(Ionicons).map((n) => n.props.name);
  beforeEach(() => { mockLook = 'white'; });
  afterEach(() => { act(() => tree.unmount()); });

  it('without sheet draws no icons', () => {
    const { root } = mount();
    expect(iconNames(root)).toEqual([]);
  });

  it('with sheet each row has its icon, in the same order with the same labels and reasons', () => {
    const { root } = mount({ sheet: true });
    expect(iconNames(root)).toEqual(ROWS.map((r) => ICONS[r.kind]));
    const sheetTexts = texts(root);
    act(() => tree.unmount());
    const plain = texts(mount().root);
    expect(sheetTexts).toEqual(plain);
    expect(plain).toContain('Salma has not shared her family.');
  });

  it('with sheet a disabled row does nothing and a row calls its handler', () => {
    const { root, p } = mount({ sheet: true });
    press(root, 'person-actions-row-showFamily');
    expect(p.handlers.onShowFamily).not.toHaveBeenCalled();
    press(root, 'person-actions-row-viewProfile');
    expect(p.handlers.onViewProfile).toHaveBeenCalled();
    press(root, 'person-actions-row-removeFamily');
    expect(p.onView).toHaveBeenCalledWith('remove');
  });

  it('with sheet the option rows are radius 12 / padding 13 and Cancel is centred', () => {
    const { root, p } = mount({ sheet: true });
    const flat = (n) => Object.assign({}, ...[].concat(n.props.style).flat(3).filter(Boolean));
    expect(flat(byId(root, 'person-actions-row-viewProfile'))).toMatchObject({ borderRadius: 12, paddingVertical: 13 });
    const label = byId(root, 'person-actions-row-viewProfile').findByType(Text);
    expect(flat(label)).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
    press(root, 'person-actions-cancel');
    expect(p.onClose).toHaveBeenCalled();
    expect(has(root, 'person-actions-cancel')).toBe(true);
    // 126 final review fix 2 (SC-005): the centred Cancel is 48 high on Android, 44 on iOS.
    const { Platform } = require('react-native');
    const original = Platform.OS;
    try {
      [['android', 48], ['ios', 44]].forEach(([os, height]) => {
        Platform.OS = os;
        const { root: r } = remount({ sheet: true });
        const cancel = r.findAll((n) => n.props.testID === 'person-actions-cancel' && typeof n.type === 'string')[0];
        expect(flat(cancel)).toMatchObject({ minHeight: height, alignItems: 'center', justifyContent: 'center' });
      });
    } finally {
      Platform.OS = original;
    }
  });

  // 126 final review fix 5: the approved icon sheet draws the sheet's action icons in the accent; a
  // greyed row greys its icon with its label (the whole row at .5).
  it('with sheet the action icons are in the accent; a greyed row greys icon and label together', () => {
    const { root } = mount({ sheet: true });
    const { panel } = require('../../../theme/screenStyleColours').screenStyleColours(mockLook);
    root.findAllByType(Ionicons).forEach((icon) => expect(icon.props.color).toBe(panel.accent));
    const greyed = root.findAll((n) => n.props.testID === 'person-actions-row-showFamily' && typeof n.type === 'string')[0];
    expect(flat(greyed).opacity).toBe(0.5);
    expect(greyed.findAllByType(Ionicons)).toHaveLength(1);
  });

  const flat = (n) => Object.assign({}, ...[].concat(n.props.style).flat(3).filter(Boolean));
  const styled = (root, id) => root.findAll((n) => n.props.testID === id && n.props.style !== undefined)[0];
  const remount = (props) => { act(() => tree.unmount()); return mount(props); };

  it('with sheet Remove has the same two choices (same wording) in the sheet shape', () => {
    const sheetRoot = mount({ sheet: true, view: 'remove' }).root;
    const sheetTexts = texts(sheetRoot);
    const sheetChoice = flat(styled(sheetRoot, 'inline-remove-wrong'));
    const sheetTitle = flat(styled(sheetRoot, 'inline-remove-wrong').findAllByType(Text)[0]);
    const sheetDetail = flat(styled(sheetRoot, 'inline-remove-wrong').findAllByType(Text)[1]);
    const question = flat(sheetRoot.findAllByType(Text)[0]);
    expect(has(sheetRoot, 'inline-remove-ended')).toBe(true);
    const plainRoot = remount({ view: 'remove' }).root;
    expect(sheetTexts).toEqual(texts(plainRoot));
    expect(flat(styled(plainRoot, 'inline-remove-wrong'))).toMatchObject({ borderRadius: 8, paddingVertical: 8 });
    expect(flat(styled(plainRoot, 'inline-remove-wrong').findAllByType(Text)[0])).toMatchObject({ fontSize: 13 });
    expect(sheetChoice).toMatchObject({ borderRadius: 12, paddingVertical: 13 });
    expect(sheetTitle).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
    expect(sheetDetail).toMatchObject({ fontSize: 13, lineHeight: 17, color: require('../../../theme/palettes').palettes[mockLook].textSecondary });
    expect(question).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
  });

  it('with sheet the Block confirm and Change word take the sheet look, Cancel stays as today', () => {
    const block = mount({ sheet: true, view: 'block' }).root;
    expect(flat(block.findAllByType(Text)[0])).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
    expect(flat(block.findAllByType(Text)[1])).toMatchObject({ fontSize: 13, lineHeight: 17 });
    expect(flat(styled(block, 'inline-block-cancel'))).toMatchObject({ borderRadius: 19 });
    const word = remount({ sheet: true, view: 'word' }).root;
    const option = word.findAllByProps({ testID: 'inline-word-option-yes' }).length
      ? 'inline-word-option-yes' : word.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('inline-word-option-'))[0].props.testID;
    expect(flat(styled(word, option))).toMatchObject({ borderRadius: 12, paddingVertical: 13 });
    expect(flat(styled(word, option).findByType(Text))).toMatchObject({ fontSize: 16, lineHeight: 21, fontWeight: '600' });
    expect(flat(styled(word, 'inline-word-cancel'))).toMatchObject({ borderRadius: 19 });
    const plain = remount({ view: 'word' }).root;
    expect(flat(styled(plain, option))).toMatchObject({ borderRadius: 8, paddingVertical: 8 });
  });

  it('with sheet Details draws as a step: same texts, 16/21 name, Close as today', () => {
    const d = mount({ sheet: true, view: 'details', details: { birthYear: 1950 } }).root;
    expect(flat(styled(d, 'person-actions-details-name'))).toMatchObject({ fontSize: 16, lineHeight: 21 });
    expect(has(d, 'person-actions-details-close')).toBe(true);
  });
});

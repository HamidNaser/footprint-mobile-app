// 088 T009: NewPersonActions, the three-dots actions drawn under a person. White and Dark.
import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../../services/busyRegistry', () => ({ useBusyWhile: jest.fn() }));
jest.mock('../../../services/RequestsService', () => ({
  block: jest.fn(), getSent: jest.fn(() => Promise.resolve([])), proposeWord: jest.fn(), withdrawProposal: jest.fn(),
}));
jest.mock('../../../hooks/useFamilyTree', () => ({ clearFamilyTreeCache: jest.fn(() => Promise.resolve()) }));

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

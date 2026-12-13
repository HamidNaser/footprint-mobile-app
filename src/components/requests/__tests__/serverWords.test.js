/**
 * 039 final review item 1 (ruling E-1): the server sends family words as enum NAMES ("StepChild", "InLaw",
 * "Other"), or a custom word as typed. Every line shows the person's word; the card answers with the enum name.
 */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('../../Avatar', () => () => null);
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});

import RequestCard from '../RequestCard';
import ConfirmedNote from '../ConfirmedNote';
import * as wording from '../requestsWording';
import { fittingWords, fitsWord } from '../wordFit';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });

let tree;
const mount = (el) => { act(() => { tree = renderer.create(el); }); return tree.root; };
afterEach(() => { if (tree) act(() => tree.unmount()); tree = null; });

describe('wordText: an incoming word as people say it', () => {
  it.each([
    ['Parent', 'parent'], ['StepParent', 'step-parent'], ['StepChild', 'step-child'], ['HalfSibling', 'half-sibling'],
    ['InLaw', 'in-law'], ['Other', 'relative'], ['Grandchild', 'grandchild'],
  ])('%s reads %s', (name, word) => expect(wording.wordText(name)).toBe(word));

  it('a custom word shows as typed', () => {
    expect(wording.wordText('  grandma ')).toBe('grandma');
    expect(wording.wordText('Godmother')).toBe('Godmother');
  });

  it('nothing for no word', () => {
    expect(wording.wordText(undefined)).toBe('');
    expect(wording.wordText('  ')).toBe('');
  });

  it('relationshipNameOf matches enum names only', () => {
    expect(wording.relationshipNameOf('StepChild')).toBe('StepChild');
    expect(wording.relationshipNameOf('step-child')).toBeNull();
    expect(wording.relationshipNameOf('grandma')).toBeNull();
  });
});

describe('the lines take the server words', () => {
  it('requestLine', () => {
    expect(wording.requestLine('Lina Haddad', 'family', 'StepParent')).toBe('Lina says: “You\'re my step-parent.”');
  });
  // Spec US3, in the web's form and argument order: (fullName, yourWord, theirWord).
  it('counterQuestionLine (spec US3)', () => {
    expect(wording.counterQuestionLine('Karim Haddad', 'father', 'sister'))
      .toBe('Karim Haddad — your words don\'t match. You said Karim is your father. Karim says: “You\'re my sister.”');
    expect(wording.counterQuestionLine('Karim Haddad', 'InLaw', 'Child'))
      .toBe('Karim Haddad — your words don\'t match. You said Karim is your in-law. Karim says: “You\'re my child.”');
  });
  it('wordChangeLine', () => {
    expect(wording.wordChangeLine('Lina Haddad', 'StepParent', 'Parent'))
      .toBe('Lina now says: “You\'re my step-parent.” (was: parent)');
    expect(wording.wordChangeLine('Lina Haddad', 'grandma', 'father'))
      .toBe('Lina now says: “You\'re my grandma.” (was: father)');
  });
  it('sentLine', () => {
    expect(wording.sentLine({ kind: 'family', word: 'HalfSibling' })).toBe('Family · half-sibling · waiting');
    expect(wording.sentLine({ kind: 'family', word: 'Auntie' })).toBe('Family · Auntie · waiting');
  });
});

describe('the card answers with the enum name', () => {
  const ITEM = { id: 'r1', type: 'request', kind: 'family', from: { userId: 'u1', name: 'Lina Haddad' }, theirWord: 'StepParent', preFilledWord: 'StepChild' };

  it('a pre-filled StepChild opens on step-child and Confirm sends StepChild', () => {
    const onConfirm = jest.fn();
    const root = mount(<RequestCard item={ITEM} onConfirm={onConfirm} />);
    const t = texts(root);
    expect(t).toContain('Lina says: “You\'re my step-parent.”');
    expect(t).toContain('step-child ▾');
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'StepChild' });
  });

  it('a pre-filled InLaw sends InLaw', () => {
    const onConfirm = jest.fn();
    const root = mount(<RequestCard item={{ ...ITEM, theirWord: 'InLaw', preFilledWord: 'InLaw' }} onConfirm={onConfirm} />);
    act(() => byId(root, 'request-confirm-r1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'InLaw' });
  });

  it('a counter-question on StepChild offers the fitting word and sends Parent', () => {
    const onConfirm = jest.fn();
    const item = { id: 'c1', type: 'counter_question', kind: 'family', from: { userId: 'u1', name: 'Karim Haddad' }, theirWord: 'StepChild', yourWord: 'Sibling' };
    const root = mount(<RequestCard item={item} onConfirm={onConfirm} />);
    expect(texts(root)).toContain('Change my word to parent');
    act(() => byId(root, 'request-confirm-c1').props.onPress());
    expect(onConfirm).toHaveBeenCalledWith({ relationship: 'Parent' });
  });
});

describe('word fit reads enum names; a custom word fits anything (as the server)', () => {
  it('fittingWords / fitsWord', () => {
    expect(fittingWords('StepParent')).toEqual([{ relationship: 'Child', word: 'child' }]);
    expect(fitsWord('Child', 'Sibling')).toBe(false);
    expect(fitsWord('Child', 'StepParent')).toBe(true);
    expect(fittingWords('step parent')).toEqual([]);
    expect(fitsWord('step parent', 'Sibling')).toBe(true);
  });
});

describe('ConfirmedNote', () => {
  it('a custom word in relationship reads as typed', () => {
    const root = mount(<ConfirmedNote note={{ linkId: 'l1', kind: 'family', name: 'Karim', relationship: 'grandma' }} />);
    expect(texts(root)).toContain('Karim confirmed. Karim is now your grandma.');
  });
  it('an enum name reads as the word', () => {
    const root = mount(<ConfirmedNote note={{ linkId: 'l1', kind: 'family', name: 'Karim', relationship: 'StepParent' }} />);
    expect(texts(root)).toContain('Karim confirmed. Karim is now your step-parent.');
  });
  it('a family note with no word assumes none', () => {
    const root = mount(<ConfirmedNote note={{ linkId: 'l1', kind: 'family', name: 'Karim' }} />);
    expect(texts(root)).toContain('Karim confirmed. You are now connected.');
  });
  it('a friend note', () => {
    const root = mount(<ConfirmedNote note={{ linkId: 'l1', kind: 'friend', name: 'Rami' }} />);
    expect(texts(root)).toContain('Rami confirmed. You are now friends.');
  });
});

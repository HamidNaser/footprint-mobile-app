/** 088 T003 -- the logic moved out of Classic's RequestCard: what Confirm is allowed and what it sends. */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useRequestCard, initialChoice, ELSE } from '../useRequestCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

function mount(props) {
  const ref = { current: null };
  function Probe(p) { ref.current = useRequestCard(p); return null; }
  act(() => { renderer.create(<Probe {...props} />); });
  return ref;
}
const family = (extra) => ({ id: 'r1', type: 'request', kind: 'family', from: { name: 'Lina' }, theirWord: 'Parent', preFilledWord: 'Child', ...extra });

it('initialChoice maps a listed word to its relationship, a custom word to Something else', () => {
  expect(initialChoice(null)).toEqual({ key: null, own: '' });
  expect(initialChoice('Child').key).toBe('Child');
  expect(initialChoice('Pal')).toEqual({ key: ELSE, own: 'Pal' });
});

it('a family request is pre-filled, confirms with accept and the relationship', () => {
  const onConfirm = jest.fn();
  const ref = mount({ item: family(), onConfirm });
  expect(ref.current.showPicker).toBe(true);
  expect(ref.current.canConfirm).toBe(true);
  act(() => ref.current.confirm());
  expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Child' });
});

it('a family request with no word waits for a word, and Confirm does nothing until chosen', () => {
  const onConfirm = jest.fn();
  const ref = mount({ item: family({ wordUnset: true, preFilledWord: null }), onConfirm });
  expect(ref.current.unset).toBe(true);
  expect(ref.current.canConfirm).toBe(false);
  act(() => ref.current.confirm());
  expect(onConfirm).not.toHaveBeenCalled();
  act(() => ref.current.pick('Child'));
  expect(ref.current.canConfirm).toBe(true);
});

it('Something else needs an own word and sends it as Other', () => {
  const onConfirm = jest.fn();
  const ref = mount({ item: family({ preFilledWord: null, wordUnset: true }), onConfirm });
  act(() => ref.current.pick(ELSE));
  expect(ref.current.open).toBe(true);
  expect(ref.current.canConfirm).toBe(false);
  act(() => ref.current.setOwn(' Pal '));
  act(() => ref.current.confirm());
  expect(onConfirm).toHaveBeenCalledWith({ accept: true, relationship: 'Other', customLabel: 'Pal' });
});

it('a friend request confirms with accept only and has no picker', () => {
  const onConfirm = jest.fn();
  const ref = mount({ item: { id: 'f', kind: 'friend', from: { name: 'Rami' } }, onConfirm });
  expect(ref.current.showPicker).toBe(false);
  act(() => ref.current.confirm());
  expect(onConfirm).toHaveBeenCalledWith({ accept: true });
});

it('a word change confirms with an empty body, and with my word once word_required', () => {
  const onConfirm = jest.fn();
  const item = { id: 'w', type: 'word_change', kind: 'family', from: { name: 'O' }, proposedWord: 'Parent' };
  let ref = mount({ item, onConfirm });
  expect(ref.current.showPicker).toBe(false);
  act(() => ref.current.confirm());
  expect(onConfirm).toHaveBeenLastCalledWith({});
  ref = mount({ item: { ...item, theirWord: 'Parent' }, onConfirm, wordRequired: true });
  expect(ref.current.showPicker).toBe(true);
  expect(ref.current.canConfirm).toBe(false);
});

it('a claim confirms with an empty body; a counter question with a fitting word is a quick change', () => {
  const onConfirm = jest.fn();
  let ref = mount({ item: { id: 'c', type: 'claim', kind: 'friend', from: { name: 'A' } }, onConfirm });
  act(() => ref.current.confirm());
  expect(onConfirm).toHaveBeenLastCalledWith({});
  ref = mount({ item: { id: 'q', type: 'counter_question', kind: 'family', from: { name: 'A' }, yourWord: 'Parent', theirWord: 'Parent' }, onConfirm });
  expect(ref.current.counter).toBe(true);
  expect(ref.current.quick).toBe(ref.current.fitting.length > 0);
});

it('Confirm is unavailable while busy', () => {
  const ref = mount({ item: family(), busy: true });
  expect(ref.current.canConfirm).toBe(false);
});

it('block sheet open state toggles', () => {
  const ref = mount({ item: family() });
  expect(ref.current.blockOpen).toBe(false);
  act(() => ref.current.setBlockOpen(true));
  expect(ref.current.blockOpen).toBe(true);
});

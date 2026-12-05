/**
 * 037 T035 -- the phone's send-request sheet (FR-019): the kind pre-chosen from the suggestion's
 * relationship, changeable, and nothing sent unless Send is tapped.
 */
import React from 'react';
import { TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

import SendRequestSheet from '../SendRequestSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

const sibling = { userId: 'u1', displayName: 'Yusuf Haddad', kind: 'family', relationship: 'sibling' };
const unknown = { userId: 'u2', displayName: 'Omar Haddad', kind: 'family', relationship: null };
const uncle = { userId: 'u3', displayName: 'Sami Haddad', kind: 'family', relationship: 'aunt-or-uncle' };
const grandparent = { userId: 'u5', displayName: 'Nour Haddad', kind: 'family', relationship: 'grandparent' };
const grandchild = { userId: 'u6', displayName: 'Dina Haddad', kind: 'family', relationship: 'grandchild' };
const child = { userId: 'u7', displayName: 'Karim Haddad', kind: 'family', relationship: 'child' };
const friend = { userId: 'u4', displayName: 'Lea Saab', kind: 'friend', relationship: null };

function render(props) {
  let tree;
  act(() => {
    tree = renderer.create(
      <SendRequestSheet visible suggestion={sibling} onSend={jest.fn()} onDismiss={jest.fn()} {...props} />,
    );
  });
  return tree;
}
const byId = (tree, id) => tree.root.findByProps({ testID: id });
const press = (tree, id) => act(() => byId(tree, id).props.onPress());
const selectedLabels = (tree) => tree.root
  .findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('send-request-option-')
    && n.props.accessibilityState?.selected === true)
  .map((n) => n.props.accessibilityLabel);
const text = (tree) => JSON.stringify(tree.toJSON());

describe('SendRequestSheet', () => {
  it('renders nothing when closed', () => {
    const tree = render({ visible: false });
    expect(tree.toJSON()).toBeNull();
  });

  it('names the person by first name and offers the sibling words, Brother chosen', () => {
    const tree = render();
    const t = text(tree);
    expect(t).toContain('Send Yusuf a request?');
    ['Brother', 'Sister', 'Half-brother', 'Half-sister', 'Something else…'].forEach((w) => expect(t).toContain(w));
    expect(selectedLabels(tree)).toEqual(['Brother']);
  });

  it('sends the pre-chosen kind and word', () => {
    const onSend = jest.fn();
    const tree = render({ onSend });
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Sibling', customLabel: 'Brother' });
  });

  it('lets the person change the word before sending', () => {
    const onSend = jest.fn();
    const tree = render({ onSend });
    press(tree, 'send-request-option-3');
    expect(selectedLabels(tree)).toEqual(['Half-sister']);
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Sibling', customLabel: 'Half-sister' });
  });

  it('Something else… takes free text, keeps the pre-chosen kind, and needs a word to send', () => {
    const onSend = jest.fn();
    const tree = render({ onSend });
    press(tree, 'send-request-something-else');
    expect(byId(tree, 'send-request-send').props.disabled).toBe(true);
    act(() => tree.root.findByType(TextInput).props.onChangeText('  Brother-in-arms '));
    expect(byId(tree, 'send-request-send').props.disabled).toBe(false);
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Sibling', customLabel: 'Brother-in-arms' });
  });

  it('aunt-or-uncle: the person picks Aunt or Uncle, nothing is pre-chosen, and no customLabel is sent', () => {
    const onSend = jest.fn();
    const tree = render({ suggestion: uncle, onSend });
    expect(selectedLabels(tree)).toEqual([]);
    expect(byId(tree, 'send-request-send').props.disabled).toBe(true);
    press(tree, 'send-request-option-1');
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Uncle' });
  });

  it('pre-chooses nothing when the relationship is null, and sends Other for its own word', () => {
    const onSend = jest.fn();
    const tree = render({ suggestion: unknown, onSend });
    expect(selectedLabels(tree)).toEqual([]);
    expect(byId(tree, 'send-request-send').props.disabled).toBe(true);
    press(tree, 'send-request-something-else');
    act(() => tree.root.findByType(TextInput).props.onChangeText('Godfather'));
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Other', customLabel: 'Godfather' });
  });

  it('a friend suggestion sends kind friend with no relationship', () => {
    const onSend = jest.fn();
    const tree = render({ suggestion: friend, onSend });
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'friend' });
  });

  it('dismissing by backdrop, Cancel or the back button never sends', () => {
    const onSend = jest.fn();
    const onDismiss = jest.fn();
    const tree = render({ onSend, onDismiss });
    press(tree, 'send-request-backdrop');
    press(tree, 'send-request-cancel');
    act(() => tree.root.findByProps({ testID: 'send-request-modal' }).props.onRequestClose());
    expect(onDismiss).toHaveBeenCalledTimes(3);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('shows the failure and does not send twice while sending', () => {
    const onSend = jest.fn();
    const tree = render({ onSend, failed: true, sending: true });
    expect(text(tree)).toContain("Couldn't send the request");
    expect(byId(tree, 'send-request-send').props.disabled).toBe(true);
    press(tree, 'send-request-send');
    expect(onSend).not.toHaveBeenCalled();
  });

  it.each([
    [grandparent, ['Grandparent', 'Grandfather', 'Grandmother'], 'Grandparent', 'Grandfather'],
    [grandchild, ['Grandchild', 'Grandson', 'Granddaughter'], 'Grandchild', 'Grandson'],
    [child, ['Child', 'Son', 'Daughter'], 'Child', 'Son'],
  ])('%#: neutral word first and pre-chosen, sent with no customLabel; gendered words send one', (suggestion, words, rel, gendered) => {
    const onSend = jest.fn();
    const tree = render({ suggestion, onSend });
    const labels = tree.root
      .findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('send-request-option-'))
      .map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(words);
    expect(selectedLabels(tree)).toEqual([words[0]]);
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenLastCalledWith({ kind: 'family', relationship: rel });
    press(tree, 'send-request-option-1');
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenLastCalledWith({ kind: 'family', relationship: rel, customLabel: gendered });
  });

  it('Something else… under a neutral-first kind keeps that kind', () => {
    const onSend = jest.fn();
    const tree = render({ suggestion: grandparent, onSend });
    press(tree, 'send-request-something-else');
    act(() => tree.root.findByType(TextInput).props.onChangeText('Teta'));
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Grandparent', customLabel: 'Teta' });
  });

  it('opens on the suggestion kind; switching to Friend sends kind friend', () => {
    const onSend = jest.fn();
    const tree = render({ onSend });
    expect(byId(tree, 'send-request-kind-family').props.accessibilityState.selected).toBe(true);
    expect(byId(tree, 'send-request-kind-friend').props.accessibilityState.selected).toBe(false);
    press(tree, 'send-request-kind-friend');
    expect(tree.root.findAllByProps({ testID: 'send-request-option-0' })).toHaveLength(0);
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'friend' });
  });

  it('a friend suggestion switched to Family shows the family words with nothing pre-chosen', () => {
    const onSend = jest.fn();
    const tree = render({ suggestion: friend, onSend });
    expect(byId(tree, 'send-request-kind-friend').props.accessibilityState.selected).toBe(true);
    press(tree, 'send-request-kind-family');
    expect(selectedLabels(tree)).toEqual([]);
    expect(byId(tree, 'send-request-send').props.disabled).toBe(true);
    press(tree, 'send-request-option-4');
    press(tree, 'send-request-send');
    expect(onSend).toHaveBeenCalledWith({ kind: 'family', relationship: 'Grandparent' });
  });

  it('a family suggestion with a relationship, switched to Friend and back, keeps its words', () => {
    const tree = render({ suggestion: grandparent });
    press(tree, 'send-request-kind-friend');
    press(tree, 'send-request-kind-family');
    expect(selectedLabels(tree)).toEqual(['Grandparent']);
  });
});

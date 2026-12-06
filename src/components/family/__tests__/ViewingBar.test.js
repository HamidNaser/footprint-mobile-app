/**
 * 038 T010 -- ViewingBar: "Viewing Name's family · as Name recorded it · shared as ..." with
 * "← Back" (one step) or "← Back to First's family" (two or more steps) and "My family" (FR-009).
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import ViewingBar from '../ViewingBar';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(<ViewingBar {...props} />);
  });
  return tree;
};

const control = (tree, testID) =>
  tree.root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID);

const text = (tree, testID) =>
  tree.root.findAllByType(Text).find((node) => node.props.testID === testID).props.children;

describe('ViewingBar', () => {
  it("reads the owner's name twice, with the shared-as label for Close family", async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' });
    expect(text(tree, 'viewing-bar-text')).toBe(
      "Viewing Salma's family · as Salma recorded it · shared as Close family",
    );
  });

  it('reads the shared-as label for all confirmed family', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'AllConfirmedFamily' });
    expect(text(tree, 'viewing-bar-text')).toBe(
      "Viewing Salma's family · as Salma recorded it · shared as All my confirmed family",
    );
  });

  it('reads "← Back" when no backLabel is given (one step)', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' });
    expect(text(tree, 'viewing-bar-back-label')).toBe('← Back');
  });

  it('reads "← Back to First\'s family" when given a backLabel (two or more steps)', async () => {
    const tree = await render({ ownerFirstName: 'Hamid', sharedAs: 'CloseFamily', backLabel: 'Salma' });
    expect(text(tree, 'viewing-bar-back-label')).toBe("← Back to Salma's family");
  });

  it('reads "My family" for the home button', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' });
    expect(text(tree, 'viewing-bar-home-label')).toBe('My family');
  });

  it('calls onBack when Back is tapped', async () => {
    const onBack = jest.fn();
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily', onBack });
    await act(async () => control(tree, 'viewing-bar-back').props.onPress());
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('calls onHome when My family is tapped', async () => {
    const onHome = jest.fn();
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily', onHome });
    await act(async () => control(tree, 'viewing-bar-home').props.onPress());
    expect(onHome).toHaveBeenCalledTimes(1);
  });
});

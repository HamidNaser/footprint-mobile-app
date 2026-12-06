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

  /**
   * The bar is drawn before `family/of/{id}` has answered (one frame on the normal path), and it
   * stays drawn when that request fails -- where it is the only way back, since the stack hides
   * its own header. `sharedAsLabel` has nothing to return in either case, and interpolating that
   * straight in read literally "· undefined" on screen. The words it cannot say are dropped
   * instead: whose family it is, and that it is as they recorded it, are both still true.
   */
  it.each([
    ['not given yet', undefined],
    ['explicitly null', null],
    ['a value with no words of its own', 'OnlyMe'],
  ])('drops the "shared as" words rather than saying "undefined" (%s)', async (_n, sharedAs) => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs });
    expect(text(tree, 'viewing-bar-text')).toBe("Viewing Salma's family · as Salma recorded it");
  });

  it('still offers the way out when there is no "shared as" to say', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: undefined });
    expect(text(tree, 'viewing-bar-back-label')).toBe('← Back');
    expect(text(tree, 'viewing-bar-home-label')).toBe('My family');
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

  // 038 T029: an accessibility label on each button, matching the FamilyScreen convention of
  // an explicit `accessibilityLabel` that mirrors the button's own visible text.
  it('labels the Back button for assistive tech, "← Back" with no backLabel (one step)', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' });
    expect(control(tree, 'viewing-bar-back').props.accessibilityLabel).toBe('← Back');
  });

  it('labels the Back button with the family name for assistive tech (two or more steps)', async () => {
    const tree = await render({ ownerFirstName: 'Hamid', sharedAs: 'CloseFamily', backLabel: 'Salma' });
    expect(control(tree, 'viewing-bar-back').props.accessibilityLabel).toBe(
      "← Back to Salma's family",
    );
  });

  it('labels the My family button for assistive tech', async () => {
    const tree = await render({ ownerFirstName: 'Salma', sharedAs: 'CloseFamily' });
    expect(control(tree, 'viewing-bar-home').props.accessibilityLabel).toBe('My family');
  });
});

/**
 * ChooserBar (feature 080, T035; FR-009, FR-012): the bottom bar of every chooser level,
 * "N chosen · Review", and the big-import line above it from 1,000 chosen. The line is text on
 * the page, never a Modal or an Alert, and there is no upper limit.
 */
import React from 'react';
import { Alert, Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import ChooserBar from '../ChooserBar';

global.IS_REACT_ACT_ENVIRONMENT = true;

const render = (props) => {
  let tree;
  act(() => { tree = renderer.create(<ChooserBar onReview={() => {}} {...props} />); });
  return tree;
};
const texts = (tree) => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));
const review = (tree) => tree.root.findByProps({ testID: 'chooser-review' });
const bigLine = (tree) => texts(tree).find((t) => /big import/.test(t));

describe('ChooserBar', () => {
  it('says how many are chosen, with thousands separators, and Review calls onReview', () => {
    const onReview = jest.fn();
    const tree = render({ count: 3627, onReview });
    expect(texts(tree)).toContain('3,627 chosen · Review');
    act(() => { review(tree).props.onPress(); });
    expect(onReview).toHaveBeenCalledTimes(1);
    expect(review(tree).props.accessibilityState).toEqual({ disabled: false });
  });

  it('with nothing chosen, Review is inert', () => {
    const onReview = jest.fn();
    const tree = render({ count: 0, onReview });
    expect(review(tree).props.disabled).toBe(true);
    expect(review(tree).props.accessibilityState).toEqual({ disabled: true });
    act(() => { review(tree).props.onPress?.(); });
    expect(onReview).not.toHaveBeenCalled();
  });

  it('shows no big-import line at 999', () => {
    expect(bigLine(render({ count: 999 }))).toBeUndefined();
  });

  it('from 1,000 shows the big-import line as text on the page, not a popup', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = render({ count: 1000 });
    const line = bigLine(tree);
    expect(line).toMatch(/big import/);
    expect(line).toMatch(/may take a long time/);
    expect(line).toMatch(/Keep FootPrint open and your phone charged/);
    expect(line).toMatch(/stop any time or continue later/);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('has no upper limit: 8,886 chosen still enables Review', () => {
    const onReview = jest.fn();
    const tree = render({ count: 8886, onReview });
    expect(texts(tree)).toContain('8,886 chosen · Review');
    expect(bigLine(tree)).toMatch(/8,886 photographs/);
    expect(review(tree).props.disabled).toBe(false);
    act(() => { review(tree).props.onPress(); });
    expect(onReview).toHaveBeenCalled();
  });
});

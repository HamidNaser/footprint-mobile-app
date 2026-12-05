/**
 * 036 T016: `DismissedPlaceholder.js`, moved out of `HighlightList.js` (033 T018) verbatim --
 * its own behaviour is already exercised end-to-end through `HighlightList.notForMe.test.js`
 * ("Undo survives the dismissed item leaving the refetched year"); this file is the component's
 * own small, direct test -- basic rendering, its props, and its Undo callback -- the kind a
 * reusable component gets once it has its own file.
 */
jest.mock('../../../api/LifelineApi', () => ({
  restoreCandidate: jest.fn(),
}));

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import DismissedPlaceholder from '../DismissedPlaceholder';
import { restoreCandidate } from '../../../api/LifelineApi';
import { TIMELINE_NOT_FOR_ME_TEXT, TIMELINE_UNDO_TEXT, TIMELINE_CAPTION_SAVE_ERROR_TEXT } from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function mount(props) {
  let tree;
  act(() => {
    tree = create(<DismissedPlaceholder {...props} />);
  });
  return tree;
}

const flushEffects = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

describe('DismissedPlaceholder: "Not for me · Undo" for a dismissal that has left the list', () => {
  beforeEach(() => {
    restoreCandidate.mockReset();
  });

  it('renders "Not for me" and an Undo control, under its own stable testIDs', () => {
    const tree = mount({ dismissKey: 'trip:2019-09-09', onRestored: jest.fn() });

    expect(tree.root.findByProps({ testID: 'highlight-list-dismissed-placeholder' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' })).toBeTruthy();
    expect(texts(tree)).toContain(TIMELINE_NOT_FOR_ME_TEXT);
    expect(texts(tree)).toContain(TIMELINE_UNDO_TEXT);
    expect(texts(tree)).not.toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
  });

  it('tapping Undo calls restoreCandidate with its own dismissKey, then onRestored and onAfterWrite', async () => {
    restoreCandidate.mockResolvedValueOnce();
    const onRestored = jest.fn();
    const onAfterWrite = jest.fn();
    const tree = mount({ dismissKey: 'trip:2019-09-09', onRestored, onAfterWrite });

    await act(async () => {
      tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' }).props.onPress();
    });
    await flushEffects();

    expect(restoreCandidate).toHaveBeenCalledWith('trip:2019-09-09');
    expect(onRestored).toHaveBeenCalledWith('trip:2019-09-09');
    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('a failed Undo shows the shared save-error text and leaves the placeholder in place', async () => {
    restoreCandidate.mockRejectedValueOnce(new Error('boom'));
    const onRestored = jest.fn();
    const tree = mount({ dismissKey: 'trip:2019-09-09', onRestored });

    await act(async () => {
      tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' }).props.onPress();
    });
    await flushEffects();

    expect(onRestored).not.toHaveBeenCalled();
    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    expect(tree.root.findByProps({ testID: 'highlight-list-dismissed-placeholder' })).toBeTruthy();
  });

  it('onAfterWrite is optional -- Undo still succeeds without one', async () => {
    restoreCandidate.mockResolvedValueOnce();
    const onRestored = jest.fn();
    const tree = mount({ dismissKey: 'gathering:m1', onRestored });

    await act(async () => {
      tree.root.findByProps({ testID: 'highlight-list-dismissed-undo' }).props.onPress();
    });
    await flushEffects();

    expect(restoreCandidate).toHaveBeenCalledWith('gathering:m1');
    expect(onRestored).toHaveBeenCalledWith('gathering:m1');
  });
});

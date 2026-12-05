/**
 * 033 T017: a trip row's own one-click Hide, for every viewer, gated on whose Timeline is open
 * (FR-013), and failure handling (FR-027).
 *
 * `LifelineApi` is mocked wholesale, the same way `YearList.test.js`/`MomentRow.test.js` mock it
 * -- importing the real module reaches `ApiClient.js` -> `@react-native-async-storage`, which
 * cannot load under jest.
 */
jest.mock('../../../api/LifelineApi', () => ({
  setTimelineMark: jest.fn(),
  clearTimelineMark: jest.fn(),
  hideTrip: jest.fn(),
  unhideTrip: jest.fn(),
  dismissCandidate: jest.fn(),
  restoreCandidate: jest.fn(),
}));

jest.mock('../../media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import TripRow from '../TripRow';
import { hideTrip } from '../../../api/LifelineApi';
import { TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT, TIMELINE_CAPTION_SAVE_ERROR_TEXT } from '../timelineWording';

function texts(tree) {
  return tree.root.findAllByType(Text).map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

function mount(props) {
  let tree;
  act(() => {
    tree = create(<TripRow {...props} />);
  });
  return tree;
}

const flushEffects = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
});

const highlight = (overrides) => ({
  event: { type: 'trip', title: 'Lisbon', date: '2019-06-01', precision: 'day' },
  tripMembers: [],
  reason: { kind: 'trip', dismissKey: 'trip:2019-06-01' },
  ...overrides,
});

describe('TripRow Hide (033 T017, FR-013)', () => {
  beforeEach(() => {
    hideTrip.mockReset();
  });

  it('carries Hide on one\'s own Timeline', () => {
    const tree = mount({ highlight: highlight(), isOwnTimeline: true });

    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
  });

  it('carries neither control on a relative\'s Timeline', () => {
    const tree = mount({ highlight: highlight(), isOwnTimeline: false });

    expect(texts(tree)).not.toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(tree.root.findAllByProps({ testID: 'trip-row-hide' })).toHaveLength(0);
  });

  it('carries neither control when isOwnTimeline is omitted (defaults false)', () => {
    const tree = mount({ highlight: highlight() });

    expect(tree.root.findAllByProps({ testID: 'trip-row-hide' })).toHaveLength(0);
  });

  it('calls the trip-hide API with the trip\'s own key, never the per-entry mark API', async () => {
    hideTrip.mockResolvedValueOnce();
    const tree = mount({ highlight: highlight(), isOwnTimeline: true });

    const hide = tree.root.findByProps({ testID: 'trip-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(hideTrip).toHaveBeenCalledWith('trip:2019-06-01');
    expect(hideTrip).toHaveBeenCalledTimes(1);
  });

  it('calls onAfterWrite once Hide succeeds', async () => {
    hideTrip.mockResolvedValueOnce();
    const onAfterWrite = jest.fn();
    const tree = mount({ highlight: highlight(), isOwnTimeline: true, onAfterWrite });

    const hide = tree.root.findByProps({ testID: 'trip-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(onAfterWrite).toHaveBeenCalledTimes(1);
  });

  it('a failed Hide says so and leaves the row as it was (FR-027)', async () => {
    hideTrip.mockRejectedValueOnce(new Error('boom'));
    const onAfterWrite = jest.fn();
    const tree = mount({ highlight: highlight(), isOwnTimeline: true, onAfterWrite });

    const hide = tree.root.findByProps({ testID: 'trip-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(texts(tree)).toContain(TIMELINE_CAPTION_SAVE_ERROR_TEXT);
    // Still there, still offering Hide -- never removed from the list locally.
    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    expect(texts(tree)).toContain('Trip to Lisbon');
    expect(onAfterWrite).not.toHaveBeenCalled();
  });

  it('does not call the API at all with no trip key to hide (defensive)', async () => {
    const tree = mount({ highlight: highlight({ reason: { kind: 'trip' } }), isOwnTimeline: true });

    const hide = tree.root.findByProps({ testID: 'trip-row-hide' });
    await act(async () => { hide.props.onPress(); });
    await flushEffects();

    expect(hideTrip).not.toHaveBeenCalled();
  });
});

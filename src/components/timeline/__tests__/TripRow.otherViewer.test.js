/**
 * 098 T031: a trip shown to someone other than its author carries no guessed entry, and no
 * mention of one (FR-012, Acceptance Scenario 3). The guess lives on `tripMembers`
 * (`LifelineMomentResponse.locationGuess`), joined against a leg's own `entryIds` by `entryId`
 * -- and per the real server contract, a non-author read never carries `locationGuess` on any
 * `tripMembers` entry at all, since the server already filters it out there. So this is mostly a
 * test that today's rendering does not invent a guess mark when the prop data simply doesn't
 * carry one, matching Task 13's own reasoning for `LocationGuessRow`. The second test below also
 * checks the defensive `isOwnTimeline` gate `TripRow.js` adds on top of that join
 * (belt-and-suspenders, "sharing fails closed") in case a `tripMembers` entry ever carried the
 * field when it should not have.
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
import { Text, View } from 'react-native';
import TripRow from '../TripRow';
import { LOCATION_GUESS_WORD, LOCATION_GUESS_ONLY_YOU_TEXT } from '../tripLocationWording';

function textOf(node) {
  const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
  return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
}

function texts(tree) {
  return tree.root.findAllByType(Text).map(textOf);
}

// A testID predicate alone also matches the same testID forwarded onto the underlying host
// node (see `TripRow.legs.test.js`'s own comment); filter by component type first.
function viewsByTestID(tree, testID) {
  return tree.root.findAllByType(View).filter((n) => n.props.testID === testID);
}

function textsByTestID(tree, testID) {
  return tree.root.findAllByType(Text).filter((n) => n.props.testID === testID);
}

function mount(props) {
  let tree;
  act(() => {
    tree = create(<TripRow {...props} />);
  });
  return tree;
}

function tap(tree, testID) {
  act(() => {
    tree.root.findByProps({ testID }).props.onPress();
  });
}

const highlight = (overrides) => ({
  event: { type: 'trip', title: 'Chicago and St. Louis', date: '2027-03-03', precision: 'day' },
  tripMembers: [],
  reason: { kind: 'trip', dismissKey: 'trip:2027-03-03' },
  trip: {
    title: 'Chicago and St. Louis',
    titleIsDates: false,
    start: '2027-03-03',
    end: '2027-03-07',
    legs: [
      { city: 'St. Louis', role: 'way_there', from: '2027-03-03', to: '2027-03-03', entryIds: ['e1'] },
      { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2'] },
      { city: 'St. Louis', role: 'way_back', from: '2027-03-07', to: '2027-03-07', entryIds: ['e3'] },
    ],
  },
  ...overrides,
});

describe('TripRow, a viewer other than the author (098 T031, FR-012, Acceptance Scenario 3)', () => {
  it('shows the legs with real places, and no guess mark at all, when the data carries none (the normal case: the server already filtered it out)', () => {
    const tree = mount({ highlight: highlight(), isOwnTimeline: false });

    tap(tree, 'trip-row-legs-toggle');

    expect(viewsByTestID(tree, 'trip-row-leg')).toHaveLength(3);
    expect(textsByTestID(tree, 'trip-row-leg-guess')).toHaveLength(0);
    expect(texts(tree).some((t) => t.includes(LOCATION_GUESS_WORD))).toBe(false);
    expect(texts(tree)).not.toContain(LOCATION_GUESS_ONLY_YOU_TEXT);
  });

  it('shows no guess mark for this viewer even if tripMembers somehow carried one (defensive, "sharing fails closed")', () => {
    const tree = mount({
      highlight: highlight({
        tripMembers: [{ entryId: 'e2', locationGuess: true }],
        trip: {
          title: 'Chicago and St. Louis',
          titleIsDates: false,
          start: '2027-03-03',
          end: '2027-03-07',
          legs: [
            { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2'] },
          ],
        },
      }),
      isOwnTimeline: false,
    });

    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-guess')).toHaveLength(0);
    expect(texts(tree).some((t) => t.includes(LOCATION_GUESS_WORD))).toBe(false);
  });

  it('still shows the trip\'s own title and place-name legs normally for this viewer', () => {
    const tree = mount({ highlight: highlight(), isOwnTimeline: false });

    expect(texts(tree)).toContain('Trip to Chicago and St. Louis');

    tap(tree, 'trip-row-legs-toggle');
    const legTexts = textsByTestID(tree, 'trip-row-leg-text').map(textOf);
    expect(legTexts).toEqual([
      'On the way · St. Louis',
      'Chicago',
      'On the way back · St. Louis',
    ]);
  });

  it('carries "Not for me" rather than Hide for this viewer, unaffected by legs being open (FR-013/FR-014 regression)', () => {
    const tree = mount({ highlight: highlight(), isOwnTimeline: false });

    tap(tree, 'trip-row-legs-toggle');

    expect(tree.root.findByProps({ testID: 'trip-row-not-for-me' })).toBeTruthy();
    expect(tree.root.findAllByProps({ testID: 'trip-row-hide' })).toHaveLength(0);
  });
});

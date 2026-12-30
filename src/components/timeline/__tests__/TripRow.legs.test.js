/**
 * 098 T029: `TripRow` opens to show its legs in time order (FR-011), a dated title shows as
 * written (FR-017), and a guessed leg is marked for its author only (Acceptance Scenario 2) --
 * on top of the pre-existing row this file's own sibling suite (`TripRow.test.js`, 033 T017)
 * already covers for Hide. See Task 15's own report for the rulings this file exercises: legs
 * are sorted defensively by `from` (the contract does not promise server order), a leg is marked
 * guessed by joining its own `entryIds` against `tripMembers`' `locationGuess`/`entryId` fields
 * (revised, final whole-branch review Important 1 -- the server's `TripLegResponse` has no
 * per-leg guess field of its own), and the
 * legs toggle is a control that sits beside the row rather than inside it, so it never disturbs
 * the row's own pre-existing `onPress` (FR-008's focus wiring, `HighlightList.js`).
 *
 * `LifelineApi` is mocked wholesale, the same way `TripRow.test.js` already does -- importing
 * the real module reaches `ApiClient.js` -> `@react-native-async-storage`, which cannot load
 * under jest.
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
import { TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT } from '../timelineWording';
import { LOCATION_GUESS_WORD, LOCATION_GUESS_ONLY_YOU_TEXT } from '../tripLocationWording';

function textOf(node) {
  const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
  return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
}

function texts(tree) {
  return tree.root.findAllByType(Text).map(textOf);
}

// A testID predicate alone also matches the same testID forwarded onto the underlying host
// node (the same pitfall `TimelineScreen.memory.test.js` already documents), so every lookup
// below filters by component type first, the same way that file's own FR-008/FR-018 tests do.
function viewsByTestID(tree, testID) {
  return tree.root.findAllByType(View).filter((n) => n.props.testID === testID);
}

function textsByTestID(tree, testID) {
  return tree.root.findAllByType(Text).filter((n) => n.props.testID === testID);
}

// The title's own rendered text, specifically -- never the reason chip's, which also renders
// the literal word "Trip" (`TIMELINE_REASON_CHIP_LABELS.trip`) on every trip row regardless of
// what the title resolved to. `texts(tree)`/array-membership checks against the title's own
// expected text cannot tell a correctly-resolved title apart from a chip-only coincidence when
// the two happen to render the same word -- see `trip-row-title`'s own testID, added for this.
function titleTextOf(tree) {
  const nodes = textsByTestID(tree, 'trip-row-title');
  expect(nodes).toHaveLength(1);
  return textOf(nodes[0]);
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
  event: { type: 'trip', title: 'Lisbon', date: '2019-06-01', precision: 'day' },
  tripMembers: [],
  reason: { kind: 'trip', dismissKey: 'trip:2019-06-01' },
  ...overrides,
});

// A trip whose legs arrive out of server order on purpose -- the contract makes no promise of
// order, so the component must sort defensively by `from` rather than trusting array position.
const tripWithLegs = (overrides) => ({
  title: 'Chicago and St. Louis',
  titleIsDates: false,
  start: '2027-03-03',
  end: '2027-03-07',
  legs: [
    { city: 'St. Louis', role: 'way_back', from: '2027-03-07', to: '2027-03-07', entryIds: ['e3'] },
    { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2'] },
    { city: 'St. Louis', role: 'way_there', from: '2027-03-03', to: '2027-03-03', entryIds: ['e1'] },
  ],
  ...overrides,
});

describe('TripRow legs (098 T029/T030, FR-011)', () => {
  it('has no legs toggle at all when the trip carries no legs (no `trip` object -- back-compat)', () => {
    const tree = mount({ highlight: highlight() });

    expect(tree.root.findAllByProps({ testID: 'trip-row-legs-toggle' })).toHaveLength(0);
    expect(texts(tree)).toContain('Trip to Lisbon');
  });

  it('opens the legs in time order on one tap, and closes them again on a second tap (SC-006, Acceptance Scenario 1)', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }) });

    expect(viewsByTestID(tree, 'trip-row-legs')).toHaveLength(0);

    tap(tree, 'trip-row-legs-toggle');

    const legTexts = textsByTestID(tree, 'trip-row-leg-text').map(textOf);
    expect(legTexts).toEqual([
      'On the way · St. Louis',
      'Chicago',
      'On the way back · St. Louis',
    ]);

    tap(tree, 'trip-row-legs-toggle');

    expect(viewsByTestID(tree, 'trip-row-legs')).toHaveLength(0);
  });

  it('leaves home entries out -- the legs shown are exactly the server\'s own legs array, nothing added', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }) });

    tap(tree, 'trip-row-legs-toggle');

    expect(viewsByTestID(tree, 'trip-row-leg')).toHaveLength(3);
  });

  it('reads a dated title exactly as written, never "Trip to" (FR-017)', () => {
    const tree = mount({
      highlight: highlight({
        trip: tripWithLegs({ title: 'Trip, 3 to 7 March', titleIsDates: true }),
      }),
    });

    expect(texts(tree)).toContain('Trip, 3 to 7 March');
    expect(texts(tree).some((t) => t.includes('Trip to Trip, 3 to 7 March'))).toBe(false);
  });

  it('reads a place title the normal "Trip to" way when titleIsDates is false', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }) });

    expect(texts(tree)).toContain('Trip to Chicago and St. Louis');
  });

  it('falls back to the event\'s own title when trip.title is empty (SC-007, defensive, tier 1)', () => {
    // `event.title` ('Lisbon', the fixture's default) is still non-empty here, so this exercises
    // only the first fallback tier (`timelineTripToText(trip.title || event?.title)`) -- never
    // the trip's own date-range fallback. See the two tests below for the deeper tiers.
    const tree = mount({
      highlight: highlight({ trip: tripWithLegs({ title: '', titleIsDates: false }) }),
    });

    expect(texts(tree)).toContain('Trip to Lisbon');
    expect(texts(tree)).not.toContain('');
  });

  it('falls back to the trip\'s own date range when both trip.title and event.title are empty (SC-007, defensive, tier 2)', () => {
    const tree = mount({
      highlight: highlight({
        event: { type: 'trip', title: '', date: '2019-06-01', precision: 'day' },
        trip: tripWithLegs({ title: '', titleIsDates: false, start: '2027-03-03', end: '2027-03-07' }),
      }),
    });

    // `timelineTripToText('')` is '' (both title sources empty), so `tripTitleText` must reach
    // `tripDateRangeFallback` -- built from the trip's own `start`/`end`, formatted the same way
    // `formatMomentDate` always has, never the server's own "Trip, 3 to 7 March" wording (that
    // path is `titleIsDates`-only, exercised separately below).
    expect(texts(tree)).toContain('Trip, 3 Mar 2027 – 7 Mar 2027');
    expect(texts(tree)).not.toContain('');
  });

  it('falls back to the literal "Trip" when every title and date source is empty (SC-007, defensive, tier 3)', () => {
    const tree = mount({
      highlight: highlight({
        event: { type: 'trip', title: '', date: '', precision: 'day' },
        trip: tripWithLegs({ title: '', titleIsDates: false, start: '', end: '' }),
      }),
    });

    // Every upstream tier is empty: `trip.title`, `event.title`, and `trip.start`/`trip.end` --
    // the fallback chain's own last resort, `TIMELINE_REASON_CHIP_LABELS.trip`, must still leave
    // a non-blank title. Asserted against the title's own node specifically (`titleTextOf`,
    // `trip-row-title`) -- the reason chip beside it also renders the literal word "Trip" on
    // every trip row regardless of the title, so `texts(tree)).toContain('Trip')` alone would
    // pass even if this fallback tier produced something else entirely; disambiguating the two
    // nodes is the only way this test can actually fail when the tier itself is broken.
    expect(titleTextOf(tree)).toBe('Trip');
  });

  it('reaches the trip\'s own date-range fallback directly when titleIsDates is true and trip.title is empty (SC-007, defensive)', () => {
    // The `titleIsDates` branch checks `trip.title || tripDateRangeFallback(trip) || ...` --
    // `tripDateRangeFallback` before `event.title` -- so this must produce the date range even
    // though `event.title` ('Lisbon', the fixture's default) is still non-empty and would win if
    // the order were reversed.
    const tree = mount({
      highlight: highlight({
        trip: tripWithLegs({ title: '', titleIsDates: true, start: '2027-03-03', end: '2027-03-07' }),
      }),
    });

    expect(texts(tree)).toContain('Trip, 3 Mar 2027 – 7 Mar 2027');
    expect(texts(tree).some((t) => t.includes('Trip to'))).toBe(false);
    expect(texts(tree)).not.toContain('');
  });

  it('marks a leg placed by guess, for its author, with the same "only you" wording the guess row uses (Acceptance Scenario 2)', () => {
    // The real server shape: a leg never carries its own guess flag (`TripLegResponse` has no
    // such field) -- the guess lives on the matching `tripMembers` entry instead
    // (`LifelineMomentResponse.locationGuess`), joined here by `entryId`/`entryIds`.
    const tree = mount({
      highlight: highlight({
        tripMembers: [{ entryId: 'e2', locationGuess: true }],
        trip: tripWithLegs({
          legs: [
            { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2'] },
          ],
        }),
      }),
      isOwnTimeline: true,
    });

    tap(tree, 'trip-row-legs-toggle');

    expect(texts(tree).some((t) => t.includes(LOCATION_GUESS_WORD))).toBe(true);
    expect(texts(tree)).toContain(LOCATION_GUESS_ONLY_YOU_TEXT);
  });

  it('shows no guess mark on a leg that carries none', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }), isOwnTimeline: true });

    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-guess')).toHaveLength(0);
    expect(texts(tree)).not.toContain(LOCATION_GUESS_ONLY_YOU_TEXT);
  });

  it('keeps the legs toggle and the row\'s own onPress fully independent -- tapping the toggle never calls onPress, and tapping the row never touches the legs state', () => {
    const onPress = jest.fn();
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }), onPress });

    tap(tree, 'trip-row-legs-toggle');
    expect(onPress).not.toHaveBeenCalled();
    expect(viewsByTestID(tree, 'trip-row-legs')).toHaveLength(1);

    tap(tree, 'trip-row');
    expect(onPress).toHaveBeenCalledTimes(1);
    // The row's own tap is still exactly the focus wiring it always was -- it does not close
    // the legs a separate tap just opened.
    expect(viewsByTestID(tree, 'trip-row-legs')).toHaveLength(1);
  });

  it('still carries Hide on a trip that also has legs -- FR-013 keeps working alongside FR-011', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }), isOwnTimeline: true });

    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
    tap(tree, 'trip-row-legs-toggle');
    expect(texts(tree)).toContain(TIMELINE_HIDE_FROM_HIGHLIGHTS_TEXT);
  });
});

// 098-Q1 (answered B, 2026-12-29): the opened trip as the approved picture `phone-v3-trip.png`
// draws it -- each stop's day(s) and how many entries it holds, and the footnote that the
// entries at home just before and after are not part of the trip.
describe('TripRow legs: days, entry counts and the home footnote (098-Q1, prototype phone-v3-trip)', () => {
  const pictured = (overrides) => tripWithLegs({
    legs: [
      { city: 'St. Louis', role: 'way_there', from: '2027-03-03', to: '2027-03-03', entryIds: ['e1'] },
      { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2', 'e3', 'e4'] },
      { city: 'St. Louis', role: 'way_back', from: '2027-03-07', to: '2027-03-07', entryIds: ['e5'] },
    ],
    ...overrides,
  });
  const homeMembers = [
    { entryId: 'h2', date: '2027-03-08' },
    { entryId: 'e2', date: '2027-03-04' },
    { entryId: 'h1', date: '2027-03-02' },
  ];

  it('shows each stop\'s day, or its first and last day, in time order', () => {
    const tree = mount({ highlight: highlight({ trip: pictured() }) });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-dates').map(textOf)).toEqual(['3 Mar', '4 Mar – 6 Mar', '7 Mar']);
  });

  it('shows how many entries each stop holds', () => {
    const tree = mount({ highlight: highlight({ trip: pictured() }) });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-count').map(textOf)).toEqual(['1 entry', '3 entries', '1 entry']);
  });

  it('shows no count on a stop whose entries the viewer cannot see (empty entryIds)', () => {
    const tree = mount({
      highlight: highlight({
        trip: pictured({ legs: [{ city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-04', entryIds: [] }] }),
      }),
    });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-count')).toHaveLength(0);
    expect(textsByTestID(tree, 'trip-row-leg-dates').map(textOf)).toEqual(['4 Mar']);
  });

  it('notes the entries at home before and after, with their days, under an open trip', () => {
    const tree = mount({ highlight: highlight({ trip: pictured(), tripMembers: homeMembers }) });

    expect(textsByTestID(tree, 'trip-row-legs-home-note')).toHaveLength(0);
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-legs-home-note').map(textOf)).toEqual([
      'Entries at home before and after (2 Mar, 8 Mar) are not part of the trip.',
    ]);
  });

  it('carries no footnote when every member is on a leg', () => {
    const tree = mount({
      highlight: highlight({ trip: pictured(), tripMembers: [{ entryId: 'e1', date: '2027-03-03' }] }),
    });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-legs-home-note')).toHaveLength(0);
  });

  it('still says so, without days, when the home entries carry no date', () => {
    const tree = mount({ highlight: highlight({ trip: pictured(), tripMembers: [{ entryId: 'h1' }] }) });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-legs-home-note').map(textOf)).toEqual([
      'Entries at home before and after are not part of the trip.',
    ]);
  });
});

describe('TripRow home footnote: one day said once (098-Q1 review, Minor 2)', () => {
  it('names a day once even when it arrives in two spellings', () => {
    const tree = mount({
      highlight: highlight({
        trip: tripWithLegs(),
        tripMembers: [{ entryId: 'h1', date: '2027-03-02T00:00:00' }, { entryId: 'h2', date: '2027-03-02' }],
      }),
    });
    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-legs-home-note').map(textOf)).toEqual([
      'Entries at home before and after (2 Mar) are not part of the trip.',
    ]);
  });
});

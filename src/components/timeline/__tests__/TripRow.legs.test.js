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
import { TIMELINE_TRIP_HOME_ENTRIES_NOTE_TEXT } from '../tripLocationWording';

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

    expect(textsByTestID(tree, 'trip-row-leg-heading').map(textOf)).toEqual([
      'Wed 3 March · St. Louis',
      'Thu 4 – Sat 6 March · Chicago',
      'Sun 7 March · St. Louis',
    ]);
    expect(textsByTestID(tree, 'trip-row-leg-text').map(textOf)).toEqual([
      'On the way.',
      '1 entry',
      'On the way back.',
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

  it('counts a stay\'s entries and tags the guessed ones, for the author (Acceptance Scenario 2)', () => {
    // The real server shape: a leg never carries its own guess flag (`TripLegResponse` has no
    // such field) -- the guess lives on the matching `tripMembers` entry instead
    // (`LifelineMomentResponse.locationGuess`), joined here by `entryId`/`entryIds`.
    const tree = mount({
      highlight: highlight({
        tripMembers: [{ entryId: 'e2', locationGuess: true }],
        trip: tripWithLegs({
          legs: [
            { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e1', 'e2', 'e3'] },
          ],
        }),
      }),
      isOwnTimeline: true,
    });

    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-text').map(textOf)).toEqual(['3 entries']);
    expect(textsByTestID(tree, 'trip-row-leg-guess').map(textOf))
      .toEqual(['1 placed by guess · only you see it']);
  });

  it('shows no guess mark on a leg that carries none', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }), isOwnTimeline: true });

    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-guess')).toHaveLength(0);
  });

  it('says under the open stops that entries at home before and after are not part of the trip', () => {
    const tree = mount({ highlight: highlight({ trip: tripWithLegs() }) });

    expect(texts(tree)).not.toContain(TIMELINE_TRIP_HOME_ENTRIES_NOTE_TEXT);
    tap(tree, 'trip-row-legs-toggle');
    expect(texts(tree)).toContain('Entries at home before and after are not part of the trip.');
  });

  it('dates a stop that runs across two months with both month names', () => {
    const tree = mount({
      highlight: highlight({
        trip: tripWithLegs({
          legs: [{ city: null, role: 'stay', from: '2027-02-28', to: '2027-03-02', entryIds: ['e1', 'e2'] }],
        }),
      }),
    });

    tap(tree, 'trip-row-legs-toggle');

    expect(textsByTestID(tree, 'trip-row-leg-heading').map(textOf)).toEqual(['Sun 28 February – Tue 2 March']);
  });

  const quoted = (members, props) => {
    const tree = mount({ highlight: highlight({ tripMembers: members, trip: tripWithLegs() }), ...props });
    tap(tree, 'trip-row-legs-toggle');
    return textsByTestID(tree, 'trip-row-leg-text').map(textOf);
  };

  it('quotes the entry\'s words on the "On the way" stop only (approved drawing)', () => {
    expect(quoted([
      { entryId: 'e1', text: 'Stopped for the night,\nrain all the way.' },
      { entryId: 'e3', text: 'Home tomorrow.' },
    ])).toEqual(['On the way: "Stopped for the night, rain all the way."', '1 entry', 'On the way back.']);
  });

  it('cuts a long quote short inside its quotation marks', () => {
    const [line] = quoted([{ entryId: 'e1', text: 'rain '.repeat(60) }]);

    expect(line.startsWith('On the way: "rain rain')).toBe(true);
    expect(line.endsWith('rain…"')).toBe(true);
    expect(line.length).toBeLessThan(100);
  });

  it('quotes nothing when the viewer was sent no words for that stop\'s entries', () => {
    expect(quoted([{ entryId: 'e1', text: '   ' }, { entryId: 'elsewhere', text: 'Not this stop.' }])[0])
      .toBe('On the way.');
  });

  it('puts the trip\'s dates and number of entries under the title, in place of the single date', () => {
    const tree = mount({
      highlight: highlight({
        trip: tripWithLegs({
          legs: [
            { city: 'St. Louis', role: 'way_there', from: '2027-03-03', to: '2027-03-03', entryIds: ['e1'] },
            { city: 'Chicago', role: 'stay', from: '2027-03-04', to: '2027-03-06', entryIds: ['e2', 'e3', 'e4'] },
            { city: 'St. Louis', role: 'way_back', from: '2027-03-07', to: '2027-03-07', entryIds: ['e5'] },
          ],
        }),
      }),
    });

    expect(textsByTestID(tree, 'trip-row-summary').map(textOf)).toEqual(['3–7 March · 5 entries']);
    expect(texts(tree)).not.toContain('1 Jun 2019');
    expect(texts(tree).some((t) => t.includes('km') || t.includes('tap to see'))).toBe(false);
  });

  it('names both months, or one day, and leaves the count out when there are no stops', () => {
    const line = (trip) => textsByTestID(mount({ highlight: highlight({ trip }) }), 'trip-row-summary').map(textOf);

    expect(line(tripWithLegs({ start: '2027-02-28', end: '2027-03-02', legs: [] })))
      .toEqual(['28 February – 2 March']);
    expect(line(tripWithLegs({ start: '2027-03-03', end: '2027-03-03', legs: [] }))).toEqual(['3 March']);
  });

  it('adds no such line on a list that names whose row it is (Same year), or without a `trip` object', () => {
    expect(textsByTestID(mount({ highlight: highlight({ trip: tripWithLegs() }), ownerName: 'You' }), 'trip-row-summary'))
      .toHaveLength(0);
    expect(textsByTestID(mount({ highlight: highlight() }), 'trip-row-summary')).toHaveLength(0);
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

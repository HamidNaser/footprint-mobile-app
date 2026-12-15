/**
 * 036 T007 -- `sy/useSameYearPlace.js`: everything `data-model.md` holds while the app is open,
 * for Same Year's own side, and the transitions between those states.
 *
 * Pinned here, per the task brief and FR-006/FR-017/FR-019/FR-023/FR-024/FR-029:
 *   - the choosing rules are T003's (`toggleChosen`, `normalizeChosen`, `isLastChosenPerson`) and
 *     not a second copy of them -- every choosing test compares the hook's answer with the pure
 *     function's own answer for the same inputs;
 *   - a *different* year opens on its whole year, and a year opened *with* a month keeps it
 *     (FR-024, FR-022's "a month of another year");
 *   - "See whole year" and tapping the picked month's heading again both restore the whole year,
 *     and the list's own year is never lost with it (FR-023);
 *   - a card and a face beside a listed memory are the same one `only` field, with one way back
 *     to everyone chosen that leaves the chosen set exactly as it was (FR-006, FR-017);
 *   - one memory is open at a time (FR-019);
 *   - the selection transitions are T004's (`stepSelection`, `selectMedia`, `focusPerson`,
 *     `reconcileSelection`, `tapRow`), held here and applied, never re-derived;
 *   - nothing is reset by a re-render: FR-029's survival is `research.md` R11's ("`SameYear` is
 *     mounted on first use and then only hidden"), so the one way this hook could break it is by
 *     resetting its own state from an effect.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import {
  EMPTY_SELECTION,
  SOMETIME,
  isLastChosenPerson,
  normalizeChosen,
  personFullList,
  reconcileSelection,
  selectMedia,
  shownColumns,
  stepSelection,
  toggleChosen,
} from '../sameYearModel';
import { useSameYearPlace } from '../useSameYearPlace';

global.IS_REACT_ACT_ENVIRONMENT = true;

const mountedRoots = [];

/** Mounts a hook behind a Probe, react-test-renderer style -- this repo's own pattern
 * (`useTimelineData.test.js`, `useSameYearData.test.js`). `renders` counts how many times the
 * Probe has rendered, which is how the scroll-offset tests prove a ref and not state. */
function mount(initialProps) {
  const ref = { current: null };
  const counter = { renders: 0 };
  let props = initialProps;
  function Probe({ p }) {
    counter.renders += 1;
    ref.current = useSameYearPlace(p);
    return null;
  }
  let root;
  act(() => { root = renderer.create(<Probe p={props} />); });
  mountedRoots.push({ unmount: () => act(() => root.unmount()) });
  return {
    ref,
    counter,
    rerender: (nextProps) => {
      props = nextProps === undefined ? props : nextProps;
      act(() => root.update(<Probe p={props} />));
    },
  };
}

afterEach(() => {
  while (mountedRoots.length > 0) mountedRoots.pop().unmount();
});

const READER = { personId: 'p1', name: 'You', isSelf: true, birthYear: 1990 };
const MUM = { personId: 'p2', name: 'Mum', birthYear: 1962 };
const GRAN = { personId: 'p3', name: 'Gran', birthYear: 1934 };

const THREE = [READER, MUM, GRAN];

/** Runs one of the hook's own transitions inside `act`, by name. */
function run(place, name, ...args) {
  let answer;
  act(() => { answer = place.ref.current[name](...args); });
  return answer;
}

describe('useSameYearPlace -- what is held at first', () => {
  it('holds data-model.md\'s own table, with every column chosen (FR-003)', () => {
    const place = mount({ columns: THREE });
    const held = place.ref.current;

    expect(held.chosen).toEqual([true, true, true]);
    expect(held.year).toBeNull();
    expect(held.month).toBeNull();
    expect(held.only).toBeNull();
    expect(held.showAllFor).toBeNull();
    expect(held.openEntryId).toBeNull();
    expect(held.selection).toEqual(EMPTY_SELECTION);
    // No `tab`: fix round 1 (final review, Minor 7) removed this hook's dead copy of it.
    // `SameYearPhotos` holds Photos | Map itself, which is T030's own recorded decision, and
    // `SameYearPhotos.test.js` is where that choice is pinned.
    expect(held.tab).toBeUndefined();
    expect(held.dismissed.size).toBe(0);
    expect(held.view).toBe('years');
    expect(held.scroll).toEqual({ years: 0, year: 0 });
  });

  it('fits a line shorter than three, and a column gained later is already chosen', () => {
    const place = mount({ columns: [READER, MUM] });
    expect(place.ref.current.chosen).toEqual([true, true]);

    place.rerender({ columns: THREE });
    expect(place.ref.current.chosen).toEqual([true, true, true]);
  });

  it('keeps `chosen`\'s own identity across a re-render with the same people', () => {
    const place = mount({ columns: THREE });
    const before = place.ref.current.chosen;

    // A fresh array of the same three people -- what `useSameYearData` hands over every render.
    place.rerender({ columns: [READER, MUM, GRAN] });
    expect(place.ref.current.chosen).toBe(before);
  });
});

describe('useSameYearPlace -- choosing by column (FR-003, T003\'s own rules)', () => {
  it('leaves a person out and chooses them again, exactly as `toggleChosen` would', () => {
    const place = mount({ columns: THREE });

    run(place, 'toggleColumn', 1);
    expect(place.ref.current.chosen).toEqual(toggleChosen([true, true, true], THREE, 1));
    expect(place.ref.current.chosen).toEqual([true, false, true]);

    run(place, 'toggleColumn', 1);
    expect(place.ref.current.chosen).toEqual([true, true, true]);
  });

  it('refuses the last chosen person, and says which column that is (`isLastChosenPerson`)', () => {
    const place = mount({ columns: THREE });
    run(place, 'toggleColumn', 1);
    run(place, 'toggleColumn', 2);
    expect(place.ref.current.chosen).toEqual([true, false, false]);

    expect(place.ref.current.isLastChosen(0)).toBe(true);
    expect(place.ref.current.isLastChosen(0))
      .toBe(isLastChosenPerson([true, false, false], THREE, 0));
    expect(place.ref.current.isLastChosen(1)).toBe(false);

    run(place, 'toggleColumn', 0);
    expect(place.ref.current.chosen).toEqual([true, false, false]);
  });

  it('changes nothing for a column with nobody in it', () => {
    const place = mount({ columns: [READER, MUM, null] });
    const before = place.ref.current.chosen;

    run(place, 'toggleColumn', 2);
    expect(place.ref.current.chosen).toBe(before);
    expect(place.ref.current.isLastChosen(2)).toBe(false);
  });

  it('leaves the open year and the month alone -- the choice applies under them (FR-007)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 5);
    run(place, 'selectPhoto', 1, 'b');

    run(place, 'toggleColumn', 2);
    expect(place.ref.current.year).toBe(2019);
    expect(place.ref.current.month).toBe(5);
    expect(place.ref.current.selection.keys[1]).toBe('b');
  });

  it('stops showing one person alone once that person is left out', () => {
    const place = mount({ columns: THREE });
    run(place, 'openCard', 2019, 1);
    expect(place.ref.current.only).toBe(1);

    run(place, 'toggleColumn', 1);
    expect(place.ref.current.only).toBeNull();
    expect(place.ref.current.chosen).toEqual([true, false, true]);
  });
});

describe('useSameYearPlace -- opening a year (FR-006, FR-024)', () => {
  it('opens a year for the chosen people, and the view follows', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    expect(place.ref.current.year).toBe(2019);
    expect(place.ref.current.month).toBeNull();
    expect(place.ref.current.only).toBeNull();
    expect(place.ref.current.view).toBe('year');
  });

  it('a different year opens on its whole year (FR-024)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 7);
    expect(place.ref.current.month).toBe(7);

    run(place, 'openYear', 2018);
    expect(place.ref.current.year).toBe(2018);
    expect(place.ref.current.month).toBeNull();
  });

  it('a month of another year opens that year and then that month (FR-022, FR-024)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 7);

    run(place, 'openYear', 2018, { month: 3 });
    expect(place.ref.current.year).toBe(2018);
    expect(place.ref.current.month).toBe(3);
  });

  it('the same year opened again keeps the month that was picked of it', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 7);

    run(place, 'openYear', 2019);
    expect(place.ref.current.month).toBe(7);
  });

  it('a month of the year already open just changes the month (FR-022)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 7);
    run(place, 'toggleMemory', 'e1');
    run(place, 'showAllForPerson', 1, 7);
    const showAllFor = place.ref.current.showAllFor;

    // The calendar picking March of the year that is already open: FR-024's year change did not
    // happen, so nothing that belongs to the open year is thrown away with it.
    run(place, 'openYear', 2019, { month: 3 });
    expect(place.ref.current.year).toBe(2019);
    expect(place.ref.current.month).toBe(3);
    expect(place.ref.current.openEntryId).toBe('e1');
    expect(place.ref.current.showAllFor).toBe(showAllFor);
  });

  it('a year that is not a year is ignored rather than closing the year', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'openYear', 'nineteen');
    expect(place.ref.current.year).toBe(2019);
  });

  it('a different year closes the open memory and the full list, and starts at the top', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'toggleMemory', 'e1');
    run(place, 'showAllForPerson', 1, 4);
    run(place, 'dismiss', 'dk-1', 'e9');
    run(place, 'setScrollOffset', 'years', 140);
    run(place, 'setScrollOffset', 'year', 320);

    run(place, 'openYear', 2018);
    expect(place.ref.current.openEntryId).toBeNull();
    expect(place.ref.current.showAllFor).toBeNull();
    expect(place.ref.current.dismissed.size).toBe(0);
    expect(place.ref.current.scroll.year).toBe(0);
    // The list of years is where it was -- FR-029 keeps that place for the way back.
    expect(place.ref.current.scroll.years).toBe(140);
  });

  it('a year change keeps `only` -- one person alone is the reader\'s own standing choice', () => {
    const place = mount({ columns: THREE });
    run(place, 'openCard', 2019, 1);
    expect(place.ref.current.only).toBe(1);

    run(place, 'openYear', 2018);
    expect(place.ref.current.year).toBe(2018);
    expect(place.ref.current.only).toBe(1);
    expect(shownColumns(THREE, place.ref.current.chosen, place.ref.current.only))
      .toEqual([{ column: 1, person: MUM }]);
  });

  it('a year change keeps the selection, for `reconcileSelection` to fit to the new year', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'selectPhoto', 1, 'b');
    const selection = place.ref.current.selection;

    run(place, 'openYear', 2018);
    expect(place.ref.current.selection).toBe(selection);
    expect(place.ref.current.selection.largeColumn).toBe(1);
  });

  it('‹ Years closes the year and leaves the chosen people as they were', () => {
    const place = mount({ columns: THREE });
    run(place, 'toggleColumn', 2);
    run(place, 'openCard', 2019, 0);
    run(place, 'pickMonth', 6);
    run(place, 'toggleMemory', 'e1');

    run(place, 'closeYear');
    expect(place.ref.current.year).toBeNull();
    expect(place.ref.current.month).toBeNull();
    expect(place.ref.current.only).toBeNull();
    expect(place.ref.current.openEntryId).toBeNull();
    expect(place.ref.current.view).toBe('years');
    expect(place.ref.current.chosen).toEqual([true, true, false]);
  });
});

describe('useSameYearPlace -- ‹ › and swipes between years (FR-024)', () => {
  const YEARS = [2019, 2016, 2012];

  it('steps to the previous and next year with something, and says which', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2016);

    expect(run(place, 'goToPreviousYear', YEARS)).toBe(2012);
    expect(place.ref.current.year).toBe(2012);

    expect(run(place, 'goToNextYear', YEARS)).toBe(2016);
    expect(place.ref.current.year).toBe(2016);
  });

  it('answers null and changes nothing at either end', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    expect(run(place, 'goToNextYear', YEARS)).toBeNull();
    expect(place.ref.current.year).toBe(2019);

    run(place, 'openYear', 2012);
    expect(run(place, 'goToPreviousYear', YEARS)).toBeNull();
    expect(place.ref.current.year).toBe(2012);
  });

  it('a stepped-to year opens on its whole year, exactly as a tapped one does (FR-024)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2016);
    run(place, 'pickMonth', 9);

    run(place, 'goToPreviousYear', YEARS);
    expect(place.ref.current.year).toBe(2012);
    expect(place.ref.current.month).toBeNull();
  });

  it('a sideways swipe is the same step (`stepYear`), in either direction', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2016);
    run(place, 'pickMonth', 9);

    expect(run(place, 'stepYear', YEARS, 1)).toBe(2019);
    expect(place.ref.current.year).toBe(2019);
    expect(place.ref.current.month).toBeNull();

    expect(run(place, 'stepYear', YEARS, -1)).toBe(2016);
  });
});

describe('useSameYearPlace -- picking and clearing a month (FR-023)', () => {
  it('picks a month, keeping the open year', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 4);

    expect(place.ref.current.month).toBe(4);
    expect(place.ref.current.year).toBe(2019);
  });

  it('"See whole year" restores the whole year and keeps the year (FR-023)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 4);

    run(place, 'seeWholeYear');
    expect(place.ref.current.month).toBeNull();
    expect(place.ref.current.year).toBe(2019);
  });

  it('tapping the picked month\'s heading again restores the whole year (FR-023)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    run(place, 'tapMonthHeading', 4);
    expect(place.ref.current.month).toBe(4);

    run(place, 'tapMonthHeading', 4);
    expect(place.ref.current.month).toBeNull();

    run(place, 'tapMonthHeading', 4);
    expect(place.ref.current.month).toBe(4);
  });

  it('tapping another month\'s heading picks that one instead', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'tapMonthHeading', 4);

    run(place, 'tapMonthHeading', 11);
    expect(place.ref.current.month).toBe(11);
  });

  it('the "Sometime in {year}" heading is not a month, and restores the whole year', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 4);

    run(place, 'tapMonthHeading', SOMETIME);
    expect(place.ref.current.month).toBeNull();
  });

  it('anything that is not one of twelve months is the whole year', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    run(place, 'pickMonth', 13);
    expect(place.ref.current.month).toBeNull();
    run(place, 'pickMonth', 0);
    expect(place.ref.current.month).toBeNull();
    run(place, 'pickMonth', '6');
    expect(place.ref.current.month).toBeNull();
  });

  it('keeps the open memory and the selection -- a month limits, it does not reset', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'toggleMemory', 'e1');
    run(place, 'selectPhoto', 1, 'k-1');
    const selection = place.ref.current.selection;

    run(place, 'pickMonth', 4);
    expect(place.ref.current.openEntryId).toBe('e1');
    expect(place.ref.current.selection).toBe(selection);
  });
});

describe('useSameYearPlace -- one person alone, and the way back (FR-006, FR-017)', () => {
  it('a tapped card opens the year showing only that person (FR-006)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openCard', 2019, 2);

    expect(place.ref.current.year).toBe(2019);
    expect(place.ref.current.only).toBe(2);
    expect(shownColumns(THREE, place.ref.current.chosen, place.ref.current.only))
      .toEqual([{ column: 2, person: GRAN }]);
  });

  it('a face beside a listed memory is the same one `only` field (FR-017)', () => {
    const card = mount({ columns: THREE });
    run(card, 'openYear', 2019);
    run(card, 'showOnlyPerson', 1);

    const tapped = mount({ columns: THREE });
    run(tapped, 'openCard', 2019, 1);

    expect(card.ref.current.only).toBe(tapped.ref.current.only);
    expect(card.ref.current.only).toBe(1);
  });

  it('the way back restores everyone chosen, exactly as they were (FR-006)', () => {
    const place = mount({ columns: THREE });
    run(place, 'toggleColumn', 1);
    const chosen = place.ref.current.chosen;

    run(place, 'openCard', 2019, 2);
    expect(shownColumns(THREE, place.ref.current.chosen, place.ref.current.only))
      .toHaveLength(1);

    run(place, 'showEveryoneChosen');
    expect(place.ref.current.only).toBeNull();
    expect(place.ref.current.chosen).toBe(chosen);
    expect(shownColumns(THREE, place.ref.current.chosen, place.ref.current.only))
      .toEqual([{ column: 0, person: READER }, { column: 2, person: GRAN }]);
  });

  it('ignores a column that holds nobody, rather than showing nobody', () => {
    const place = mount({ columns: [READER, MUM, null] });
    run(place, 'openYear', 2019);
    run(place, 'showOnlyPerson', 2);
    expect(place.ref.current.only).toBeNull();

    run(place, 'showOnlyPerson', 1);
    expect(place.ref.current.only).toBe(1);
  });
});

describe('useSameYearPlace -- "and N more" (FR-016)', () => {
  const byColumn = {
    1: {
      moments: [
        { entryId: 'm1', date: '2019-04-02', datePrecision: 'day' },
        { entryId: 'm2', date: '2019-09-14', datePrecision: 'day' },
      ],
    },
  };
  const shown = [{ column: 0, person: READER }, { column: 1, person: MUM }];

  it('opens one person\'s full list at a month, in `personFullList`\'s own shape', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 1, 9);

    expect(place.ref.current.showAllFor).toEqual({ column: 1, month: 9 });

    const list = personFullList({
      shown,
      byColumn,
      year: 2019,
      showAllFor: place.ref.current.showAllFor,
    });
    expect(list.column).toBe(1);
    expect(list.startKey).toBe(9);
    expect(list.startIndex).toBeGreaterThanOrEqual(0);
  });

  it('opens at "Sometime in {year}" when that is where the count line was', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 1, SOMETIME);

    expect(place.ref.current.showAllFor).toEqual({ column: 1, month: SOMETIME });
  });

  it('opens at the top when no month is named', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 1);

    expect(place.ref.current.showAllFor).toEqual({ column: 1, month: null });
    expect(personFullList({
      shown, byColumn, year: 2019, showAllFor: place.ref.current.showAllFor,
    }).startKey).toBeNull();
  });

  it('the same offer tapped twice is the same state, by identity', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 1, 9);
    const held = place.ref.current.showAllFor;

    run(place, 'showAllForPerson', 1, 9);
    expect(place.ref.current.showAllFor).toBe(held);

    run(place, 'showAllForPerson', 1, 4);
    expect(place.ref.current.showAllFor).not.toBe(held);
  });

  it('"Back to highlights" closes it', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 1, 9);

    run(place, 'backToHighlights');
    expect(place.ref.current.showAllFor).toBeNull();
  });

  it('ignores a column that holds nobody', () => {
    const place = mount({ columns: [READER, MUM, null] });
    run(place, 'openYear', 2019);
    run(place, 'showAllForPerson', 2, 4);
    expect(place.ref.current.showAllFor).toBeNull();
  });
});

describe('useSameYearPlace -- one memory open at a time (FR-019)', () => {
  it('opening another memory replaces the one open', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    run(place, 'toggleMemory', 'e1');
    expect(place.ref.current.openEntryId).toBe('e1');

    run(place, 'toggleMemory', 'e2');
    expect(place.ref.current.openEntryId).toBe('e2');
  });

  it('tapping the open one again closes it', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    run(place, 'toggleMemory', 'e1');
    expect(place.ref.current.openEntryId).toBe('e1');
    run(place, 'toggleMemory', 'e1');
    expect(place.ref.current.openEntryId).toBeNull();
  });

  // Fix round 1 (final review, Minor 7): `openMemory` and `closeMemory` were removed with the
  // rest of this hook's dead surface -- a tapped row is the page's only route to this state, and
  // it is a toggle. This is what is left of their tests: that there is one route and not three.
  it('hands out one transition for it, and no second name for the same move', () => {
    const place = mount({ columns: THREE });
    expect(typeof place.ref.current.toggleMemory).toBe('function');
    expect(place.ref.current.openMemory).toBeUndefined();
    expect(place.ref.current.closeMemory).toBeUndefined();
  });
});

describe('useSameYearPlace -- the selection (FR-010, T004\'s own rules)', () => {
  const ITEMS = [{ key: 'a' }, { key: 'b' }, { key: 'c' }];

  it('a tapped photo becomes its owner\'s, and its owner the large one (`selectMedia`)', () => {
    const place = mount({ columns: THREE });
    run(place, 'selectPhoto', 1, 'b');

    expect(place.ref.current.selection)
      .toEqual(selectMedia(EMPTY_SELECTION, 1, 'b'));
    expect(place.ref.current.selection.largeColumn).toBe(1);
  });

  it('‹ › move within one person\'s photos and wrap (`stepSelection`)', () => {
    const place = mount({ columns: THREE });
    run(place, 'selectPhoto', 1, 'c');

    run(place, 'stepPhoto', 1, ITEMS, 1);
    expect(place.ref.current.selection.keys[1]).toBe('a');
    expect(place.ref.current.selection)
      .toEqual(stepSelection(selectMedia(EMPTY_SELECTION, 1, 'c'), 1, ITEMS, 1));

    run(place, 'stepPhoto', 1, ITEMS, -1);
    expect(place.ref.current.selection.keys[1]).toBe('c');
  });

  it('a tapped face makes the large photo theirs and says when they have none', () => {
    const place = mount({ columns: THREE });

    const answer = run(place, 'focusColumn', 2, []);
    expect(answer.hasPhotos).toBe(false);
    expect(answer.noPhotosNote).not.toBe('');
    expect(place.ref.current.selection.largeColumn).toBe(2);

    const next = run(place, 'focusColumn', 1, ITEMS);
    expect(next.hasPhotos).toBe(true);
    expect(place.ref.current.selection.keys[1]).toBe('a');
  });

  it('reconciles against the period on screen, and settles (`reconcileSelection`)', () => {
    const place = mount({ columns: THREE });
    const shown = [{ column: 0, person: READER }, { column: 1, person: MUM }];
    const media = { 0: [{ key: 'x' }], 1: ITEMS };

    run(place, 'reconcilePhotos', shown, media);
    expect(place.ref.current.selection)
      .toEqual(reconcileSelection(EMPTY_SELECTION, shown, media));

    const settled = place.ref.current.selection;
    run(place, 'reconcilePhotos', shown, media);
    expect(place.ref.current.selection).toBe(settled);
  });

  it('applies `tapRow`\'s own answer -- the selection and the month together (FR-018)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 4);

    run(place, 'applyRowTap', {
      selection: selectMedia(EMPTY_SELECTION, 1, 'b'),
      month: 9,
      items: ITEMS,
      key: 'b',
      rowHasPhotos: true,
      noPhotosNote: '',
    });

    expect(place.ref.current.month).toBe(9);
    expect(place.ref.current.selection.keys[1]).toBe('b');
    expect(place.ref.current.selection.largeColumn).toBe(1);
  });

  it('a year-only row\'s tap returns to the whole year (FR-018)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 4);

    run(place, 'applyRowTap', { selection: EMPTY_SELECTION, month: null });
    expect(place.ref.current.month).toBeNull();
    expect(place.ref.current.year).toBe(2019);
  });
});

describe('useSameYearPlace -- Photos | Map (FR-008, FR-012) is not held here', () => {
  /**
   * Fix round 1 (final review, Minor 7). This hook used to hold `tab` as well -- a field, a
   * `setTab` reducer case and `setTab`/`showPhotos`/`showMap` -- because `data-model.md` lists
   * `tab` among the page's state. Nothing production ever called any of it: `SameYearPhotos` holds
   * its own `mapChosen`, and that is what drives the screen, which T030 settled on purpose and
   * wrote down (FR-029 does not name `tab`, the survival it does owe holds anyway because that
   * component stays mounted, and Generations' own `YearMedia.js` keeps the same choice locally).
   *
   * <p>Two implementations of one documented row, one of them dead, is a trap rather than a
   * safety net, so the dead one is gone -- which finishes T030's decision rather than reversing
   * it. What is pinned here is that it stays gone; the behaviour that actually works is pinned in
   * `SameYearPhotos.test.js`, where the state that drives it lives.</p>
   */
  it('holds no `tab` and hands out no way to set one', () => {
    const place = mount({ columns: THREE });
    const held = place.ref.current;

    expect(held.tab).toBeUndefined();
    expect(held.setTab).toBeUndefined();
    expect(held.showPhotos).toBeUndefined();
    expect(held.showMap).toBeUndefined();
  });
});

describe('useSameYearPlace -- dismissed picks, by dismiss key (FR-020)', () => {
  it('holds a dismissal for the whole page, and takes it back', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);

    run(place, 'dismiss', 'dk-1', 'e1');
    // Read off the map itself, which is what `SameYearList` is handed and what it reads -- the
    // `isDismissed(key)` accessor that used to sit beside it was called by nothing and is gone
    // (fix round 1, final review, Minor 7).
    expect(place.ref.current.dismissed.has('dk-1')).toBe(true);
    expect(place.ref.current.dismissed.get('dk-1')).toBe('e1');
    expect(place.ref.current.isDismissed).toBeUndefined();

    run(place, 'restore', 'dk-1');
    expect(place.ref.current.dismissed.has('dk-1')).toBe(false);
    expect(place.ref.current.dismissed.size).toBe(0);
  });

  it('a dismissal with no entry of its own is held as null, not dropped', () => {
    const place = mount({ columns: THREE });
    run(place, 'dismiss', 'dk-trip');
    expect(place.ref.current.dismissed.has('dk-trip')).toBe(true);
    expect(place.ref.current.dismissed.get('dk-trip')).toBeNull();
  });

  it('the same dismissal twice, a keyless one and an unknown restore change nothing', () => {
    const place = mount({ columns: THREE });
    run(place, 'dismiss', 'dk-1', 'e1');
    const held = place.ref.current.dismissed;

    run(place, 'dismiss', 'dk-1', 'e2');
    expect(place.ref.current.dismissed).toBe(held);
    run(place, 'dismiss', null);
    expect(place.ref.current.dismissed).toBe(held);
    run(place, 'restore', 'dk-other');
    expect(place.ref.current.dismissed).toBe(held);
  });
});

describe('useSameYearPlace -- scroll offsets (FR-029)', () => {
  it('holds both, and reporting one never re-renders', () => {
    const place = mount({ columns: THREE });
    const renders = place.counter.renders;

    run(place, 'setScrollOffset', 'years', 120);
    run(place, 'setScrollOffset', 'year', 340);

    expect(place.counter.renders).toBe(renders);
    expect(place.ref.current.scroll).toEqual({ years: 120, year: 340 });
    expect(place.ref.current.scrollRef.current).toBe(place.ref.current.scroll);
  });

  it('ignores an offset that is not a number, and anything that is not one of the two', () => {
    const place = mount({ columns: THREE });
    run(place, 'setScrollOffset', 'years', 120);

    run(place, 'setScrollOffset', 'years', 'down');
    run(place, 'setScrollOffset', 'sideways', 40);
    expect(place.ref.current.scroll).toEqual({ years: 120, year: 0 });
  });

  it('‹ Years and straight back into the same year lands where it was (FR-029)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'setScrollOffset', 'years', 140);
    run(place, 'setScrollOffset', 'year', 320);

    // `closeYear` sets `year` to `null`, so a reset measured against the *open* year would count
    // this round trip as a year change. 033 does not: re-opening the same year restores it.
    run(place, 'closeYear');
    run(place, 'openYear', 2019);
    expect(place.ref.current.scroll).toEqual({ years: 140, year: 320 });
  });

  it('‹ Years and into a different year still starts that year at the top', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'setScrollOffset', 'years', 140);
    run(place, 'setScrollOffset', 'year', 320);

    run(place, 'closeYear');
    run(place, 'openYear', 2018);
    expect(place.ref.current.scroll).toEqual({ years: 140, year: 0 });
  });

  it('a card re-opening the same year keeps the year\'s place too (FR-006)', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    run(place, 'setScrollOffset', 'year', 260);

    run(place, 'closeYear');
    run(place, 'openCard', 2019, 1);
    expect(place.ref.current.only).toBe(1);
    expect(place.ref.current.scroll.year).toBe(260);
  });
});

describe('useSameYearPlace -- FR-029: nothing is reset by a re-render', () => {
  it('keeps every held thing when the hook is re-rendered with fresh inputs', () => {
    const place = mount({ columns: THREE });
    run(place, 'toggleColumn', 2);
    run(place, 'openYear', 2019);
    run(place, 'pickMonth', 6);
    run(place, 'showOnlyPerson', 1);
    run(place, 'showAllForPerson', 1, 6);
    run(place, 'toggleMemory', 'e1');
    run(place, 'selectPhoto', 1, 'b');
    run(place, 'dismiss', 'dk-1', 'e9');
    run(place, 'setScrollOffset', 'years', 140);
    run(place, 'setScrollOffset', 'year', 260);

    const before = { ...place.ref.current };

    // What a return from the Journal tab looks like from in here: the holder re-renders with its
    // own fresh `columns` array. `research.md` R11: `SameYear` is only hidden, never unmounted.
    place.rerender({ columns: [READER, MUM, GRAN] });
    const after = place.ref.current;

    expect(after.chosen).toEqual([true, true, false]);
    expect(after.year).toBe(before.year);
    expect(after.month).toBe(before.month);
    expect(after.only).toBe(before.only);
    expect(after.showAllFor).toBe(before.showAllFor);
    expect(after.openEntryId).toBe(before.openEntryId);
    expect(after.selection).toBe(before.selection);
    expect(after.dismissed).toBe(before.dismissed);
    expect(after.scroll).toEqual({ years: 140, year: 260 });
  });

  it('does not re-render itself once it has settled', () => {
    const place = mount({ columns: THREE });
    run(place, 'openYear', 2019);
    const renders = place.counter.renders;

    // Three empty turns: an effect that reset or re-normalised anything would show up here as a
    // further render, and as a state that cannot settle.
    act(() => {});
    act(() => {});
    act(() => {});
    expect(place.counter.renders).toBe(renders);
  });

  it('normalises a chosen state the line left with nobody in it (T003\'s floor)', () => {
    const place = mount({ columns: THREE });
    run(place, 'toggleColumn', 1);
    run(place, 'toggleColumn', 2);
    expect(place.ref.current.chosen).toEqual([true, false, false]);

    // The window moves back a step: the only chosen column now holds nobody.
    place.rerender({ columns: [null, MUM, GRAN] });
    expect(place.ref.current.chosen)
      .toEqual(normalizeChosen([true, false, false], [null, MUM, GRAN]));
    expect(place.ref.current.chosen).toEqual([true, true, true]);
  });
});

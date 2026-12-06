/**
 * 041 T014 (FR-013): `SameAgeNotices.js` -- the dropped-person notice line, and the two small
 * pieces of wiring that go with it (a face row's own `chosen` with every dropped column forced
 * out, and whether a column's own face may be chosen at all). Test-first, the same discipline
 * `sameAgeModel.test.js` and `sameAgeRows.test.js` already keep for this feature's own files.
 *
 * The people are the screen test's own fixture shape (a dropped relative carries `birthYear: 0`,
 * the backend's own sentinel for "unknown", read by `sameAgeModel.isDropped`).
 */

import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text } from 'react-native';

import SameAgeNotices, { canChooseFace, chosenForRail, droppedFaceMask } from '../SameAgeNotices';

const NADIA = { personId: 'p1', isSelf: true, name: 'Nadia', birthYear: 1992 };
const SAMI = { personId: 'p2', isSelf: false, name: 'Sami', birthYear: 1963, relationship: 'father' };
const YUSUF_DROPPED = {
  personId: 'p4', isSelf: false, name: 'Yusuf', birthYear: 0, relationship: 'grandfather',
};
const YUSUF = { ...YUSUF_DROPPED, birthYear: 1936 };

function textsIn(node) {
  return node.findAllByType(Text).map((found) => {
    const children = Array.isArray(found.props.children)
      ? found.props.children.flat(3)
      : [found.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

async function render(props) {
  let tree;
  await act(async () => { tree = create(<SameAgeNotices {...props} />); });
  return tree;
}

describe('SameAgeNotices: the dropped-person line (FR-013)', () => {
  it('names the dropped relative and says why, quoted exactly by spec\'s own acceptance scenario', async () => {
    const tree = await render({ columns: [NADIA, SAMI, YUSUF_DROPPED] });

    expect(tree.root.findByProps({ testID: 'same-age-notices' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'same-age-notice-2' })).toBeTruthy();
    expect(textsIn(tree.root.findByProps({ testID: 'same-age-notice-text-2' })))
      .toEqual(["grandfather · Yusuf isn't shown: no birth year saved"]);
    // A face beside the words, for the same reason every other gap part in this feature carries
    // one (SC-001: "a reader can say whose it is without tapping") -- the fallback initial Avatar
    // draws when given no `src`, read here as its own `Text` sibling to the notice's own words.
    expect(textsIn(tree.root.findByProps({ testID: 'same-age-notice-2' }))).toContain('Y');
  });

  it('draws nothing at all when nobody shown is dropped', async () => {
    const tree = await render({ columns: [NADIA, SAMI, YUSUF] });
    expect(tree.root.findAllByProps({ testID: 'same-age-notices' }).length).toBe(0);
  });

  it('draws one line per dropped person, never merging two into one', async () => {
    const SAMI_DROPPED = { ...SAMI, birthYear: 0 };
    const tree = await render({ columns: [NADIA, SAMI_DROPPED, YUSUF_DROPPED] });

    expect(tree.root.findByProps({ testID: 'same-age-notice-1' })).toBeTruthy();
    expect(tree.root.findByProps({ testID: 'same-age-notice-2' })).toBeTruthy();
  });

  it('tolerates empty columns and a missing/undefined list, never throwing', async () => {
    expect((await render({ columns: [null, undefined] })).root
      .findAllByProps({ testID: 'same-age-notices' }).length).toBe(0);
    expect((await render({})).root
      .findAllByProps({ testID: 'same-age-notices' }).length).toBe(0);
  });

  it('never names the reader -- `isDropped` already refuses that, whatever their own birth year says', async () => {
    const tree = await render({ columns: [{ ...NADIA, birthYear: 0 }, SAMI, YUSUF] });
    expect(tree.root.findAllByProps({ testID: 'same-age-notices' }).length).toBe(0);
  });
});

describe('canChooseFace (FR-013: "not choosable in the row")', () => {
  it('is false for a dropped column, true for anyone else', () => {
    const columns = [NADIA, SAMI, YUSUF_DROPPED];
    expect(canChooseFace(columns, 0)).toBe(true);
    expect(canChooseFace(columns, 1)).toBe(true);
    expect(canChooseFace(columns, 2)).toBe(false);
  });

  it('is true for an empty column -- there is no face there to refuse', () => {
    expect(canChooseFace([null, undefined], 0)).toBe(true);
    expect(canChooseFace([null, undefined], 1)).toBe(true);
  });

  it('tolerates a column past the end, or a missing list, never throwing', () => {
    expect(canChooseFace([NADIA], 5)).toBe(true);
    expect(canChooseFace(undefined, 0)).toBe(true);
  });
});

describe('chosenForRail (FR-013: "their face MUST be faded")', () => {
  it('forces every dropped column to false, leaving every other column exactly as given', () => {
    const columns = [NADIA, SAMI, YUSUF_DROPPED];
    expect(chosenForRail([true, true, true], columns)).toEqual([true, true, false]);
    expect(chosenForRail([false, false, true], columns)).toEqual([false, false, false]);
  });

  it('is never fooled by the raw state saying a dropped column is chosen', () => {
    const columns = [NADIA, SAMI, YUSUF_DROPPED];
    // Even "every column chosen" (the default FR-003 starts with) must still read as not-chosen
    // for the one column that can never actually contribute anything.
    expect(chosenForRail([true, true, true], columns)[2]).toBe(false);
  });

  it('answers all-false for a missing chosen array or columns list, never throwing', () => {
    expect(chosenForRail(undefined, [NADIA, SAMI])).toEqual([false, false]);
    expect(chosenForRail([true, true], undefined)).toEqual([]);
  });
});

describe('droppedFaceMask (041 T014 fix round 1 -- FR-013: "faded" unconditionally)', () => {
  it('is true exactly at a dropped column, whatever the chosen state would otherwise say', () => {
    expect(droppedFaceMask([NADIA, SAMI, YUSUF_DROPPED])).toEqual([false, false, true]);
    expect(droppedFaceMask([NADIA, SAMI, YUSUF])).toEqual([false, false, false]);
  });

  it('never marks the reader, even with no birth year on their own node', () => {
    expect(droppedFaceMask([{ ...NADIA, birthYear: 0 }, SAMI])).toEqual([false, false]);
  });

  it('tolerates empty columns and a missing list, never throwing', () => {
    expect(droppedFaceMask([null, undefined])).toEqual([false, false]);
    expect(droppedFaceMask(undefined)).toEqual([]);
  });
});

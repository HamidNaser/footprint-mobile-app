import {
  createSelection, tick, untick, selectGroup, addGroupIds, finishGroup, removeGroup,
  isChosen, chosenCount, chosenIds, isGroupSelected, reviewRows,
} from '../importSelection';

const ids = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const month = { kind: 'month', label: 'March 2024', total: 200 };

function withGroup(sel, id, meta, list) {
  let s = selectGroup(sel, id, meta);
  s = addGroupIds(s, id, list);
  return finishGroup(s, id);
}

describe('importSelection model', () => {
  test('starts empty', () => {
    const s = createSelection();
    expect(chosenCount(s)).toBe(0);
    expect(chosenIds(s)).toEqual([]);
  });

  test('ticking a single photograph adds one; ticking again is not a double count', () => {
    let s = tick(createSelection(), 'a');
    expect(chosenCount(s)).toBe(1);
    expect(isChosen(s, 'a')).toBe(true);
    s = tick(s, 'a');
    expect(chosenCount(s)).toBe(1);
  });

  test('unticking a single removes it', () => {
    let s = tick(createSelection(), 'a');
    s = untick(s, 'a');
    expect(chosenCount(s)).toBe(0);
    expect(isChosen(s, 'a')).toBe(false);
  });

  test('the model is immutable: operations return a new state and leave the old one alone', () => {
    const s0 = createSelection();
    const s1 = tick(s0, 'a');
    expect(s1).not.toBe(s0);
    expect(chosenCount(s0)).toBe(0);
  });

  test('Select all on a group chooses all 200 without per-photograph ticks', () => {
    const s = withGroup(createSelection(), 'm1', month, ids('p', 200));
    expect(chosenCount(s)).toBe(200);
    expect(isGroupSelected(s, 'm1')).toBe(true);
  });

  test('unticking inside a group removes one; re-ticking brings it back', () => {
    let s = withGroup(createSelection(), 'm1', month, ids('p', 200));
    s = untick(s, 'p5');
    expect(chosenCount(s)).toBe(199);
    expect(isChosen(s, 'p5')).toBe(false);
    s = tick(s, 'p5');
    expect(chosenCount(s)).toBe(200);
    expect(isChosen(s, 'p5')).toBe(true);
    expect(s.singles.has('p5')).toBe(false); // restored via unticked, not added to singles
    expect(s.unticked.size).toBe(0);
  });

  test('a photograph in two selected groups counts once (FR-005)', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 }, ['a', 'b', 'c']);
    s = withGroup(s, 'alb', { kind: 'album', label: 'Trip', total: 3 }, ['c', 'd', 'e']);
    expect(chosenCount(s)).toBe(5);
  });

  test('a photograph in a group and in singles counts once', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 2 }, ['a', 'b']);
    s = tick(s, 'a');
    expect(chosenCount(s)).toBe(2);
  });

  test('removing a group keeps ids another group still holds', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 }, ['a', 'b', 'c']);
    s = withGroup(s, 'alb', { kind: 'album', label: 'Trip', total: 2 }, ['c', 'd']);
    s = removeGroup(s, 'y');
    expect(chosenIds(s).sort()).toEqual(['c', 'd']);
    expect(isGroupSelected(s, 'y')).toBe(false);
  });

  test('removing a group keeps ids held in singles', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 2 }, ['a', 'b']);
    s = tick(s, 'a');
    s = removeGroup(s, 'y');
    expect(chosenIds(s)).toEqual(['a']);
  });

  test('removing a group drops unticked ids no other group holds, keeps those another holds', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 }, ['a', 'b', 'c']);
    s = withGroup(s, 'alb', { kind: 'album', label: 'Trip', total: 2 }, ['c', 'd']);
    s = untick(s, 'a');
    s = untick(s, 'c');
    expect([...s.unticked].sort()).toEqual(['a', 'c']);
    s = removeGroup(s, 'y');
    expect([...s.unticked]).toEqual(['c']);
    expect(chosenIds(s)).toEqual(['d']);
  });

  test('selecting a group re-ticks its earlier unticks; an untick made after the select still holds', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 }, ['a', 'b', 'c']);
    s = untick(s, 'a');
    s = untick(s, 'c');
    s = selectGroup(s, 'm', { kind: 'month', label: 'March 2024', total: 2 });
    s = untick(s, 'c'); // already unticked: stays unticked, after the select
    s = addGroupIds(s, 'm', ['a', 'b']);
    expect(isChosen(s, 'a')).toBe(true);
    expect(isChosen(s, 'c')).toBe(false);
    expect(chosenCount(s)).toBe(2);
    s = untick(s, 'b');
    s = addGroupIds(s, 'm', ['b']);
    expect(isChosen(s, 'b')).toBe(false);
  });

  test('an untick made while a group is still collecting survives the ids that arrive later', () => {
    let s = withGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 }, ['a', 'b', 'c']);
    s = selectGroup(s, 'm', { kind: 'month', label: 'March 2024', total: 2 });
    s = untick(s, 'a');
    s = addGroupIds(s, 'm', ['a', 'b']);
    expect(isChosen(s, 'a')).toBe(false);
    expect(chosenCount(s)).toBe(2);
  });

  test('a single unticked while a group containing it is still collecting is not re-ticked when its page arrives', () => {
    let s = tick(createSelection(), 'x');
    s = selectGroup(s, 'y', { kind: 'year', label: '2024', total: 3 });
    s = untick(s, 'x'); // no group holds x yet: its page has not arrived
    s = addGroupIds(s, 'y', ['x', 'a', 'b']);
    s = finishGroup(s, 'y');
    expect(isChosen(s, 'x')).toBe(false);
    expect(chosenIds(s).sort()).toEqual(['a', 'b']);
  });

  test('a single unticked while an unrelated group collects can be ticked again', () => {
    let s = tick(createSelection(), 'x');
    s = selectGroup(s, 'y', { kind: 'year', label: '2024', total: 2 });
    s = untick(s, 'x');
    s = addGroupIds(s, 'y', ['a', 'b']);
    s = finishGroup(s, 'y');
    expect(isChosen(s, 'x')).toBe(false);
    expect(chosenCount(s)).toBe(2);
    s = tick(s, 'x');
    expect(isChosen(s, 'x')).toBe(true);
    expect(chosenCount(s)).toBe(3);
    expect(reviewRows(s).singles).toBe(1);
  });

  test('removing the group prunes an untick made while it collected', () => {
    let s = tick(createSelection(), 'x');
    s = selectGroup(s, 'y', { kind: 'year', label: '2024', total: 2 });
    s = untick(s, 'x');
    s = addGroupIds(s, 'y', ['x', 'a']);
    s = removeGroup(s, 'y');
    expect(s.unticked.size).toBe(0);
    expect(chosenCount(s)).toBe(0);
  });

  test('a group still collecting reports a rising count', () => {
    let s = selectGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 1000 });
    expect(chosenCount(s)).toBe(0);
    expect(s.groups.get('y').loading).toBe(true);
    s = addGroupIds(s, 'y', ids('p', 500));
    expect(chosenCount(s)).toBe(500);
    expect(s.groups.get('y').loading).toBe(true);
    s = addGroupIds(s, 'y', ids('q', 500));
    expect(chosenCount(s)).toBe(1000);
    s = finishGroup(s, 'y');
    expect(s.groups.get('y').loading).toBe(false);
  });

  test('adding ids to a group that was removed meanwhile is ignored', () => {
    let s = selectGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 10 });
    s = removeGroup(s, 'y');
    s = addGroupIds(s, 'y', ['a']);
    s = finishGroup(s, 'y');
    expect(chosenCount(s)).toBe(0);
  });

  test('a page re-delivering an id does not double count', () => {
    let s = selectGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 3 });
    s = addGroupIds(s, 'y', ['a', 'b']);
    s = addGroupIds(s, 'y', ['b', 'c']);
    expect(chosenCount(s)).toBe(3);
  });

  test('Review rows: groups with chosen counts, singles, a group at 0 dropped', () => {
    let s = withGroup(createSelection(), 'm1', { kind: 'month', label: 'March 2024', total: 3 }, ['a', 'b', 'c']);
    s = withGroup(s, 'm2', { kind: 'month', label: 'April 2024', total: 2 }, ['d', 'e']);
    s = untick(s, 'd');
    s = untick(s, 'e'); // m2 now at 0
    s = tick(s, 'x');
    s = tick(s, 'a'); // already in m1: counted in the group, not as a single
    s = untick(s, 'b');
    const rows = reviewRows(s);
    expect(rows.groups).toEqual([
      { id: 'm1', kind: 'month', label: 'March 2024', count: 2, total: 3, loading: false },
    ]);
    expect(rows.singles).toBe(1);
    expect(rows.total).toBe(chosenCount(s));
    expect(rows.total).toBe(3);
  });

  test('stays efficient with 10,000+ ids', () => {
    const start = Date.now();
    let s = selectGroup(createSelection(), 'y', { kind: 'year', label: '2024', total: 12000 });
    for (let p = 0; p < 24; p++) s = addGroupIds(s, 'y', ids(`p${p}_`, 500));
    s = withGroup(s, 'alb', { kind: 'album', label: 'All', total: 12000 }, ids('p3_', 500));
    for (let i = 0; i < 500; i++) s = untick(s, `p0_${i}`);
    expect(chosenCount(s)).toBe(11500);
    expect(reviewRows(s).groups.length).toBe(2);
    expect(Date.now() - start).toBeLessThan(2000);
  });
});

/**
 * 094 T010: the face row's rules, shared by the Classic `PeopleRail` and the New `FaceRow`.
 * Both components' own tests cover how the rules are drawn; these state the rules directly.
 */
import { VISIBLE, faceRowModel, lifespan } from '../faceRowModel';
import * as PeopleRailModule from '../PeopleRail';

const person = (personId, extra = {}) => ({ personId, name: personId, ...extra });
const line = (n) => Array.from({ length: n }, (_, i) => ({ person: person(`p${i + 1}`) }));
const ids = (model) => model.columns.map((c) => c.person?.personId ?? null);

describe('PeopleRail keeps exporting the moved names', () => {
  it('re-exports VISIBLE and lifespan unchanged', () => {
    expect(PeopleRailModule.VISIBLE).toBe(VISIBLE);
    expect(PeopleRailModule.lifespan).toBe(lifespan);
    expect(VISIBLE).toBe(3);
  });
});

describe('lifespan', () => {
  it('is "birth – present", "birth – death", or empty for an unknown birth year', () => {
    expect(lifespan({ birthYear: 1992 })).toBe('1992 – present');
    expect(lifespan({ birthYear: 1931, deathYear: 1999 })).toBe('1931 – 1999');
    expect(lifespan({ birthYear: 0 })).toBe('');
    expect(lifespan(undefined)).toBe('');
  });
});

describe('the window', () => {
  it('is VISIBLE wide by default, and when visible is not a positive integer', () => {
    expect(faceRowModel({ steps: line(5), start: 0 }).columns).toHaveLength(3);
    expect(faceRowModel({ steps: line(5), start: 0, visible: 0 }).columns).toHaveLength(3);
    expect(faceRowModel({ steps: line(5), start: 0, visible: 2.5 }).columns).toHaveLength(3);
    expect(faceRowModel({ steps: line(5), start: 0, visible: 2 }).columns).toHaveLength(2);
  });

  it('clamps the asked start into [0, length - width]', () => {
    expect(faceRowModel({ steps: line(5), start: -4 }).start).toBe(0);
    const past = faceRowModel({ steps: line(5), start: 9 });
    expect(past.start).toBe(2);
    expect(past.maxStart).toBe(2);
    expect(ids(past)).toEqual(['p3', 'p4', 'p5']);
  });

  it('gives each column its depth in the line', () => {
    const model = faceRowModel({ steps: line(5), start: 1 });
    expect(model.columns.map((c) => [c.column, c.depth])).toEqual([[0, 1], [1, 2], [2, 3]]);
  });

  it('pads a short line with empty places', () => {
    const model = faceRowModel({ steps: line(2), start: 0 });
    expect(ids(model)).toEqual(['p1', 'p2', null]);
    expect(model.maxStart).toBe(0);
    expect(model.columns[2].step).toEqual({ person: null });
  });
});

describe('who is chosen and dimmed', () => {
  it('is per column from `chosen`, the rest dimmed', () => {
    const model = faceRowModel({ steps: line(3), start: 0, chosen: [false, true, false] });
    expect(model.columns.map((c) => c.chosen)).toEqual([false, true, false]);
    expect(model.columns.map((c) => c.dimmed)).toEqual([true, false, true]);
  });

  it('reads selectedPersonId only when `chosen` is not an array', () => {
    const bySelected = faceRowModel({ steps: line(3), start: 0, selectedPersonId: 'p3' });
    expect(bySelected.columns.map((c) => c.chosen)).toEqual([false, false, true]);
    const both = faceRowModel({
      steps: line(3), start: 0, chosen: [true, false, false], selectedPersonId: 'p3',
    });
    expect(both.columns.map((c) => c.chosen)).toEqual([true, false, false]);
  });

  it('dims nobody when nobody is chosen', () => {
    const model = faceRowModel({ steps: line(3), start: 0, selectedPersonId: null });
    expect(model.columns.map((c) => c.dimmed)).toEqual([false, false, false]);
  });

  it('always dims an `alwaysDimmed` column, even with nobody chosen', () => {
    const model = faceRowModel({
      steps: line(3), start: 0, chosen: [false, false, false], alwaysDimmed: [false, false, true],
    });
    expect(model.columns.map((c) => c.dimmed)).toEqual([false, false, true]);
  });
});

describe('the caption', () => {
  it('names captionPerson when given, and null means nobody', () => {
    const other = person('far');
    expect(faceRowModel({ steps: line(3), start: 0, captionPerson: other }).captionPerson).toBe(other);
    expect(faceRowModel({
      steps: line(3), start: 0, chosen: [true, false, false], captionPerson: null,
    }).captionPerson).toBeNull();
  });

  it('else names the first chosen person, else the first on the row', () => {
    expect(faceRowModel({ steps: line(3), start: 0, chosen: [false, false, true] }).captionPerson.personId)
      .toBe('p3');
    expect(faceRowModel({ steps: line(3), start: 0 }).captionPerson.personId).toBe('p1');
  });
});

describe('the joining line', () => {
  it('runs from the first to the last real face centre', () => {
    expect(faceRowModel({ steps: line(3), start: 0 }).line).toEqual({ left: 0.5 / 3, right: 0.5 / 3 });
    expect(faceRowModel({ steps: line(2), start: 0 }).line).toEqual({ left: 0.5 / 3, right: 1.5 / 3 });
  });
});

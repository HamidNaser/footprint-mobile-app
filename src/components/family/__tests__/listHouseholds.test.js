/**
 * 078 final review (P3, FR-005, FR-008, FR-014): the List's colours.
 *
 * The phone's List has always listed every unit `toListData` builds, a person on their own
 * included (release/1.0 did too; FR-015 keeps who is shown and their order). Only couples and
 * parents -- a unit with a partner or children, the web's "real family" -- are households and take
 * household colours, numbered among themselves in list order, so the same couples get the same
 * colours as on the web's List (which lists exactly those). A person on their own takes no
 * household colour: a plain card from the look's own panel and line colours.
 */
import { listHouseholdsOf, householdsOf } from '../households';
import { householdColour, householdTint } from '../../../theme/householdColours';
import { white, dark } from '../../../theme/palettes';

const one = (id, extra = {}) => ({ id, name: `${id} Hassan`, spouse: null, children: [], ...extra });
const couple = (id, extra = {}) => ({ id, name: `${id} Hassan`, spouse: { id: `${id}-p`, name: 'P' }, children: [], ...extra });

describe('listHouseholdsOf', () => {
  for (const [lookName, p] of [['white', white], ['dark', dark]]) {
    it(`${lookName}: numbers only couples and parents, in list order, so the first couple has the first colour`, () => {
      const families = [
        one('kareem'), one('hana'),
        couple('omar'),
        one('samir'),
        one('widow', { children: [{ id: 'c1', name: 'C' }] }),
        couple('yusuf'),
      ];
      const got = listHouseholdsOf(families, p);
      expect(got).toHaveLength(families.length);
      expect(got.map((h) => h.key)).toEqual(families.map((f) => f.id));
      // the households, exactly as the web numbers its List (couples and parents only)
      const real = householdsOf([families[2], families[4], families[5]], p);
      expect(got[2]).toEqual(real[0]);
      expect(got[4]).toEqual(real[1]);
      expect(got[5]).toEqual(real[2]);
      expect(got[2].colour).toBe(householdColour(p.primary, 0, p.surface));
      expect(got[2].tint).toBe(householdTint(got[2].colour, p.surface));
    });

    it(`${lookName}: a person on their own takes no household colour -- the look's panel and line`, () => {
      const got = listHouseholdsOf([one('kareem'), couple('omar')], p);
      const single = got[0];
      expect(single.index).toBeNull();
      expect(single.tint).toBe(p.surface);
      expect(single.colour).toBe(p.lineGrey);
      expect(single.writing).toBe(p.text);
      expect(single.selected.backgroundColor).toBeTruthy();
      expect(single.selected.borderColor).toBeTruthy();
    });
  }

  it('is empty for nothing', () => {
    expect(listHouseholdsOf(undefined, white)).toEqual([]);
  });
});

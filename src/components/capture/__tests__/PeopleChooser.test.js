/**
 * 058 T010 -- `PeopleChooser`, the "Specific people" list inside the save sheet.
 *
 * Pinned down here (FR-003, FR-004, US2 acceptance 1 and 4, the "no connections" edge):
 *   - the connections by name, a search box, nobody ticked, Save unavailable;
 *   - ticks are kept while the search filters the list;
 *   - Save hands up exactly the ticked ids; Back hands up nothing and saves nothing;
 *   - an empty list says there is nobody to pick yet; loading and failure say so too, and in
 *     neither can anything be saved.
 *
 * 068 T033 (RED only -- `PeopleChooser.js` is not touched by this task; Task 34 implements it):
 * optional Favorites/Family/Friends chips, additive and backward-compatible, for the phone's
 * Share-photos step 2 (FR-005) as well as the existing "Specific people" flow above. Designed
 * to match the interaction semantics the web already established in `ShareRecipientList.jsx`
 * (068 T017): chips are OR'd together, and the chip group is AND'd with the name search.
 *
 * The extension, for Task 34 to build against:
 *   - `people` entries gain two OPTIONAL fields: `kind: 'family'|'friend'` and
 *     `favourite: boolean`. Neither is read unless `showChips` is on, so a caller passing plain
 *     `{userId, name}` (every caller today) is unaffected.
 *   - a new OPTIONAL prop, `showChips` (default `false`), turns the chip row on. Chips never
 *     render when it is false or omitted -- "without the chips the chooser behaves as today" is
 *     this prop's default, not a inference from the data shape, so a caller that happens to pass
 *     `kind`/`favourite` without opting in still sees no chips.
 *   - when `showChips` is true, three chips render above the search bar: `people-chip-favorites`
 *     ("Favorites"), `people-chip-family` ("Family"), `people-chip-friends` ("Friends") --
 *     `accessibilityRole="button"`, `accessibilityState={{ selected }}`. Tapping toggles
 *     membership in the active set; any number can be active at once.
 *   - matching: favorites <-> `person.favourite === true`; family <-> `person.kind === 'family'`;
 *     friends <-> `person.kind === 'friend'`. A person shows when (no chip is active, or they
 *     match at least one active chip) AND (the search box is empty, or their name matches it) --
 *     the same OR-within-chips, AND-with-search the web uses.
 *   - ticks, Save and Back are unchanged: ticks survive chips filtering the row out, exactly as
 *     they already survive search filtering it out.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';

import PeopleChooser, { PEOPLE_LINES } from '../PeopleChooser';

global.IS_REACT_ACT_ENVIRONMENT = true;

const PEOPLE = [
  { userId: 'u-lina', name: 'Lina' },
  { userId: 'u-omar', name: 'Omar Naser' },
  { userId: 'u-sami', name: 'Sami Haddad' },
];

// 068 T033: carries `kind`/`favourite` so the chips have something to narrow. Lina is both
// family and a favourite; Omar is a friend and not a favourite; Sami is family and not a
// favourite; Rana is a friend and a favourite -- between them every chip combination is exercised.
const PEOPLE_WITH_CHIPS = [
  { userId: 'u-lina', name: 'Lina', kind: 'family', favourite: true },
  { userId: 'u-omar', name: 'Omar Naser', kind: 'friend', favourite: false },
  { userId: 'u-sami', name: 'Sami Haddad', kind: 'family', favourite: false },
  { userId: 'u-rana', name: 'Rana Haddad', kind: 'friend', favourite: true },
];

let trees = [];
let onSave;
let onBack;

const render = async (props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <PeopleChooser status="ready" people={PEOPLE} onSave={onSave} onBack={onBack} {...props} />,
    );
  });
  trees.push(tree);
  return tree;
};

const byId = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID);
const has = (tree, testID) => byId(tree, testID).length > 0;
const pressable = (tree, testID) =>
  byId(tree, testID).find((n) => typeof n.props?.onPress === 'function');

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};

const search = async (tree, text) => {
  const input = tree.root.findByType(TextInput);
  await act(async () => {
    input.props.onChangeText(text);
  });
};

const rowIds = (tree) =>
  tree.root
    .findAll(
      (n) =>
        typeof n.props?.testID === 'string' &&
        n.props.testID.startsWith('people-row-') &&
        typeof n.props?.onPress === 'function',
    )
    .map((n) => n.props.testID)
    .filter((id, i, all) => all.indexOf(id) === i);

const isTicked = (tree, userId) => pressable(tree, `people-row-${userId}`).props.accessibilityState.checked;

// 068 T033: the chip row, when `showChips` is on.
const chipPressable = (tree, key) => pressable(tree, `people-chip-${key}`);
const chipActive = (tree, key) => {
  const chip = chipPressable(tree, key);
  return Boolean(chip?.props?.accessibilityState?.selected);
};
const tapChip = async (tree, key) => tap(tree, `people-chip-${key}`);

const saveDisabled = (tree) => {
  const save = byId(tree, 'people-save').find((n) => n.props?.accessibilityState);
  return Boolean(save.props.disabled);
};

const textOf = (tree) =>
  tree.root
    .findAll((n) => typeof n.props?.children === 'string')
    .map((n) => n.props.children)
    .join(' ');

beforeEach(() => {
  onSave = jest.fn();
  onBack = jest.fn();
});

afterEach(() => {
  trees.forEach((t) => act(() => t.unmount()));
  trees = [];
});

describe('PeopleChooser', () => {
  it('shows the connections by name, a search box, nobody ticked and Save unavailable', async () => {
    const tree = await render();
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-omar', 'people-row-u-sami']);
    expect(textOf(tree)).toContain('Sami Haddad');
    expect(tree.root.findAllByType(TextInput)).toHaveLength(1);
    PEOPLE.forEach((p) => expect(isTicked(tree, p.userId)).toBe(false));
    expect(saveDisabled(tree)).toBe(true);
  });

  it('pressing a disabled Save saves nothing', async () => {
    const tree = await render();
    await act(async () => {
      pressable(tree, 'people-save').props.onPress();
    });
    expect(onSave).not.toHaveBeenCalled();
  });

  it('ticks two names and Save hands up exactly those ids (four taps, SC-002)', async () => {
    const tree = await render();
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-row-u-lina');
    expect(isTicked(tree, 'u-sami')).toBe(true);
    expect(isTicked(tree, 'u-lina')).toBe(true);
    expect(saveDisabled(tree)).toBe(false);
    await tap(tree, 'people-save');
    expect(onSave).toHaveBeenCalledTimes(1);
    expect([...onSave.mock.calls[0][0]].sort()).toEqual(['u-lina', 'u-sami']);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('a second tap unticks, and with none ticked Save is unavailable again', async () => {
    const tree = await render();
    await tap(tree, 'people-row-u-omar');
    await tap(tree, 'people-row-u-omar');
    expect(isTicked(tree, 'u-omar')).toBe(false);
    expect(saveDisabled(tree)).toBe(true);
  });

  it('search filters by name, ignoring case', async () => {
    const tree = await render();
    await search(tree, 'sA');
    expect(rowIds(tree)).toEqual(['people-row-u-sami']);
    await search(tree, '');
    expect(rowIds(tree)).toHaveLength(3);
  });

  it('keeps ticks while the search filters, and Save includes people filtered out', async () => {
    const tree = await render();
    await tap(tree, 'people-row-u-lina');
    await search(tree, 'sami');
    expect(rowIds(tree)).toEqual(['people-row-u-sami']);
    expect(saveDisabled(tree)).toBe(false);
    await tap(tree, 'people-row-u-sami');
    await search(tree, '');
    expect(isTicked(tree, 'u-lina')).toBe(true);
    expect(isTicked(tree, 'u-sami')).toBe(true);
    await tap(tree, 'people-save');
    expect([...onSave.mock.calls[0][0]].sort()).toEqual(['u-lina', 'u-sami']);
  });

  it('says so when the search matches nobody', async () => {
    const tree = await render();
    await search(tree, 'zzz');
    expect(rowIds(tree)).toEqual([]);
    expect(has(tree, 'people-no-match')).toBe(true);
  });

  it('Back calls onBack and saves nothing, even with people ticked', async () => {
    const tree = await render();
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-back');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('says there is nobody to pick yet when the list is empty, with no search and Save unavailable', async () => {
    const tree = await render({ people: [] });
    expect(has(tree, 'people-none')).toBe(true);
    expect(textOf(tree)).toContain(PEOPLE_LINES.none);
    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
    expect(saveDisabled(tree)).toBe(true);
    await tap(tree, 'people-back');
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('while loading shows a waiting line and nothing to tick', async () => {
    const tree = await render({ status: 'loading', people: [] });
    expect(has(tree, 'people-loading')).toBe(true);
    expect(has(tree, 'people-none')).toBe(false);
    expect(rowIds(tree)).toEqual([]);
    expect(saveDisabled(tree)).toBe(true);
  });

  it('when the read failed says so -- not "nobody to pick" -- and nothing can be saved', async () => {
    const tree = await render({ status: 'failed', people: [] });
    expect(has(tree, 'people-failed')).toBe(true);
    expect(has(tree, 'people-none')).toBe(false);
    expect(textOf(tree)).toContain(PEOPLE_LINES.failed);
    expect(saveDisabled(tree)).toBe(true);
  });

  it('never saves an id that is no longer in the list it was given', async () => {
    const tree = await render();
    await tap(tree, 'people-row-u-omar');
    await tap(tree, 'people-row-u-lina');
    await act(async () => {
      tree.update(
        <PeopleChooser
          status="ready"
          people={PEOPLE.filter((p) => p.userId !== 'u-omar')}
          onSave={onSave}
          onBack={onBack}
        />,
      );
    });
    await tap(tree, 'people-save');
    expect(onSave.mock.calls[0][0]).toEqual(['u-lina']);
  });
});

describe('PeopleChooser -- optional Favorites/Family/Friends chips (068 T033)', () => {
  it('without showChips, renders no chips and behaves exactly as today, even with plain people', async () => {
    const tree = await render();
    expect(has(tree, 'people-chip-favorites')).toBe(false);
    expect(has(tree, 'people-chip-family')).toBe(false);
    expect(has(tree, 'people-chip-friends')).toBe(false);
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-omar', 'people-row-u-sami']);
  });

  it('people carrying kind/favourite but showChips not passed still renders no chips', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS });
    expect(has(tree, 'people-chip-favorites')).toBe(false);
    expect(has(tree, 'people-chip-family')).toBe(false);
    expect(has(tree, 'people-chip-friends')).toBe(false);
    expect(rowIds(tree)).toEqual(
      PEOPLE_WITH_CHIPS.map((p) => `people-row-${p.userId}`),
    );
  });

  it('showChips renders the three chips, all inactive, and nobody hidden with none active', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    expect(has(tree, 'people-chip-favorites')).toBe(true);
    expect(has(tree, 'people-chip-family')).toBe(true);
    expect(has(tree, 'people-chip-friends')).toBe(true);
    expect(textOf(tree)).toContain('Favorites');
    expect(textOf(tree)).toContain('Family');
    expect(textOf(tree)).toContain('Friends');
    expect(chipActive(tree, 'favorites')).toBe(false);
    expect(chipActive(tree, 'family')).toBe(false);
    expect(chipActive(tree, 'friends')).toBe(false);
    expect(rowIds(tree)).toHaveLength(4);
  });

  it('Family narrows the list to kind "family" only', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'family');
    expect(chipActive(tree, 'family')).toBe(true);
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-sami']);
  });

  it('Friends narrows the list to kind "friend" only', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'friends');
    expect(rowIds(tree)).toEqual(['people-row-u-omar', 'people-row-u-rana']);
  });

  it('Favorites narrows the list to favourite people only', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'favorites');
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-rana']);
  });

  it('active chips combine as OR: Family and Favorites together show either match', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'family'); // lina, sami
    await tapChip(tree, 'favorites'); // lina, rana
    // union, in list order -- omar (friend, not a favourite) is the only one left out.
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-sami', 'people-row-u-rana']);
  });

  it('tapping an active chip again turns it off and restores who it had hidden', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'family');
    expect(rowIds(tree)).toHaveLength(2);
    await tapChip(tree, 'family');
    expect(chipActive(tree, 'family')).toBe(false);
    expect(rowIds(tree)).toHaveLength(4);
  });

  it('a chip is AND-ed with the search: a search inside the active chip narrows further', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'family'); // lina, sami
    await search(tree, 'sami');
    expect(rowIds(tree)).toEqual(['people-row-u-sami']);
  });

  it('a chip is AND-ed with the search: a search for someone outside the active chip finds nobody', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tapChip(tree, 'family'); // lina, sami -- omar is a friend, not family
    await search(tree, 'omar');
    expect(rowIds(tree)).toEqual([]);
    expect(has(tree, 'people-no-match')).toBe(true);
  });

  it('ticks survive a chip hiding the row and are still there once the chip is cleared', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tap(tree, 'people-row-u-omar'); // omar is a friend, not family
    await tapChip(tree, 'family'); // hides omar
    expect(rowIds(tree)).toEqual(['people-row-u-lina', 'people-row-u-sami']);
    await tapChip(tree, 'family'); // show everyone again
    expect(isTicked(tree, 'u-omar')).toBe(true);
  });

  it('Save still hands up exactly the ticked ids, including ones a chip is currently hiding', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    await tap(tree, 'people-row-u-omar');
    await tapChip(tree, 'family'); // hides omar, who stays ticked
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-save');
    expect([...onSave.mock.calls[0][0]].sort()).toEqual(['u-omar', 'u-sami']);
  });
});

/**
 * 068 T036 fix round 1 (Important 1, spec.md FR-003): `lines`, a fifth optional prop on the same
 * additive pattern as `showChips`/`title`/`searchPlaceholder`/`saveLabel`/`showChosenCount` --
 * a PARTIAL override of the body wording, merged over `PEOPLE_LINES`.
 *
 * The four props added in T035's fix round covered only the happy path, so this component's own
 * 058-era sentences still stood on the error paths of a flow they do not belong to: "Nothing was
 * **saved**" inside 068's Share photos, where nothing is ever saved, only shared. Pinned here so
 * the default (every caller but that one) cannot drift, and so a caller overriding one line never
 * loses the others.
 */
/**
 * Whole-branch review fix (Important 2) -- the Family/Friend label under each row's name,
 * matching the web's `ShareRecipientList.jsx` (`person.label`) and the prototype. Gated on the
 * same `showChips` opt-in the chips themselves already use, so every caller that does not opt in
 * (`SaveAudienceSheet`) is unaffected even if its people happened to carry `kind`.
 */
describe('PeopleChooser -- Family/Friend label under the name (whole-branch review Important 2)', () => {
  const textWithin = (node) =>
    node
      .findAll((n) => typeof n.props?.children === 'string')
      .map((n) => n.props.children)
      .join(' ');

  it('shows the Family/Friend label under the name when showChips is on and kind is present', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS, showChips: true });
    expect(textWithin(pressable(tree, 'people-row-u-lina'))).toContain('Family'); // kind: family
    expect(textWithin(pressable(tree, 'people-row-u-omar'))).toContain('Friend'); // kind: friend
    expect(has(tree, 'people-row-u-lina-label')).toBe(true);
  });

  it('shows no label when showChips is off, even though kind is present (additive/backward compatible)', async () => {
    const tree = await render({ people: PEOPLE_WITH_CHIPS });
    expect(has(tree, 'people-row-u-lina-label')).toBe(false);
    expect(has(tree, 'people-row-u-omar-label')).toBe(false);
  });

  it('shows no label when kind is absent, even with showChips on (existing "Specific people" callers)', async () => {
    const tree = await render({ people: PEOPLE, showChips: true });
    expect(has(tree, 'people-row-u-lina-label')).toBe(false);
  });
});

/**
 * Whole-branch review fix (Important 3) -- Back moves from the top of the list to the footer,
 * alongside Save, matching the web and the prototype. Driven by `backPosition`, default
 * `'footer'`; `'top'` is kept for a caller that still needs the pre-fix placement.
 */
describe('PeopleChooser -- Back control position (whole-branch review Important 3)', () => {
  it('renders Back in the footer, alongside Save, by default', async () => {
    const tree = await render();
    const back = pressable(tree, 'people-back');
    const saveBtn = pressable(tree, 'people-save');
    expect(back.parent).toBe(saveBtn.parent);
  });

  it('backPosition="top" renders Back above the title instead, not alongside Save', async () => {
    const tree = await render({ backPosition: 'top' });
    const back = pressable(tree, 'people-back');
    const saveBtn = pressable(tree, 'people-save');
    expect(back.parent).not.toBe(saveBtn.parent);
  });

  it('Back still calls onBack and saves nothing, regardless of position', async () => {
    const tree = await render({ backPosition: 'top' });
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-back');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('PeopleChooser -- optional body wording (068 T036)', () => {
  it('without lines, says exactly what it says today in every body state', async () => {
    const failed = await render({ status: 'failed', people: [] });
    expect(textOf(failed)).toContain(PEOPLE_LINES.failed);

    const none = await render({ people: [] });
    expect(textOf(none)).toContain(PEOPLE_LINES.none);

    const loading = await render({ status: 'loading', people: [] });
    expect(textOf(loading)).toContain(PEOPLE_LINES.loading);

    const noMatch = await render();
    await search(noMatch, 'zzz-nobody-matches');
    expect(textOf(noMatch)).toContain(PEOPLE_LINES.noMatch);
  });

  it('a caller\'s own lines replace the defaults, in each body state', async () => {
    const lines = {
      loading: 'Getting them…',
      none: 'There is nobody to share with yet.',
      failed: 'Your people could not be loaded. Nothing was shared.',
      noMatch: 'Nobody of that name.',
    };

    const failed = await render({ status: 'failed', people: [], lines });
    expect(textOf(failed)).toContain(lines.failed);
    expect(textOf(failed)).not.toContain('Nothing was saved');

    const none = await render({ people: [], lines });
    expect(textOf(none)).toContain(lines.none);
    expect(textOf(none)).not.toContain(PEOPLE_LINES.none);

    const loading = await render({ status: 'loading', people: [], lines });
    expect(textOf(loading)).toContain(lines.loading);

    const noMatch = await render({ lines });
    await search(noMatch, 'zzz-nobody-matches');
    expect(textOf(noMatch)).toContain(lines.noMatch);
  });

  it('a partial override keeps this component\'s own wording for every key left out', async () => {
    const tree = await render({ status: 'failed', people: [], lines: { none: 'Nobody yet.' } });
    expect(textOf(tree)).toContain(PEOPLE_LINES.failed);
  });
});

describe('PeopleChooser -- locked people (071 T012, FR-016)', () => {
  it('shows a locked person ticked, and tapping them does nothing', async () => {
    const tree = await render({ lockedIds: ['u-omar'] });

    expect(isTicked(tree, 'u-omar')).toBe(true);
    expect(isTicked(tree, 'u-lina')).toBe(false);
    expect(pressable(tree, 'people-row-u-omar').props.accessibilityState.disabled).toBe(true);
    expect(pressable(tree, 'people-row-u-lina').props.accessibilityState.disabled).toBeUndefined();
    await tap(tree, 'people-row-u-omar');
    expect(isTicked(tree, 'u-omar')).toBe(true);
  });

  it('hands up the locked person with whoever else is ticked, in the list order', async () => {
    const tree = await render({ lockedIds: ['u-omar'] });

    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-save');

    expect(onSave).toHaveBeenCalledWith(['u-omar', 'u-sami']);
  });

  it('can save with only the locked person, who is already ticked', async () => {
    const tree = await render({ lockedIds: ['u-omar'] });

    expect(saveDisabled(tree)).toBe(false);
    await tap(tree, 'people-save');
    expect(onSave).toHaveBeenCalledWith(['u-omar']);
  });

  it('still hands up a locked id that is not among the listed people, once', async () => {
    const tree = await render({ lockedIds: ['u-yusuf', 'u-lina'] });

    await tap(tree, 'people-row-u-lina'); // locked: no-op
    await tap(tree, 'people-save');

    expect(onSave).toHaveBeenCalledWith(['u-lina', 'u-yusuf']);
  });

  it('keeps a locked person ticked while the search hides them', async () => {
    const tree = await render({ lockedIds: ['u-omar'] });

    await search(tree, 'sami');
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-save');

    expect(onSave).toHaveBeenCalledWith(['u-omar', 'u-sami']);
  });

  it('without lockedIds nothing is ticked and Save is unavailable, as before', async () => {
    const tree = await render();

    expect(PEOPLE.some((p) => isTicked(tree, p.userId))).toBe(false);
    expect(saveDisabled(tree)).toBe(true);
  });
});

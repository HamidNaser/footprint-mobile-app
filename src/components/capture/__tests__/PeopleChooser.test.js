/**
 * 058 T010 -- `PeopleChooser`, the "Specific people" list inside the save sheet.
 *
 * Pinned down here (FR-003, FR-004, US2 acceptance 1 and 4, the "no connections" edge):
 *   - the connections by name, a search box, nobody ticked, Save unavailable;
 *   - ticks are kept while the search filters the list;
 *   - Save hands up exactly the ticked ids; Back hands up nothing and saves nothing;
 *   - an empty list says there is nobody to pick yet; loading and failure say so too, and in
 *     neither can anything be saved.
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

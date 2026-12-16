/**
 * 059 T022: the pieces no move list named.
 *
 * `capture/PeopleChooser` (058) was on release/1.0 but missing from the T002 baseline list, so no
 * group moved it: it drew the White sheet's colours on Dark. It is drawn here on White and Dark
 * the way the save sheet shows it (on the sheet's `surface`), in every state.
 * `PieceList`'s kind label for a piece of no known kind had no colour (platform black).
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));

import React from 'react';
import { View } from 'react-native';
import { act } from 'react-test-renderer';
import {
  renderLook, unmountAll, scan, unreadable, whiteLeft, faintFills, faintPlaceholders, norm,
} from '../testing/lookKit';
import { palettes } from '../palettes';
import { useLook } from '../LookProvider';
import PeopleChooser from '../../components/capture/PeopleChooser';
import PieceList from '../../components/capture/PieceList';

afterEach(unmountAll);

const noop = () => {};
const PEOPLE = [{ userId: 'u-lina', name: 'Lina' }, { userId: 'u-omar', name: 'Omar Naser' }];

/** The chooser sits inside SaveAudienceSheet's panel, which is `surface`. */
const OnSheet = ({ children }) => {
  const { palette } = useLook();
  return <View style={{ backgroundColor: palette.surface }}>{children}</View>;
};

const CASES = {
  loading: () => <PeopleChooser status="loading" onSave={noop} onBack={noop} />,
  failed: () => <PeopleChooser status="failed" onSave={noop} onBack={noop} />,
  none: () => <PeopleChooser status="ready" people={[]} onSave={noop} onBack={noop} />,
  ready: () => <PeopleChooser status="ready" people={PEOPLE} onSave={noop} onBack={noop} />,
};

const draw = (name, look) => renderLook(<OnSheet>{CASES[name]()}</OnSheet>, look);

describe.each(Object.keys(CASES))('PeopleChooser (%s)', (name) => {
  it('on Dark: readable, no White-only surface, no faint fill or placeholder', async () => {
    const found = scan(await draw(name, 'dark'));
    expect(found.texts.length).toBeGreaterThan(0);
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
    // A row is `card` on the sheet's `surface`: white on white with a border on White today, so on
    // Dark it is the same near-identical fill with its `line` border (as SaveAudienceSheet's rows).
    expect(faintFills(found, 1.15, [norm(palettes.dark.card)])).toEqual([]);
  });

  it('on White: draws only White palette values', async () => {
    const found = scan(await draw(name, 'white'), 'white');
    const white = new Set(Object.values(palettes.white).map(norm));
    [...found.texts.map((t) => t.colour), ...found.icons.map((i) => i.colour), ...found.backgrounds]
      .filter((c) => c != null)
      .forEach((c) => expect(white.has(norm(c))).toBe(true));
  });
});

describe('PeopleChooser keeps today\'s White and turns on Dark', () => {
  const ticked = async (look) => {
    const tree = await draw('ready', look);
    const row = tree.root.find((n) => n.props.testID === 'people-row-u-lina' && typeof n.props.onPress === 'function');
    await act(async () => { row.props.onPress(); });
    return tree;
  };
  const bgOf = (tree, testID) => {
    const node = tree.root.findAll((n) => n.props.testID === testID && n.props.style).pop();
    const flat = [].concat(node.props.style).flat(Infinity).filter(Boolean).reduce((a, s) => ({ ...a, ...s }), {});
    return norm(flat.backgroundColor);
  };

  it.each([
    ['white', { row: '#f2f7ff', save: '#2b7de9' }],
    ['dark', { row: norm(palettes.dark.selectedTint), save: norm(palettes.dark.brandFill) }],
  ])('on %s the ticked row and Save are filled with today\'s colours or their Dark roles', async (look, want) => {
    const tree = await ticked(look);
    expect(bgOf(tree, 'people-row-u-lina')).toBe(want.row);
    expect(bgOf(tree, 'people-save')).toBe(want.save);
  });

  it('the search field types in the look\'s text colour with a readable placeholder', async () => {
    const tree = await draw('ready', 'dark');
    const input = tree.root.find((n) => n.props.testID === 'people-search' && n.props.placeholderTextColor !== undefined);
    expect(norm(input.props.placeholderTextColor)).toBe(norm(palettes.dark.textMuted));
    const flat = [].concat(input.props.style).flat(Infinity).filter(Boolean).reduce((a, s) => ({ ...a, ...s }), {});
    expect(norm(flat.color)).toBe(norm(palettes.dark.textLabel));
  });
});

describe('PieceList: a piece of no known kind', () => {
  it.each([['white', '#000000'], ['dark', palettes.dark.textStrong]])('is labelled in the look\'s text colour on %s', async (look, want) => {
    const piece = { localId: 'p1', kind: 'mystery', capturedAt: '2026-11-08T10:00:00Z' };
    const tree = await renderLook(<PieceList pieces={[piece]} readOnly />, look);
    const label = tree.root.find((n) => n.props.testID === 'piece-kind-0' && n.props.style !== undefined);
    const flat = [].concat(label.props.style).flat(Infinity).filter(Boolean).reduce((a, s) => ({ ...a, ...s }), {});
    expect(norm(flat.color)).toBe(norm(want));
  });
});

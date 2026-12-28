/**
 * 086 T013 (FR-015, FR-040, FR-044): the Filter bottom panel.
 *
 * A `Modal` (transparent, Android Back through `onRequestClose`) over a dim in `palette.overlayLight`;
 * a page-coloured panel with 18px top corners, a 38×4 grey grab bar, the title "Show memories from"
 * (13 semibold) and the rows Everyone, Family, Friends, Favorites (✓ on the current one) and
 * "Choose people ›" with "N chosen" when any. Each row: a 17px line icon, a 13.5px label, padding
 * 11 / 6 and a 1px line above it. Picking one of the four calls `onPick(option)`; the dim and Back
 * call `onClose`; Choose people calls `onChoosePeople`.
 */
import React from 'react';
import { Modal, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
// T015: the slide-out tests draw Choose people inside; its reads never answer here.
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../../services/HomeService', () => ({ getConnections: () => new Promise(() => {}) }));
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const Icon = ({ name, color }) => ReactLib.createElement(T, { style: { color } }, name ?? '');
  return { Ionicons: Icon };
});

const { FilterSheet } = require('../FilterSheet');
const { palettes } = require('../../../theme/palettes');
const { screenStyleColours } = require('../../../theme/screenStyleColours');

global.IS_REACT_ACT_ENVIRONMENT = true;

const colours = screenStyleColours('white', '#0066ad');
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));

let tree;
const props = (over = {}) => ({
  visible: true,
  option: 'everyone',
  chosenCount: 0,
  onPick: jest.fn(),
  onClose: jest.fn(),
  onChoosePeople: jest.fn(),
  ...over,
});
const mount = async (p) => {
  await act(async () => { tree = renderer.create(<FilterSheet {...p} />); });
  return p;
};
const host = (id) => tree.root.find((n) => n.props.testID === id && typeof n.type === 'string');
const all = (id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const pressable = (id) => tree.root.find((n) => n.props.testID === id && typeof n.type !== 'string' && n.props.onPress);
const press = async (id) => { await act(async () => { pressable(id).props.onPress(); }); };
const texts = () => tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the panel (FR-015, FR-040)', () => {
  it('is a transparent Modal shown while visible', async () => {
    await mount(props());
    const modal = tree.root.findByType(Modal);
    expect(modal.props.visible).toBe(true);
    expect(modal.props.transparent).toBe(true);
    expect(typeof modal.props.onRequestClose).toBe('function');
  });

  it('is not shown when not visible', async () => {
    await mount(props({ visible: false }));
    expect(tree.root.findByType(Modal).props.visible).toBe(false);
  });

  it('dims the screen in palette.overlayLight', async () => {
    await mount(props());
    expect(flat(host('filter-sheet-dim').props.style).backgroundColor).toBe(palettes.white.overlayLight);
  });

  it('the panel: page colour, 18px top corners, 38×4 grey grab bar', async () => {
    await mount(props());
    const panel = flat(host('filter-sheet').props.style);
    expect(panel.backgroundColor).toBe(colours.page);
    expect(panel.borderTopLeftRadius).toBe(18);
    expect(panel.borderTopRightRadius).toBe(18);
    const bar = flat(host('filter-sheet-grab').props.style);
    expect(bar.width).toBe(38);
    expect(bar.height).toBe(4);
    expect(bar.backgroundColor).toBe(palettes.white.sheetHandle);
  });

  it('title "Show memories from", 13px semibold', async () => {
    await mount(props());
    const title = host('filter-sheet-title');
    expect(title.props.children).toBe('Show memories from');
    const style = flat(title.props.style);
    expect(style.fontSize).toBe(13);
    expect(style.fontWeight).toBe('600');
    expect(style.color).toBe(colours.panel.text);
  });

  it('rows in order: Everyone, Family, Friends, Favorites, Choose people ›', async () => {
    await mount(props());
    const labels = ['everyone', 'family', 'friends', 'favorites', 'people']
      .map((id) => host(`filter-row-label-${id}`).props.children);
    expect(labels).toEqual(['Everyone', 'Family', 'Friends', 'Favorites', 'Choose people']);
    expect(texts()).toContain('›');
  });

  it('each row: 13.5px label, 11 / 6 padding, a 1px line above, a 17px line icon', async () => {
    await mount(props());
    ['everyone', 'family', 'friends', 'favorites', 'people'].forEach((id) => {
      const row = flat(host(`filter-row-${id}`).props.style);
      expect(row.paddingVertical).toBe(11);
      expect(row.paddingHorizontal).toBe(6);
      expect(row.borderTopWidth).toBe(1);
      expect(row.borderTopColor).toBe(colours.panel.line);
      const label = flat(host(`filter-row-label-${id}`).props.style);
      expect(label.fontSize).toBe(13.5);
      expect(label.color).toBe(colours.panel.text);
      const icon = host(`filter-row-icon-${id}`);
      const svg = icon.findAll((n) => n.props.width === 17 && n.props.height === 17);
      expect(svg.length).toBeGreaterThan(0);
    });
  });

  it.each(['everyone', 'family', 'friends', 'favorites'])('✓ only on the current option (%s)', async (option) => {
    await mount(props({ option }));
    ['everyone', 'family', 'friends', 'favorites'].forEach((id) => {
      expect(all(`filter-row-check-${id}`)).toHaveLength(id === option ? 1 : 0);
    });
    expect(host(`filter-row-check-${option}`).props.children).toBe('✓');
    expect(pressable(`filter-row-${option}`).props.accessibilityState).toEqual({ selected: true });
  });

  it('Choose people shows "N chosen" when any, nothing when none', async () => {
    await mount(props({ chosenCount: 0 }));
    expect(all('filter-row-chosen')).toHaveLength(0);
    act(() => tree.unmount());
    await mount(props({ chosenCount: 3 }));
    expect(host('filter-row-chosen').props.children).toBe('3 chosen');
  });

  it('every row is a button with an accessible name and a 44+ touch area (FR-044)', async () => {
    await mount(props({ chosenCount: 2 }));
    ['everyone', 'family', 'friends', 'favorites', 'people'].forEach((id) => {
      const p = pressable(`filter-row-${id}`);
      expect(p.props.accessibilityRole).toBe('button');
      expect(p.props.accessibilityLabel).toBeTruthy();
      expect(flat(p.props.style).minHeight).toBeGreaterThanOrEqual(44);
    });
    expect(pressable('filter-row-people').props.accessibilityLabel).toBe('Choose people, 2 chosen');
    expect(pressable('filter-sheet-dim').props.accessibilityLabel).toBeTruthy();
  });
});

describe('what tapping does (FR-015)', () => {
  it.each(['everyone', 'family', 'friends', 'favorites'])('picking %s calls onPick with it', async (option) => {
    const p = await mount(props({ option: option === 'everyone' ? 'family' : 'everyone' }));
    await press(`filter-row-${option}`);
    expect(p.onPick).toHaveBeenCalledWith(option);
    expect(p.onClose).not.toHaveBeenCalled();
  });

  it('tapping the dim closes without a pick', async () => {
    const p = await mount(props());
    await press('filter-sheet-dim');
    expect(p.onClose).toHaveBeenCalledTimes(1);
    expect(p.onPick).not.toHaveBeenCalled();
  });

  it('Android Back closes without a pick', async () => {
    const p = await mount(props());
    act(() => { tree.root.findByType(Modal).props.onRequestClose(); });
    expect(p.onClose).toHaveBeenCalledTimes(1);
    expect(p.onPick).not.toHaveBeenCalled();
  });

  it('Choose people calls onChoosePeople, no pick, no close', async () => {
    const p = await mount(props());
    await press('filter-row-people');
    expect(p.onChoosePeople).toHaveBeenCalledTimes(1);
    expect(p.onPick).not.toHaveBeenCalled();
    expect(p.onClose).not.toHaveBeenCalled();
  });
});

describe('sliding out after Choose people (T015 carried fix)', () => {
  // The real Modal keeps drawing its content while it slides out; the test Modal draws nothing once
  // hidden, so here it always draws its children, as the phone does during the slide.
  const { View } = require('react-native');
  let renderSpy;
  beforeEach(() => {
    renderSpy = jest.spyOn(Modal.prototype, 'render').mockImplementation(function drawAlways() {
      return React.createElement(View, { testID: 'modal-probe' }, this.props.children);
    });
  });
  afterEach(() => { renderSpy.mockRestore(); });

  const tallProps = (over = {}) => props({ choosing: true, chosen: [], onBack: jest.fn(), onApplyChosen: jest.fn(), ...over });

  it('closing from Choose people keeps the tall content while hidden, not the short options', async () => {
    const p = tallProps();
    await mount(p);
    expect(all('filter-row-everyone')).toHaveLength(0);
    const tallHeight = flat(host('filter-sheet').props.style).height;
    expect(tallHeight).toBeGreaterThan(0);
    // The screen closes: visible false and, as panel is 'closed', choosing false too.
    await act(async () => { tree.update(<FilterSheet {...p} visible={false} choosing={false} />); });
    expect(all('filter-row-everyone')).toHaveLength(0);
    expect(flat(host('filter-sheet').props.style).height).toBe(tallHeight);
  });

  it('opening again shows the options (short), as the screen asks', async () => {
    const p = tallProps();
    await mount(p);
    await act(async () => { tree.update(<FilterSheet {...p} visible={false} choosing={false} />); });
    await act(async () => { tree.update(<FilterSheet {...p} visible choosing={false} />); });
    expect(all('filter-row-everyone')).toHaveLength(1);
    expect(flat(host('filter-sheet').props.style).height).toBeUndefined();
  });

  it('closing from the options stays short while hidden', async () => {
    const p = props({ choosing: false });
    await mount(p);
    await act(async () => { tree.update(<FilterSheet {...p} visible={false} />); });
    expect(all('filter-row-everyone')).toHaveLength(1);
    expect(flat(host('filter-sheet').props.style).height).toBeUndefined();
  });
});

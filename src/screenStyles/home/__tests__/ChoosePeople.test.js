/**
 * 086 T014 (FR-017 to FR-019, FR-034, FR-036, FR-040, FR-044; US2-2 to US2-4): Choose people.
 *
 * Drawn through `FilterSheet` with `choosing`, as the screen draws it: the same panel grows to 78%
 * of the screen and holds a back arrow (to the options), the title "Choose people", "Clear" while
 * the working copy has anyone, a scrolling grid four across (46px face, 3px strong ring and a 17px
 * ✓ disc when chosen, first name 10px, memory count 11px muted, 12px / 4px gaps) and the bottom
 * button ("Show 1 person" / "Show N people" / "Show everyone"; strong fill, white bold 13.5, 22px
 * corners). Taps change a working copy; only the button applies it. A 51st tap shows
 * "Up to 50 people". Loading: a spinner. Error (connections or summaries): an error with
 * Try again, never a partial grid.
 *
 * The connections and the summary call are mocked at their services; `usePeopleSummaries` is real.
 */
import React from 'react';
import { ActivityIndicator, Dimensions, Modal, ScrollView, Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const Icon = ({ name, color }) => ReactLib.createElement(T, { testID: `icon-${name}`, style: { color } }, name ?? '');
  return { Ionicons: Icon };
});
jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: 'white', palette: require('../../../theme/palettes').palettes.white }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ accessToken: 'tok' }) }));
jest.mock('../../../components/Avatar', () => {
  const Avatar = () => null;
  Avatar.displayName = 'AvatarProbe';
  return Avatar;
});

const mockGetConnections = jest.fn();
jest.mock('../../../services/HomeService', () => ({ getConnections: (...a) => mockGetConnections(...a) }));
const mockGetAuthorSummaries = jest.fn();
jest.mock('../../../api/AuthorSummaryApi', () => ({ getAuthorSummaries: (...a) => mockGetAuthorSummaries(...a) }));

const { FilterSheet } = require('../FilterSheet');
const Avatar = require('../../../components/Avatar');
const { palettes } = require('../../../theme/palettes');
const { screenStyleColours } = require('../../../theme/screenStyleColours');

global.IS_REACT_ACT_ENVIRONMENT = true;

const colours = screenStyleColours('white', '#0066ad');
const flat = (style) => Object.assign({}, ...[].concat(style).flat(Infinity).filter(Boolean));

const CONNECTIONS = { self: 'me', family: ['p-1', 'p-2'], friends: ['p-3'], past: ['p-4'] };
const summary = (name, count, newestDate) => ({ name, count, newestDate, newestDatePrecision: 'day', avatarUrl: null });
const SUMMARIES = {
  'p-1': summary('Sarah Noor', 6, '2026-12-20'),
  'p-2': summary('Mahmoud Ali', 3, '2026-12-10'),
  'p-3': summary('Priya Shah', 2, '2026-12-25'),
  'p-4': summary('Adila Khan', 0, null),
};

let tree;
const props = (over = {}) => ({
  visible: true,
  choosing: true,
  option: 'everyone',
  chosenCount: 0,
  chosen: [],
  onPick: jest.fn(),
  onClose: jest.fn(),
  onChoosePeople: jest.fn(),
  onBack: jest.fn(),
  onApplyChosen: jest.fn(),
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
const faces = () => tree.root.findAll((n) => typeof n.type !== 'string' && n.props.onPress
  && typeof n.props.testID === 'string' && n.props.testID.startsWith('choose-face-'));

beforeEach(() => {
  mockGetConnections.mockReset().mockResolvedValue(CONNECTIONS);
  mockGetAuthorSummaries.mockReset().mockResolvedValue(SUMMARIES);
});
afterEach(() => { act(() => tree?.unmount()); tree = null; });

describe('the tall panel (FR-017, FR-040)', () => {
  it('is the same Modal, 78% of the screen high, with the grab bar and dim', async () => {
    await mount(props());
    expect(tree.root.findAllByType(Modal)).toHaveLength(1);
    const panel = flat(host('filter-sheet').props.style);
    expect(panel.height).toBeCloseTo(Dimensions.get('window').height * 0.78);
    expect(panel.backgroundColor).toBe(colours.page);
    expect(panel.borderTopLeftRadius).toBe(18);
    expect(all('filter-sheet-grab')).toHaveLength(1);
    expect(flat(host('filter-sheet-dim').props.style).backgroundColor).toBe(palettes.white.overlayLight);
    // The options' rows are gone.
    expect(all('filter-row-everyone')).toHaveLength(0);
  });

  it('the options panel is not tall', async () => {
    await mount(props({ choosing: false }));
    expect(flat(host('filter-sheet').props.style).height).toBeUndefined();
    expect(all('choose-people')).toHaveLength(0);
  });

  it('back arrow, title "Choose people" (13px semibold), no Clear while nobody is chosen', async () => {
    await mount(props());
    const back = pressable('choose-back');
    expect(back.props.accessibilityRole).toBe('button');
    expect(back.props.accessibilityLabel).toBe('Back');
    const title = host('choose-title');
    expect(title.props.children).toBe('Choose people');
    expect(flat(title.props.style)).toMatchObject({ fontSize: 13, fontWeight: '600', color: colours.panel.text });
    expect(all('choose-clear')).toHaveLength(0);
  });

  it('shows Clear when the previous choice has anyone', async () => {
    await mount(props({ chosen: ['p-1'], chosenCount: 1 }));
    expect(texts()).toContain('Clear');
  });
});

describe('the grid (FR-017, FR-040, US2-4)', () => {
  it('every connected person with a memory, newest first, the reader and count-0 people left out', async () => {
    await mount(props());
    expect(mockGetConnections).toHaveBeenCalledWith('tok');
    const asked = mockGetAuthorSummaries.mock.calls[0][0];
    expect(asked).not.toContain('me');
    expect(faces().map((f) => f.props.testID)).toEqual(['choose-face-p-3', 'choose-face-p-1', 'choose-face-p-2']);
    expect(host('choose-name-p-3').props.children).toBe('Priya');
    expect(host('choose-count-p-1').props.children).toBe(6);
  });

  it('scrolls, four across with 12px row and 4px column gaps', async () => {
    await mount(props());
    const grid = host('choose-grid');
    expect(tree.root.findAllByType(ScrollView).length).toBeGreaterThan(0);
    const style = flat(grid.props.style);
    expect(style.flexDirection).toBe('row');
    expect(style.flexWrap).toBe('wrap');
    expect(style.rowGap).toBe(12);
    const cell = flat(host('choose-cell-p-1').props.style);
    expect(cell.width).toBe('25%');
    expect(cell.paddingHorizontal).toBe(2); // 2 + 2 = 4px between columns
  });

  it('face 46px with picture or initials; name 10px; count 11px muted', async () => {
    await mount(props());
    const cell = host('choose-cell-p-1');
    const circle = cell.find((n) => n.props.testID === 'initials-circle' && typeof n.type === 'string');
    expect(flat(circle.props.style).width).toBe(46);
    expect(cell.findByType(Avatar).props.name).toBe('Sarah Noor');
    expect(flat(host('choose-name-p-1').props.style)).toMatchObject({ fontSize: 10, color: colours.panel.text });
    const count = flat(host('choose-count-p-1').props.style);
    expect(count.fontSize).toBe(11);
    expect(count.color).toBe(colours.panel.text);
    expect(count.opacity).toBeLessThan(1);
  });

  it('a chosen face has a 3px strong ring and a 17px ✓ disc at lower right; others neither', async () => {
    await mount(props({ chosen: ['p-1'], chosenCount: 1 }));
    const ring = flat(host('choose-ring-p-1').props.style);
    expect(ring.borderWidth).toBe(3);
    expect(ring.borderColor).toBe(colours.panel.strong);
    const disc = flat(host('choose-check-p-1').props.style);
    expect(disc).toMatchObject({ width: 17, height: 17, position: 'absolute', right: 0, bottom: 0, backgroundColor: colours.panel.strong });
    expect(all('choose-check-p-2')).toHaveLength(0);
    expect(flat(host('choose-ring-p-2').props.style).borderColor).toBe(colours.transparent);
  });

  it('every face is a button named with the name and chosen state, 44+ touch area (FR-044)', async () => {
    await mount(props({ chosen: ['p-1'], chosenCount: 1 }));
    const chosenFace = pressable('choose-face-p-1');
    expect(chosenFace.props.accessibilityRole).toBe('button');
    expect(chosenFace.props.accessibilityLabel).toBe('Sarah Noor, chosen');
    expect(chosenFace.props.accessibilityState).toEqual({ selected: true });
    const other = pressable('choose-face-p-2');
    expect(other.props.accessibilityLabel).toBe('Mahmoud Ali, not chosen');
    expect(other.props.accessibilityState).toEqual({ selected: false });
    faces().forEach((f) => expect(flat(f.props.style).minHeight).toBeGreaterThanOrEqual(44));
    ['choose-back', 'choose-clear', 'choose-show'].forEach((id) => {
      const p = pressable(id);
      expect(p.props.accessibilityLabel).toBeTruthy();
      const s = flat(p.props.style);
      expect(s.minHeight).toBeGreaterThanOrEqual(44);
      expect(s.minWidth ?? 44).toBeGreaterThanOrEqual(44);
    });
  });
});

describe('choosing (FR-018, FR-019, US2-2, US2-3)', () => {
  it('the bottom button reads Show everyone, then Show 1 person, then Show 2 people; it looks as specified', async () => {
    await mount(props());
    expect(host('choose-show-text').props.children).toBe('Show everyone');
    await press('choose-face-p-1');
    expect(host('choose-show-text').props.children).toBe('Show 1 person');
    expect(pressable('choose-face-p-1').props.accessibilityLabel).toBe('Sarah Noor, chosen');
    await press('choose-face-p-3');
    expect(host('choose-show-text').props.children).toBe('Show 2 people');
    const button = flat(host('choose-show').props.style);
    expect(button.backgroundColor).toBe(colours.panel.strong);
    expect(button.borderRadius).toBe(22);
    expect(flat(host('choose-show-text').props.style)).toMatchObject({
      color: palettes.white.onPrimary, fontWeight: '700', fontSize: 13.5,
    });
  });

  it('tapping a chosen face unchooses it; Clear empties the working copy', async () => {
    await mount(props({ chosen: ['p-1', 'p-2'], chosenCount: 2 }));
    await press('choose-face-p-1');
    expect(host('choose-show-text').props.children).toBe('Show 1 person');
    await press('choose-clear');
    expect(host('choose-show-text').props.children).toBe('Show everyone');
    expect(all('choose-clear')).toHaveLength(0);
  });

  it('the bottom button applies the working copy (and only it)', async () => {
    const p = await mount(props());
    await press('choose-face-p-3');
    await press('choose-face-p-1');
    expect(p.onApplyChosen).not.toHaveBeenCalled();
    await press('choose-show');
    // T015 (changed on purpose): the chosen people's names as the grid shows them come with the ids,
    // so the tag above the list never reads "Unknown".
    expect(p.onApplyChosen).toHaveBeenCalledWith(['p-3', 'p-1'], { 'p-3': 'Priya', 'p-1': 'Sarah' });
  });

  it('names come only for chosen people the grid shows; one outside it has no name (T015)', async () => {
    const p = await mount(props({ chosen: ['gone-1'], chosenCount: 1 }));
    await press('choose-face-p-2');
    await press('choose-show');
    expect(p.onApplyChosen).toHaveBeenCalledWith(['gone-1', 'p-2'], { 'p-2': 'Mahmoud' });
  });

  it('before the grid is ready the button still applies, with no names (T015)', async () => {
    mockGetAuthorSummaries.mockReturnValue(new Promise(() => {}));
    const p = await mount(props({ chosen: ['p-1'], chosenCount: 1 }));
    await press('choose-show');
    expect(p.onApplyChosen).toHaveBeenCalledWith(['p-1'], {});
  });

  it('closing any other way hands nothing back: back arrow, dim, Android Back', async () => {
    const p = await mount(props({ chosen: ['p-2'], chosenCount: 1 }));
    await press('choose-face-p-1');
    await press('choose-back');
    expect(p.onBack).toHaveBeenCalledTimes(1);
    await press('filter-sheet-dim');
    act(() => { tree.root.findByType(Modal).props.onRequestClose(); });
    expect(p.onClose).toHaveBeenCalledTimes(2);
    expect(p.onApplyChosen).not.toHaveBeenCalled();
  });

  it('a 51st tap changes nothing and shows "Up to 50 people"', async () => {
    const fifty = Array.from({ length: 50 }, (_, i) => `x-${i}`);
    await mount(props({ chosen: fifty, chosenCount: 50 }));
    expect(texts()).not.toContain('Up to 50 people');
    await press('choose-face-p-1');
    expect(texts()).toContain('Up to 50 people');
    expect(host('choose-show-text').props.children).toBe('Show 50 people');
    expect(pressable('choose-face-p-1').props.accessibilityLabel).toBe('Sarah Noor, not chosen');
    // Unchoosing someone makes room again and the note goes.
    await press('choose-clear');
    expect(texts()).not.toContain('Up to 50 people');
  });
});

describe('loading and errors (FR-034, FR-036)', () => {
  it('a spinner while the connections are read; no grid', async () => {
    mockGetConnections.mockReturnValue(new Promise(() => {}));
    await mount(props());
    expect(all('choose-loading')).toHaveLength(1);
    expect(tree.root.findAllByType(ActivityIndicator)[0].props.color).toBe(colours.panel.strong);
    expect(faces()).toHaveLength(0);
    expect(host('choose-title').props.children).toBe('Choose people');
  });

  it('a spinner while the summaries are read; no grid', async () => {
    mockGetAuthorSummaries.mockReturnValue(new Promise(() => {}));
    await mount(props());
    expect(all('choose-loading')).toHaveLength(1);
    expect(faces()).toHaveLength(0);
  });

  it('connections that fail: an error with Try again, no grid; Try again reads again', async () => {
    mockGetConnections.mockRejectedValueOnce(new Error('down'));
    await mount(props());
    expect(all('choose-error')).toHaveLength(1);
    expect(texts()).toContain("We couldn't load your people just now. Try again.");
    expect(faces()).toHaveLength(0);
    const retry = pressable('choose-retry');
    expect(retry.props.accessibilityLabel).toBe('Try again');
    expect(flat(retry.props.style).minHeight).toBeGreaterThanOrEqual(44);
    await press('choose-retry');
    expect(mockGetConnections).toHaveBeenCalledTimes(2);
    expect(faces()).toHaveLength(3);
  });

  it('summaries that fail (an older server too): an error with Try again, never a partial grid', async () => {
    mockGetAuthorSummaries.mockRejectedValueOnce(new Error('404'));
    await mount(props());
    expect(all('choose-error')).toHaveLength(1);
    expect(faces()).toHaveLength(0);
    await press('choose-retry');
    expect(mockGetAuthorSummaries).toHaveBeenCalledTimes(2);
    expect(faces()).toHaveLength(3);
  });

  it('the working copy survives a failed read and its retry', async () => {
    mockGetAuthorSummaries.mockRejectedValueOnce(new Error('down'));
    await mount(props({ chosen: ['p-2'], chosenCount: 1 }));
    expect(host('choose-show-text').props.children).toBe('Show 1 person');
    await press('choose-retry');
    expect(pressable('choose-face-p-2').props.accessibilityLabel).toBe('Mahmoud Ali, chosen');
  });
});

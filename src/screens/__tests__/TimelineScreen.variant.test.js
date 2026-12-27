/**
 * 094 T011 (FR-003, FR-004, FR-005, FR-006, US1-2): TimelineScreen under a New Timeline variant.
 *
 * With a variant that supplies `Header` and `Tabs`: the frame's `NewPage` is the root instead of
 * today's `SafeAreaView`; `variant.Header` and `variant.Tabs` are drawn instead of today's
 * "Timeline" title and mode switch, under the same rule (`showingModeSwitch`: over the three
 * lists, hidden on an open year page); the tabs call today's `chooseMode`, so the panes mount and
 * hide exactly as today. The focus refresh is still subscribed, and the screen draws no add
 * button (that is the navigator's `StyledCaptureFab`, covered by 084's
 * `AppNavigator.screenStyles.test.js`). Without a variant: today's tree.
 *
 * Mocks follow `TimelineScreen.years.test.js`, plus what the frame reads (navigation hooks, the
 * script font, the cover colour, the picture).
 */
const mockNav = { navigate: jest.fn() };

// 094 T015: the reader's profile and its fetch can be changed per test (Same age's readerPending).
const mockDefaultUser = { id: 'viewer-1', name: 'Viewer', birthDate: '1985-03-01', _etag: 'e1' };
let mockUser = mockDefaultUser;
let mockFetchProfile = () => Promise.resolve({});
jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
    fetchProfile: () => mockFetchProfile(),
  }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(() => Promise.resolve({ moments: [], hiddenTrips: [] })),
}));
jest.mock('../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: () => false,
}));
jest.mock('../../components/media/AudioPlayer', () => {
  const R = require('react');
  return { __esModule: true, AudioPlayer: (props) => R.createElement('AudioPlayer', props) };
});
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useFocusEffect: () => {} }));
jest.mock('../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('../../services/CoverColourService', () => ({ CoverColourService: { refresh: jest.fn() } }));
jest.mock('../../components/Avatar', () => () => null);

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getLifeline, getLifelineChain, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../TimelineScreen';
import { TimelineVariantProvider } from '../../components/timeline/TimelineVariant';
import { NewPage } from '../../screenStyles/frame/NewPage';
import { TimelineHeader, TimelineTabs } from '../../screenStyles/timeline/NewHeaderAndTabs';
import SameAgeAges from '../../components/timeline/sameAge/SameAgeAges';
import SameAge from '../../components/timeline/sameAge/SameAge';

const PARTS = Object.freeze({ Header: TimelineHeader, Tabs: TimelineTabs });

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [
    { year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] },
    { year: 2018, momentCount: 3, isBirthYear: false, previewMedia: [] },
  ],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};

const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });
const hosts = (tree, id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const has = (tree, id) => hosts(tree, id).length > 0;
const textOf = (node) => [].concat(node.props.children).flat(3).filter((c) => typeof c === 'string').join('');
const texts = (tree) => tree.root.findAllByType(Text).map(textOf);

// Every tree is unmounted after its test, so a list's late layout update never logs after the end.
const mounted = [];
afterEach(async () => {
  while (mounted.length) {
    const tree = mounted.pop();
    await act(async () => { tree.unmount(); });
  }
});

async function mount({ variant = true } = {}) {
  const navigation = { navigate: jest.fn(), addListener: jest.fn(() => () => {}) };
  const screen = <TimelineScreen navigation={navigation} />;
  let tree;
  await act(async () => {
    tree = create(variant ? <TimelineVariantProvider parts={PARTS}>{screen}</TimelineVariantProvider> : screen);
  });
  mounted.push(tree);
  await flush();
  return { tree, navigation };
}

const chooseTab = (tree, id) => act(async () => {
  tree.root.findByType(TimelineTabs).props.onChange(id);
});

beforeEach(() => {
  mockUser = mockDefaultUser;
  mockFetchProfile = () => Promise.resolve({});
  getLifeline.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  getLifelineChain.mockResolvedValue(null);
  getLifelineYear.mockReset();
  getLifelineYear.mockResolvedValue({ highlights: [], moreCount: 0, caption: null, gateway: [] });
});

describe('without a variant: today\'s tree', () => {
  it('SafeAreaView root, today\'s "Timeline" title and mode switch, no New parts', async () => {
    const { tree } = await mount({ variant: false });
    expect(tree.root.findAllByType(NewPage)).toHaveLength(0);
    expect(tree.root.findAllByType(SafeAreaView)).toHaveLength(1);
    expect(has(tree, 'timeline-mode-switch')).toBe(true);
    expect(texts(tree)).toContain('Timeline');
    expect(has(tree, 'new-header')).toBe(false);
    expect(has(tree, 'underline-tabs')).toBe(false);
  });
});

describe('with a variant (New)', () => {
  it('NewPage is the root, with the New header and underline tabs in place of today\'s title and switch', async () => {
    const { tree } = await mount();
    const pages = tree.root.findAllByType(NewPage);
    expect(pages).toHaveLength(1);
    // The only SafeAreaView is NewPage's own.
    expect(tree.root.findAllByType(SafeAreaView)).toHaveLength(1);
    expect(pages[0].findAllByType(SafeAreaView)).toHaveLength(1);
    expect(has(tree, 'timeline-mode-switch')).toBe(false);
    expect(textOf(hosts(tree, 'new-header-title')[0])).toBe('Timeline');
    expect(texts(tree).filter((t) => t === 'Timeline')).toHaveLength(1);
    expect(has(tree, 'underline-tabs')).toBe(true);
    // Header above tabs, both above the panes.
    const order = tree.root.findAll((n) => typeof n.type === 'string'
      && ['new-header', 'underline-tabs', 'timeline-generations-pane'].includes(n.props.testID))
      .map((n) => n.props.testID);
    expect(order).toEqual(['new-header', 'underline-tabs', 'timeline-generations-pane']);
  });

  it('Header and Tabs get the current mode, the same onChange, and navigation', async () => {
    const { tree, navigation } = await mount();
    const header = tree.root.findByType(TimelineHeader);
    const tabs = tree.root.findByType(TimelineTabs);
    expect(header.props.mode).toBe('generations');
    expect(tabs.props.mode).toBe('generations');
    expect(header.props.navigation).toBe(navigation);
    expect(tabs.props.navigation).toBe(navigation);
    expect(typeof tabs.props.onChange).toBe('function');
    expect(header.props.onChange).toBe(tabs.props.onChange);
  });

  it('the tabs switch as today\'s switch does: each pane mounted on first use, kept and hidden', async () => {
    const { tree } = await mount();
    expect(has(tree, 'timeline-same-year-pane')).toBe(false);
    await chooseTab(tree, 'sameYear');
    await flush();
    expect(tree.root.findByType(TimelineTabs).props.mode).toBe('sameYear');
    expect(hosts(tree, 'underline-tab-sameYear')[0].props.accessibilityState.selected).toBe(true);
    expect(hosts(tree, 'timeline-same-year-pane')[0].props.pointerEvents).toBe('auto');
    expect(hosts(tree, 'timeline-generations-pane')[0].props.pointerEvents).toBe('none');

    await chooseTab(tree, 'sameAge');
    await flush();
    expect(tree.root.findByType(TimelineTabs).props.mode).toBe('sameAge');
    expect(hosts(tree, 'timeline-same-age-pane')[0].props.pointerEvents).toBe('auto');
    // Same year stays mounted, hidden.
    expect(hosts(tree, 'timeline-same-year-pane')[0].props.pointerEvents).toBe('none');

    await chooseTab(tree, 'generations');
    expect(hosts(tree, 'timeline-generations-pane')[0].props.pointerEvents).toBe('auto');
    expect(has(tree, 'timeline-same-year-pane')).toBe(true);
    expect(has(tree, 'timeline-same-age-pane')).toBe(true);
  });

  it('header and tabs are hidden on an open year page and back on the list', async () => {
    const { tree } = await mount();
    await act(async () => { tree.root.findByProps({ testID: 'year-row-2019' }).props.onPress(); });
    await flush();
    expect(has(tree, 'new-header')).toBe(false);
    expect(has(tree, 'underline-tabs')).toBe(false);
    expect(tree.root.findAllByType(NewPage)).toHaveLength(1);

    await act(async () => {
      tree.root.findAll((n) => n.props.testID === 'year-header-back' && typeof n.props.onPress === 'function')[0].props.onPress();
    });
    await flush();
    expect(has(tree, 'new-header')).toBe(true);
    expect(has(tree, 'underline-tabs')).toBe(true);
  });

  it('still subscribes the focus refresh', async () => {
    const { navigation } = await mount();
    expect(navigation.addListener).toHaveBeenCalledWith('focus', expect.any(Function));
  });

  it('draws no add (capture) button of its own (FR-006)', async () => {
    const { tree } = await mount();
    expect(has(tree, 'capture-fab')).toBe(false);
  });

  it('a variant without Header and Tabs keeps today\'s root, title and switch', async () => {
    const navigation = { navigate: jest.fn(), addListener: jest.fn(() => () => {}) };
    let tree;
    await act(async () => {
      tree = create(
        <TimelineVariantProvider parts={{}}>
          <TimelineScreen navigation={navigation} />
        </TimelineVariantProvider>,
      );
    });
    mounted.push(tree);
    await flush();
    expect(tree.root.findAllByType(NewPage)).toHaveLength(0);
    expect(has(tree, 'timeline-mode-switch')).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
// 094 T015 (research R2): Same age's rows show no total while the reader is chosen and their own
// birth year is loading or failed; a reader with none saved (NEEDS_BIRTH_YEAR) is neither.
// ---------------------------------------------------------------------------------------------

describe('Same age readerPending (094 T015)', () => {
  // The reader's node carries no birth year, so only the profile can answer it.
  const NO_BIRTH = {
    ...OVERVIEW,
    person: { ...OVERVIEW.person, birthYear: null },
    lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: null }],
  };

  async function sameAgeList() {
    const { tree } = await mount();
    await chooseTab(tree, 'sameAge');
    await flush();
    await flush();
    return tree.root.findByType(SameAgeAges);
  }

  it("the reader's birth year known: not pending", async () => {
    expect((await sameAgeList()).props.readerPending).toBe(false);
  });

  it("the reader's profile still loading, no node year: pending", async () => {
    getLifeline.mockResolvedValue(NO_BIRTH);
    mockUser = { id: 'viewer-1', name: 'Viewer' };
    mockFetchProfile = () => new Promise(() => {});
    expect((await sameAgeList()).props.readerPending).toBe(true);
  });

  it("the reader's profile failed, no node year: pending", async () => {
    getLifeline.mockResolvedValue(NO_BIRTH);
    mockUser = { id: 'viewer-1', name: 'Viewer' };
    mockFetchProfile = () => Promise.reject(new Error('down'));
    expect((await sameAgeList()).props.readerPending).toBe(true);
  });

  it("the reader left out while their birth year is loading: not pending (no one is missed)", async () => {
    getLifeline.mockResolvedValue({
      ...NO_BIRTH,
      lineage: [
        { personId: 'p1', isSelf: true, name: 'Maria', avatar: null, birthYear: null },
        { personId: 'p2', isSelf: false, name: 'Sami', avatar: null, birthYear: 1960 },
      ],
    });
    mockUser = { id: 'viewer-1', name: 'Viewer' };
    mockFetchProfile = () => new Promise(() => {});
    const { tree } = await mount();
    await chooseTab(tree, 'sameAge');
    await flush();
    await flush();
    // Still pending while the reader is shown...
    expect(tree.root.findByType(SameAgeAges).props.readerPending).toBe(true);
    // ...and not once they are left out.
    await act(async () => { tree.root.findByType(SameAge).findAllByProps({ testID: 'people-rail-face-p1' }).find((n) => n.props.onPress).props.onPress(); });
    await flush();
    expect(tree.root.findByType(SameAgeAges).props.readerPending).toBe(false);
  });

  it('the reader has no birth year saved (NEEDS_BIRTH_YEAR): not pending', async () => {
    getLifeline.mockResolvedValue(NO_BIRTH);
    mockUser = { id: 'viewer-1', name: 'Viewer', _etag: 'e1' };
    expect((await sameAgeList()).props.readerPending).toBe(false);
  });
});

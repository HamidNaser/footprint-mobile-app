/**
 * 094 T012 (FR-001, FR-002, FR-005, SC-001, US1-1; 084 `phone-plug-in.md` section 5): the Timeline
 * stub plugs New Timeline in.
 *
 * - The stub is `{ Screen, Preview }` with no routes (the year and age pages stay inside today's
 *   TimelineScreen).
 * - `Screen` is `PaletteOverride` (the New palette for the look and the cover colour) around the
 *   variant provider (the New parts) around today's `TimelineScreen`, with the same navigation and
 *   route. White and Dark; a cover change recolours; Classic drawn afterwards in the same run has
 *   today's colours and today's heading (nothing New is cached for it).
 * - `Preview` is 74 x 104, invented data through the real New rows, no requests, pictures, timers,
 *   safe area or navigator.
 * The add button is `timelineSlot.navigator.test.js`'s (it mounts the real navigator).
 *
 * `TimelineScreen` is stood in by a probe that records the palette, the variant and the travel
 * heading style it is drawn with, so this file checks only the wrapping.
 */
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockSafeAreaCalls = 0;
const mockSeen = [];

jest.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
jest.mock('@react-navigation/native', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View: V } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => { mockSafeAreaCalls += 1; return ReactLib.createElement(V, rest, children); },
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => { mockSafeAreaCalls += 1; return { top: 0, bottom: 0, left: 0, right: 0 }; },
  };
});
jest.mock('../../../screens/TimelineScreen', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const { useLook } = require('../../../theme/LookProvider');
  const { useTimelineVariant } = require('../../../components/timeline/TimelineVariant');
  const { useTravelHeadingStyle } = require('../../../components/timeline/timelineStyles');
  function TimelineScreen() {
    const { look, palette } = useLook();
    const variant = useTimelineVariant();
    const heading = useTravelHeadingStyle();
    mockSeen.push({ look, palette, variant, heading });
    return ReactLib.createElement(T, { testID: variant ? 'timeline-new' : 'timeline-classic', style: heading }, 'Timeline');
  }
  return { __esModule: true, default: TimelineScreen };
});

const { ScreenStylesService } = require('../../../services/ScreenStylesService');
const { CoverColourService } = require('../../../services/CoverColourService');
const timeline = require('../../screens/timeline').default;
const TimelineScreen = require('../../../screens/TimelineScreen').default;
const { LookProvider, PaletteOverride } = require('../../../theme/LookProvider');
const { TimelineVariantProvider } = require('../../../components/timeline/TimelineVariant');
const { newTimelinePalette } = require('../../../theme/newTimelinePalette');
const { palettes } = require('../../../theme/palettes');
const { screenStyleColours } = require('../../../theme/screenStyleColours');
const { FALLBACK_COVER_COLOUR } = require('../../../theme/coverColour');
const { getNewScreen, getStackRoutes } = require('../../registry');
const { withScreenStyle } = require('../../withScreenStyle');
const { FaceRow } = require('../FaceRow');
const { GenerationRow } = require('../GenerationRow');
const { CompareRow } = require('../CompareRow');
const { MediaTabs } = require('../MediaTabs');
const { RailRow } = require('../RailRow');
const { TimelineHeader, TimelineTabs } = require('../NewHeaderAndTabs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const flat = (style) => StyleSheet.flatten(style) || {};
const COVER_A = '#0066ad';
const COVER_B = '#8a2be2';

let tree;
let coverListeners = [];
beforeEach(() => {
  mockSeen.length = 0;
  coverListeners = [];
  CoverColourService.getCachedColour.mockImplementation(() => COVER_A);
  CoverColourService.addListener.mockImplementation((fn) => {
    coverListeners.push(fn);
    return () => { coverListeners = coverListeners.filter((f) => f !== fn); };
  });
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  CoverColourService.getCachedColour.mockImplementation(() => null);
  CoverColourService.addListener.mockImplementation(() => () => {});
  ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
});

const draw = async (element) => { await act(async () => { tree = renderer.create(element); }); return tree; };
const last = () => mockSeen[mockSeen.length - 1];

describe('the Timeline stub', () => {
  it('is { Screen, Preview } with no pages of its own, and the registry holds it', () => {
    expect(typeof timeline.Screen).toBe('function');
    expect(typeof timeline.Preview).toBe('function');
    expect(timeline.routes).toBeUndefined();
    expect(getNewScreen('timeline')).toBe(timeline);
    expect(getStackRoutes('timeline')).toEqual([]);
  });
});

describe('the New Timeline screen', () => {
  it('is PaletteOverride around the variant provider around TimelineScreen, with the same navigation and route', async () => {
    const navigation = { tag: 'n' };
    const route = { name: 'Timeline', params: { x: 1 } };
    await draw(<timeline.Screen navigation={navigation} route={route} />);
    const override = tree.root.findByType(PaletteOverride);
    const provider = override.findByType(TimelineVariantProvider);
    const screen = provider.findByType(TimelineScreen);
    expect(screen.props.navigation).toBe(navigation);
    expect(screen.props.route).toBe(route);
    expect(override.props.palette).toBe(newTimelinePalette('white', COVER_A));
  });

  it('gives TimelineScreen the New parts built so far, as one stable object', async () => {
    await draw(<timeline.Screen navigation={{}} route={{ name: 'Timeline' }} />);
    const { parts } = tree.root.findByType(TimelineVariantProvider).props;
    expect(parts.FaceRow).toBe(FaceRow);
    expect(parts.GenerationRow).toBe(GenerationRow);
    expect(parts.Header).toBe(TimelineHeader);
    expect(parts.Tabs).toBe(TimelineTabs);
    // T013 added CompareRow on purpose (was asserted absent in T012).
    expect(parts.CompareRow).toBe(CompareRow);
    expect(parts.headingStyle).toBeTruthy();
    // T017 added noticeStyle on purpose (was asserted absent in T012): the New slot.
    expect(parts.noticeStyle).toMatchObject({
      backgroundColor: newTimelinePalette('white', COVER_A).timelineSurface,
      borderColor: newTimelinePalette('white', COVER_A).timelineLine,
      borderRadius: 8,
    });
    // T018 added MediaTabs on purpose (was asserted absent in T012).
    expect(parts.MediaTabs).toBe(MediaTabs);
    // A re-render with the same look and cover keeps the same parts (the provider memoises on it).
    await act(async () => { tree.update(<timeline.Screen navigation={{}} route={{ name: 'Timeline' }} />); });
    expect(tree.root.findByType(TimelineVariantProvider).props.parts).toBe(parts);
    expect(last().variant.FaceRow).toBe(FaceRow);
  });

  it.each([['white'], ['dark']])('in %s: the New palette for that look and the cover, and the New small-capital heading', async (look) => {
    await draw(<LookProvider initialLook={look}><timeline.Screen navigation={{}} route={{ name: 'Timeline' }} /></LookProvider>);
    const seen = last();
    const te = screenStyleColours(look, COVER_A).te;
    expect(seen.look).toBe(look);
    expect(seen.palette).toBe(newTimelinePalette(look, COVER_A));
    expect(seen.palette.timelinePage).toBe(screenStyleColours(look, COVER_A).page);
    expect(seen.palette.timelinePage).not.toBe(palettes[look].timelinePage);
    expect(flat(seen.heading)).toMatchObject({
      color: te.text, fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 10.5 * 0.16,
    });
    expect(flat(tree.root.findByProps({ testID: 'timeline-new' }).props.style).color).toBe(te.text);
  });

  it('with no cached cover colour: the fallback cover colour', async () => {
    CoverColourService.getCachedColour.mockImplementation(() => null);
    await draw(<timeline.Screen navigation={{}} route={{ name: 'Timeline' }} />);
    expect(last().palette).toBe(newTimelinePalette('white', FALLBACK_COVER_COLOUR));
  });

  it('a cover change keeps the page and heading colours (fixed since 103 T002) and the provider (no remount)', async () => {
    await draw(<timeline.Screen navigation={{}} route={{ name: 'Timeline' }} />);
    const providerBefore = tree.root.findByType(TimelineVariantProvider).instance;
    expect(last().palette).toBe(newTimelinePalette('white', COVER_A));
    CoverColourService.getCachedColour.mockImplementation(() => COVER_B);
    expect(coverListeners.length).toBeGreaterThan(0);
    await act(async () => { coverListeners.forEach((fn) => fn()); });
    expect(last().palette).toBe(newTimelinePalette('white', COVER_B));
    expect(last().palette.timelinePage).toBe(screenStyleColours('white', COVER_B).page);
    expect(last().palette.timelinePage).toBe(screenStyleColours('white', COVER_A).page);
    expect(flat(last().heading).color).toBe(screenStyleColours('white', COVER_B).te.text);
    expect(tree.root.findByType(TimelineVariantProvider).instance).toBe(providerBefore);
  });

  it.each([['white'], ['dark']])('Classic drawn afterwards in the same run (%s) has today\'s colours and heading, no variant', async (look) => {
    const TimelineTab = withScreenStyle('timeline', TimelineScreen);
    ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, id) => (id === 'timeline' ? 'new' : 'classic'));
    await draw(<LookProvider initialLook={look}><TimelineTab navigation={{}} route={{ name: 'Timeline' }} /></LookProvider>);
    expect(last().variant).not.toBeNull();
    const newHeading = last().heading;
    act(() => tree.unmount());

    ScreenStylesService.getCachedScreenStyle.mockImplementation(() => 'classic');
    await draw(<LookProvider initialLook={look}><TimelineTab navigation={{}} route={{ name: 'Timeline' }} /></LookProvider>);
    const seen = last();
    expect(seen.variant).toBeNull();
    expect(seen.palette).toBe(palettes[look]);
    expect(tree.root.findAllByType(PaletteOverride)).toHaveLength(0);
    expect(seen.heading).not.toBe(newHeading);
    expect(flat(seen.heading)).toMatchObject({ color: palettes[look].timelineMuted, fontSize: 11 });
  });
});

describe('the Timeline Preview', () => {
  const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
  const textOf = (n) => [].concat(n.props.children).flat(3).filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  const texts = () => tree.root.findAllByType(Text).map(textOf);
  const networkPictures = (root) => root
    .findAll((n) => n.type === Image)
    .map((n) => n.props.source?.uri)
    .filter((u) => typeof u === 'string');

  it('is 74 x 104 and clips what it scales, and takes no touch', async () => {
    await draw(<timeline.Preview width={74} height={104} />);
    const box = byId('new-timeline-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  it('draws the script title, the three tabs with Generations chosen, faces, the heading and New rows', async () => {
    await draw(<timeline.Preview width={74} height={104} />);
    expect(texts()).toContain('Timeline');
    expect(byId('underline-tab-generations')).toHaveLength(1);
    expect(byId('underline-tab-sameYear')).toHaveLength(1);
    expect(byId('underline-tab-sameAge')).toHaveLength(1);
    expect(tree.root.findAllByType(FaceRow)).toHaveLength(1);
    expect(texts()).toContain('Travel to a year');
    expect(tree.root.findAllByType(RailRow).length).toBeGreaterThanOrEqual(3);
  });

  it('the picture detector does find a picture (positive control)', async () => {
    await draw(<Image source={{ uri: 'https://example.com/a.png' }} />);
    expect(networkPictures(tree.root)).toEqual(['https://example.com/a.png']);
  });

  it('shows no pictures: invented people with initials, rows with plain slots', async () => {
    await draw(<timeline.Preview width={74} height={104} />);
    expect(networkPictures(tree.root)).toEqual([]);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
    expect(tree.root.findAll((n) => n.props?.media)).toEqual([]);
  });

  it('makes no service call and no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    [CoverColourService.refresh, ScreenStylesService.saveScreenStyle, ScreenStylesService.loadCached,
      ScreenStylesService.fetchPlacesStyle].forEach((f) => f.mockClear());
    await draw(<timeline.Preview width={74} height={104} />);
    expect(CoverColourService.refresh).not.toHaveBeenCalled();
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      // Pending ticks (React's and the cover colour cache's promise callbacks) are counted by
      // getTimerCount too; they are run first, so only real timers are compared.
      await draw(<View />);
      jest.runAllTicks();
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      await draw(<timeline.Preview width={74} height={104} />);
      jest.runAllTicks();
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reads no safe area and no navigator', async () => {
    const safeArea = require('react-native-safe-area-context');
    const nav = require('@react-navigation/native');
    const navigation = jest.spyOn(nav, 'useNavigation');
    const focus = jest.spyOn(nav, 'useFocusEffect');
    mockSafeAreaCalls = 0;
    await draw(<timeline.Preview width={74} height={104} />);
    expect(mockSafeAreaCalls).toBe(0);
    expect(navigation).not.toHaveBeenCalled();
    expect(focus).not.toHaveBeenCalled();
    expect(tree.root.findAll((n) => n.type === safeArea.SafeAreaView)).toHaveLength(0);
    navigation.mockRestore();
    focus.mockRestore();
  });

  it.each([['white'], ['dark']])('draws in %s with the New colours, every text coloured', async (look) => {
    await draw(<LookProvider initialLook={look}><timeline.Preview width={74} height={104} /></LookProvider>);
    const colours = screenStyleColours(look, COVER_A);
    expect(flat(byId('new-timeline-preview')[0].props.style).backgroundColor).toBe(colours.page);
    const heading = tree.root.findAllByType(Text).find((n) => textOf(n) === 'Travel to a year');
    expect(flat(heading.props.style).color).toBe(colours.te.text);
    const bare = tree.root.findAllByType(Text).filter((n) => !flat(n.props.style).color);
    expect(bare).toHaveLength(0);
  });
});

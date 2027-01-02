// 086 T023: New Home' picker preview. 74 x 104, drawn with the real New parts and invented
// events; no request, no timer, no network picture.
// 110 T014 (FR-019, US5-1): the header's brown calendar and bell, and one premium
// `JournalEntryCard` (as New Journal's preview draws it) in place of the two plain text cards.
jest.setTimeout(30000);
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => {
  const ReactLib = require('react');
  return {
    useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
    PaletteOverride: ({ children }) => ReactLib.createElement(ReactLib.Fragment, null, children),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
  SafeAreaProvider: ({ children }) => children,
  useSafeAreaInsets: () => { throw new Error('the preview must not read the safe area'); },
}));

jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('../../../components/journal/EngagementSection', () => ({ EngagementSection: jest.fn(() => null) }));
jest.mock('../../../services/LookService', () => {
  const svc = {
    getCachedLookSync: jest.fn(() => ({ journalType: null, backgroundId: null, font: null, textSize: null, textColour: null })),
    addListener: jest.fn(() => () => {}),
  };
  return { LookService: svc, default: svc };
});
jest.mock('../../../theme/fonts', () => ({ isFontAvailable: jest.fn(() => true), useFontsReady: () => 0 }));

const { NewHomePreview } = require('../NewHomePreview');
const { JournalEntryCard } = require('../../../components/journal/JournalEntryCard');
const { CalendarStarIcon, GoldBellIcon } = require('../../frame/icons');
const { Card } = require('../../frame/Card');
const slot = require('../NewHomePreview').default;

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const draw = async (el) => { await act(async () => { tree = renderer.create(el); }); return tree; };
const flat = (style) => StyleSheet.flatten(style) || {};
const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const texts = () => tree.root.findAllByType(Text).map(textOf);
// A memo card shows as two nodes (the memo and the card it wraps), so keep the one that is the exported card.
const cardsIn = () => tree.root.findAll((n) => n.type === JournalEntryCard.type);

describe('NewHomePreview', () => {
  it('is the default export and is 74 x 104, clipped and inert', async () => {
    expect(slot).toBe(NewHomePreview);
    await draw(<NewHomePreview width={74} height={104} />);
    const box = byId('new-home-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  // 110 T014 (FR-019, US5-1): changed on purpose -- the two plain text cards inside a frame
  // `Card` are replaced by one premium `JournalEntryCard`; the title, tabs and heading stay.
  it('draws the title, the three tabs with For You chosen, the heading and one premium card', async () => {
    await draw(<NewHomePreview width={74} height={104} />);
    expect(texts()).toContain('Aqrava');
    expect(byId('new-home-preview')).toHaveLength(1);
    expect(byId('underline-tabs')).toHaveLength(1);
    ['foryou', 'suggestions', 'towrite'].forEach((id) => expect(byId(`underline-tab-${id}`)).toHaveLength(1));
    expect(texts()).toEqual(expect.arrayContaining(['For You', 'Suggestions', 'To write']));
    expect(byId('heading-row')).toHaveLength(1);
    const cards = cardsIn();
    expect(cards).toHaveLength(1);
    const { screenStyleColours } = require('../../../theme/screenStyleColours');
    const colours = screenStyleColours('white', '#0066ad');
    expect(cards[0].props.journalLook).toEqual({ colours, kindColours: colours.kinds });
    expect(cards[0].props.frame).toBeUndefined();
    expect(cards[0].props.showEngagement).toBe(false);
    expect(cards[0].props.showSyncStatus).toBe(false);
    // No plain text card inside a frame `Card` any more.
    expect(tree.root.findAllByType(Card)).toHaveLength(0);
  });

  it('draws the header calendar and bell (T008 brown outline icons) beside the title', async () => {
    await draw(<NewHomePreview width={74} height={104} />);
    expect(tree.root.findAllByType(CalendarStarIcon)).toHaveLength(1);
    expect(tree.root.findAllByType(GoldBellIcon)).toHaveLength(1);
    expect(byId('icon-calendar')).toHaveLength(1);
    expect(byId('icon-bell')).toHaveLength(1);
  });

  it('has nothing tappable inside the card', async () => {
    await draw(<NewHomePreview width={74} height={104} />);
    const [card] = cardsIn();
    ['onEdit', 'onChangeAudience', 'onPhotoPress', 'onVideoPress', 'onGalleryPress', 'onContinueEdit', 'extraAction']
      .forEach((prop) => expect(card.props[prop]).toBeUndefined());
    const tappable = card.findAll((n) => typeof n.props.onPress === 'function' || typeof n.props.onLongPress === 'function');
    expect(tappable).toEqual([]);
  });

  it('shows no network picture', async () => {
    await draw(<NewHomePreview width={74} height={104} />);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
    expect(tree.root.findAll((n) => n.type === Image && /^https?:/i.test(n.props.source?.uri || ''))).toEqual([]);
  });

  it('makes no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    await draw(<NewHomePreview width={74} height={104} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      // The baseline: what a bare View leaves after an async act (the test renderer's own timer).
      await draw(<View />);
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      await draw(<NewHomePreview width={74} height={104} />);
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('draws on Dark too', async () => {
    mockLook = 'dark';
    try {
      await draw(<NewHomePreview width={74} height={104} />);
      expect(cardsIn()).toHaveLength(1);
      expect(cardsIn()[0].props.journalLook.colours.panel).toBeTruthy();
      expect(byId('icon-calendar')).toHaveLength(1);
      expect(byId('icon-bell')).toHaveLength(1);
    } finally {
      mockLook = 'white';
    }
  });
});

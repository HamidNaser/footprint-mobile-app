// 090 T011, 102 T023: New Journal's picker preview. 74 x 104, drawn with the real New parts and invented
// memories; no request, no timer, no network picture. Registered as `getNewScreen('journal')`.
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
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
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
jest.mock('../NewJournalScreen', () => ({ __esModule: true, default: function StubNewJournalScreen() { return null; } }));
jest.mock('../../../api/ApiClient', () => ({
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

const { NewJournalPreview } = require('../NewJournalPreview');
const slot = require('../NewJournalPreview').default;
const { JournalEntryCard } = require('../../../components/journal/JournalEntryCard');
const { UnderlineTabs } = require('../../frame/UnderlineTabs');
const { Gradient } = require('../../frame/Gradient');

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const draw = async (el) => { await act(async () => { tree = renderer.create(el); }); return tree; };
const flat = (style) => StyleSheet.flatten(style) || {};
const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
// A memo card shows as two nodes (the memo and the card it wraps), so keep the one that is the exported card.
const cardsIn = () => tree.root.findAll((n) => n.type === JournalEntryCard.type);
const texts = () => tree.root.findAllByType(Text).map(textOf);

describe('NewJournalPreview', () => {
  it('is the default export and is 74 x 104, clipped and inert', async () => {
    expect(slot).toBe(NewJournalPreview);
    await draw(<NewJournalPreview width={74} height={104} />);
    const box = byId('new-journal-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  // 102 T023 (FR-022): changed on purpose -- the tabs are now "My Journal" / "Untold Stories" (the
  // 090 "Today" / "Untold moments" are gone) and there is one premium (`journalLook`) card, not two
  // framed ones.
  it('draws the header, the two tabs with My Journal chosen, and one premium entry card', async () => {
    await draw(<NewJournalPreview width={74} height={104} />);
    expect(byId('new-journal-preview')).toHaveLength(1);
    expect(texts()).toContain('Journal');
    expect(byId('underline-tabs')).toHaveLength(1);
    const tabs = tree.root.findByType(UnderlineTabs);
    expect(tabs.props.activeId).toBe('today');
    expect(tabs.props.quietBadge).toBe(true);
    expect(texts()).toEqual(expect.arrayContaining(['My Journal', 'Untold Stories']));
    expect(texts()).not.toContain('Today');
    expect(texts()).not.toContain('Untold moments');
    const cards = cardsIn();
    expect(cards).toHaveLength(1);
    const { screenStyleColours } = require('../../../theme/screenStyleColours');
    const colours = screenStyleColours('white', '#0066ad');
    expect(cards[0].props.journalLook).toEqual({ colours, kindColours: colours.kinds });
    expect(cards[0].props.frame).toBeUndefined();
    // The premium card has a solid surface, no gradient.
    expect(tree.root.findAllByType(Gradient).filter((g) => g.props.testID === 'frame-gradient')).toHaveLength(0);
  });

  // 102 review fix (FR-004): the title is drawn in the text colour, as the real New Journal header
  // (`NewJournalHeader` gives `NewHeader` `titleColour={colours.panel.text}`), on White and Dark.
  it.each(['white', 'dark'])('draws the "Journal" title in the text colour on %s', async (look) => {
    mockLook = look;
    try {
      await draw(<NewJournalPreview width={74} height={104} />);
      const { screenStyleColours } = require('../../../theme/screenStyleColours');
      const colours = screenStyleColours(look, '#0066ad');
      const title = tree.root.findAllByType(Text).find((t) => textOf(t) === 'Journal');
      expect(flat(title.props.style).color).toBe(colours.panel.text);
    } finally {
      mockLook = 'white';
    }
  });

  it('shows no network picture', async () => {
    await draw(<NewJournalPreview width={74} height={104} />);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
    expect(tree.root.findAll((n) => n.type === Image && /^https?:/i.test(n.props.source?.uri || ''))).toEqual([]);
  });

  it('makes no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    const api = require('../../../api/ApiClient').default;
    await draw(<NewJournalPreview width={74} height={104} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    ['get', 'post', 'put', 'delete'].forEach((m) => expect(api[m]).not.toHaveBeenCalled());
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      await draw(<View />);
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      await draw(<NewJournalPreview width={74} height={104} />);
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('draws on Dark too', async () => {
    mockLook = 'dark';
    try {
      await draw(<NewJournalPreview width={74} height={104} />);
      expect(cardsIn()).toHaveLength(1);
      expect(cardsIn()[0].props.journalLook.colours.panel).toBeTruthy();
    } finally {
      mockLook = 'white';
    }
  });
});

describe('the registered screen', () => {
  it('getNewScreen("journal") gives Screen and Preview and no routes', () => {
    jest.isolateModules(() => {
      const { getNewScreen } = require('../../registry');
      const entry = getNewScreen('journal');
      expect(entry.Screen).toBe(require('../NewJournalScreen').default);
      expect(typeof entry.Screen).toBe('function');
      expect(entry.Preview).toBe(require('../NewJournalPreview').default);
      expect(typeof entry.Preview).toBe('function');
      expect(entry.routes).toBeUndefined();
    });
  });
});

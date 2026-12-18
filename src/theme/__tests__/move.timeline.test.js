/**
 * 059 T020: the Timeline follows the look, with one dark blue.
 *
 * The Timeline is dark blue on White today and stays exactly so (FR-002). On Dark it must look the
 * same as the rest of the app, not darker or lighter (US1 acceptance 3), so the Timeline's own
 * roles and the app-wide roles must agree wherever they draw the same thing (page, text, panels,
 * lines). The screen is drawn on both looks: on Dark nothing is unreadable and no White-only
 * surface is left; on White the page and text are today's values.
 * `whiteUnchanged.test.js` separately checks every colour of every file on White.
 *
 * Not drawn here (guarded by `whiteUnchanged` only): the `.web.js` twins, the maps' tiles and pins
 * (FR-011), and the Same year / Same age tabs' photo viewer (media).
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'viewer-1', name: 'Viewer' }, isAuthenticated: true }),
}));
jest.mock('../../api/LifelineApi', () => ({
  getLifeline: jest.fn(),
  getLifelineChain: jest.fn(() => Promise.resolve(null)),
  getLifelineYear: jest.fn(),
}));
jest.mock('../../api/JournalApi', () => ({ JournalApi: { getEntry: jest.fn() } }));
jest.mock('../../components/journal/JournalEntryCard', () => ({
  __esModule: true,
  isOwnMemory: (entry, currentUserId) => !!currentUserId && (entry?.userId === currentUserId || entry?.authorId === currentUserId),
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

import React from 'react';
import { StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, scan, unreadable, whiteLeft, faintFills, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';
import { getLifeline, getLifelineYear } from '../../api/LifelineApi';
import TimelineScreen from '../../screens/TimelineScreen';
import YearMapPin from '../../components/timeline/YearMapPin';
import { useTravelHeadingStyle } from '../../components/timeline/timelineStyles';

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const OVERVIEW = {
  person: { personId: 'p1', isSelf: true, name: 'Maria', birthYear: 1985 },
  years: [
    { year: 2019, momentCount: 7, isBirthYear: false, previewMedia: [] },
    { year: 2018, momentCount: 3, isBirthYear: false, previewMedia: [] },
  ],
  lineage: [{ personId: 'p1', isSelf: true, name: 'Maria', avatar: null }],
};
const HIGHLIGHTS_YEAR = {
  highlights: [
    { kind: 'moment', event: null, tripMembers: null, moment: { entryId: 'm1', date: '2019-01-03', text: 'Grandma told me how she met Grandpa', media: [] }, reason: { kind: 'story' } },
  ],
  moreCount: 330,
  caption: { text: 'Married · Moved to Amman', source: 'auto' },
  gateway: [],
};
const ALL_YEAR = {
  moments: [
    { entryId: 'm1', date: '2019-01-03', text: 'Grandma told me how she met Grandpa', media: [] },
    { entryId: 'm2', date: '2019-06-04', text: "Eid at Aunt Huda's", media: [] },
  ],
  hiddenTrips: [],
};

beforeEach(() => {
  getLifeline.mockReset();
  getLifeline.mockResolvedValue(OVERVIEW);
  getLifelineYear.mockImplementation((personId, year, options = {}) => Promise.resolve(options.view === 'all' ? ALL_YEAR : HIGHLIGHTS_YEAR));
});
afterEach(unmountAll);

const rootStyle = (tree) => StyleSheet.flatten(tree.toJSON().props && tree.toJSON().props.style) || {};

async function openScreen(look) {
  const tree = await renderLook(<TimelineScreen navigation={{ navigate: jest.fn() }} />, look);
  await flush();
  return tree;
}
async function openYear(look) {
  const tree = await openScreen(look);
  await act(async () => { tree.root.findByProps({ testID: 'year-row-2019' }).props.onPress(); });
  await flush();
  return tree;
}

describe('one dark blue: the Timeline and the rest of the app agree on Dark', () => {
  const same = [
    ['timelinePage', 'background'], ['timelineText', 'text'], ['timelineText', 'textStrong'],
    ['timelineMuted', 'textMuted'], ['timelinePanel', 'surface'], ['timelineSurface', 'card'], ['timelineLine', 'line'],
  ];
  it.each(same)('%s on Dark is %s on Dark', (a, b) => {
    expect(norm(palettes.dark[a])).toBe(norm(palettes.dark[b]));
  });
  it('the Timeline roles keep today\'s Timeline value on White (FR-002)', () => {
    expect(palettes.white.timelinePage).toBe('#0a1424');
    expect(palettes.white.timelineText).toBe('#e8eef7');
    expect(palettes.white.timelinePanel).toBe('#16263f');
    expect(palettes.white.timelineSurface).toBe('#1b2638');
  });
});

describe('the Timeline screen', () => {
  it.each(['white', 'dark'])('years list on %s: readable, no white box, page is the Timeline blue', async (look) => {
    const tree = await openScreen(look);
    const found = scan(tree, look);
    expect(found.texts.length).toBeGreaterThan(3);
    expect(unreadable(found, 3).filter((m) => !/chevron/.test(m))).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
    expect(faintFills(found)).toEqual([]);
    expect(norm(rootStyle(tree).backgroundColor)).toBe('#0a1424');
  });

  it.each(['white', 'dark'])('a year page on %s: readable, no white box, no faint fill', async (look) => {
    const tree = await openYear(look);
    const found = scan(tree, look);
    expect(found.texts.some((t) => /Grandma/.test(t.text))).toBe(true);
    // The disabled year arrow (no later year) is deliberately dim: today's #4a5a72 on both looks.
    expect(unreadable(found, 3).filter((m) => !/chevron/.test(m))).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found)).toEqual([]);
    expect(faintFills(found)).toEqual([]);
  });

  it('the same page uses only palette values on White, and the Dark page matches the app\'s Dark page', async () => {
    const white = scan(await openYear('white'), 'white');
    const dark = scan(await openYear('dark'), 'dark');
    const vals = new Set(Object.values(palettes.white).map(norm));
    // every background drawn on White is a palette White value or a photo/transparent stand-in
    white.backgrounds.forEach((b) => expect(vals.has(norm(b)) || norm(b) === 'transparent').toBe(true));
    expect(white.texts.map((t) => t.text)).toEqual(dark.texts.map((t) => t.text));
    dark.backgrounds.forEach((b) => expect(norm(b)).not.toBe('#ffffff'));
  });

  it('the Dark link and button text is the app-wide primary text, not the White-only blue', async () => {
    const found = scan(await openYear('dark'), 'dark');
    const links = found.texts.filter((t) => norm(t.colour) === norm(palettes.dark.primaryText));
    expect(links.length).toBeGreaterThan(0);
    expect(found.texts.some((t) => norm(t.colour) === '#4361ee')).toBe(false);
  });
});

describe('pieces', () => {
  it.each(['white', 'dark'])('the map pin on %s keeps its blue/grey and white ring', async (look) => {
    const tree = await renderLook(<YearMapPin name="Amman" current />, look);
    const dot = tree.root.findByProps({ testID: 'year-map-pin-dot' });
    const flat = StyleSheet.flatten(dot.props.style);
    expect(norm(flat.backgroundColor)).toBe('#4361ee');
    expect(norm(flat.borderColor)).toBe('#ffffff');
    const other = (await renderLook(<YearMapPin name="Amman" />, look)).root.findByProps({ testID: 'year-map-pin-dot' });
    expect(norm(StyleSheet.flatten(other.props.style).backgroundColor)).toBe('#8e8e93');
  });

  it.each(['white', 'dark'])('the shared travel heading follows the look (%s)', async (look) => {
    let got;
    const Probe = () => { got = useTravelHeadingStyle(); return null; };
    await renderLook(<Probe />, look);
    expect(norm(got.color)).toBe(norm(palettes[look].timelineMuted));
    expect(got.textTransform).toBe('uppercase');
  });
});

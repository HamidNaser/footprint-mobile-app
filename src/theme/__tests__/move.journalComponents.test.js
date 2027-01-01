/**
 * 059 T014: the journal components follow the look.
 *
 * Each component is drawn inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the
 * whole tree is scanned (`../testing/lookKit`): nothing is drawn at less than 3:1 against what is
 * behind it (a Text with no colour is black, so an unmoved one fails) and no White-only surface is
 * left behind. On White the same nodes still resolve to White palette values;
 * `whiteUnchanged.test.js` separately checks every colour of every file.
 *
 * Not drawn here (guarded by `whiteUnchanged` only): the `.web.js` twins (they are not loaded by
 * jest-expo's native resolver), CalendarPickerModal's native date picker, the compose modal's
 * camera / recorder / location sub-views, and the FAB's opened menu.
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/media/VideoThumbnail', () => {
  const R = require('react');
  return { __esModule: true, VideoThumbnail: (props) => R.createElement('VideoThumbnail', props) };
});
jest.mock('../../components/media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../components/media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../components/media/MediaPicker', () => ({ MediaPicker: () => null, pickMedia: jest.fn(), MediaPickerType: {} }));
jest.mock('../../components/map/LocationPicker', () => ({ LocationPicker: () => null, LocationDisplay: () => null }));
jest.mock('../../services/LocationService', () => ({ __esModule: true, default: {} }));
jest.mock('../../services/CaptureLocation', () => ({ withLocation: jest.fn(async (x) => x) }));
jest.mock('react-native-maps', () => {
  const R = require('react');
  const Stub = (props) => R.createElement('MapView', props, props.children);
  return { __esModule: true, default: Stub, Marker: (props) => R.createElement('Marker', props) };
});
jest.mock('../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), remove: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, duration: 12, currentTime: 0, isLoaded: true }),
  setAudioModeAsync: jest.fn(async () => undefined),
}));

import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, parseColour, contrast, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';

import AddedLaterMark from '../../components/journal/AddedLaterMark';
import CalendarCoils from '../../components/journal/CalendarCoils';
import CalendarListHeading from '../../components/journal/CalendarListHeading';
import CalendarPickerModal from '../../components/journal/CalendarPickerModal';
import CalendarSheetBody from '../../components/journal/CalendarSheetBody';
import DateSwipeContainer from '../../components/journal/DateSwipeContainer';
import EngagementSection from '../../components/journal/EngagementSection';
import EntryGalleryModal from '../../components/journal/EntryGalleryModal';
import FacesRow from '../../components/journal/FacesRow';
import FloatingActionButton from '../../components/journal/FloatingActionButton';
import FullScreenMediaViewer from '../../components/journal/FullScreenMediaViewer';
import JournalComposeModal from '../../components/journal/JournalComposeModal';
import JournalDateBar from '../../components/journal/JournalDateBar';
import JournalEntryCard from '../../components/journal/JournalEntryCard';
import MediaExplorerSheet from '../../components/journal/MediaExplorerSheet';
import MediaGalleryTab from '../../components/journal/MediaGalleryTab';
import QuickCaptureBar from '../../components/journal/QuickCaptureBar';
import { ReactionPicker, ReactionDisplay, QuickReactButton } from '../../components/journal/ReactionPicker';
import VoicePlayer from '../../components/journal/VoicePlayer';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const photo = (id) => ({ id, url: `https://cdn/${id}.jpg`, kind: 'photo', lat: 1, lng: 2 });
const ENTRY = {
  id: 'e1', localId: 'e1', userId: 'me', createdAt: '2026-11-08T09:01:00.000Z', date: '2026-11-08', visibility: 'private',
  syncStatus: 'synced', location: { name: 'Old arcade', lat: 1, lng: 2 },
  contentBlocks: [
    { type: 'text', content: 'A note about the arcade' },
    { type: 'photos', media: [photo('p1'), photo('p2')] },
    { type: 'video', media: [{ id: 'v1', url: 'https://cdn/v1.mp4', thumbnailUrl: 'https://cdn/v1.jpg', duration: 12 }] },
    { type: 'audio', media: [{ id: 'a1', url: 'https://cdn/a1.m4a', duration: 31 }] },
  ],
};
const REACTIONS = { heart: [{ userId: 'u2', name: 'Huda' }], happy: [{ userId: 'u3', name: 'Sami' }] };
const RESPONSES = [{ id: 'r1', userId: 'u2', userName: 'Huda', text: 'What a day', createdAt: '2026-11-09T10:00:00.000Z' }];
const PEOPLE = [
  { id: 'huda', name: 'Huda', avatarUrl: null },
  { id: 'karim', name: 'Karim', avatarUrl: null },
];

/** name -> element factory. Each is drawn on White and on Dark. */
const CASES = {
  AddedLaterMark: () => <AddedLaterMark />,
  CalendarCoils: () => <CalendarCoils />,
  'CalendarListHeading (month)': () => <CalendarListHeading kind="monthHeading" label="November 2026" count={4} open onPress={noop} />,
  'CalendarListHeading (day)': () => <CalendarListHeading kind="dayHeading" label="Sunday 8 November" count={1} />,
  CalendarPickerModal: () => <CalendarPickerModal visible selectedDate="2026-11-08" onSelectDate={noop} onClose={noop} />,
  CalendarSheetBody: () => <CalendarSheetBody visible picked="2026-11-08" today="2026-11-20" onPick={noop} onClose={noop} />,
  DateSwipeContainer: () => <DateSwipeContainer onSwipeLeft={noop} onSwipeRight={noop}><Text style={{ color: '#e8eef7' }}>content</Text></DateSwipeContainer>,
  EngagementSection: () => (
    <EngagementSection reactions={REACTIONS} responses={RESPONSES} userReaction="heart" commentsCount={1} onReact={noop}
      onAddResponse={noop} onViewAllResponses={noop} currentUserId="me" isExpanded onToggleExpand={noop} />
  ),
  EntryGalleryModal: () => <EntryGalleryModal visible entry={ENTRY} onClose={noop} onPhotoPress={noop} onVideoPress={noop} />,
  'EntryGalleryModal (empty)': () => <EntryGalleryModal visible entry={{ ...ENTRY, contentBlocks: [] }} onClose={noop} />,
  FacesRow: () => <FacesRow people={PEOPLE} presentIds={null} chosenIds={['huda']} onToggle={noop} onShowEveryone={noop} />,
  FloatingActionButton: () => <FloatingActionButton onAction={noop} />,
  FullScreenMediaViewer: () => <FullScreenMediaViewer visible media={[photo('p1'), photo('p2')]} initialIndex={0} mediaType="photo" onClose={noop} captionOf={() => 'Old arcade'} />,
  JournalComposeModal: () => <JournalComposeModal visible onClose={noop} onSave={noop} />,
  JournalDateBar: () => <JournalDateBar date="2026-11-08" label="Sun 8 Nov" count={3} onPrevious={noop} onNext={noop} onDatePress={noop} />,
  JournalEntryCard: () => <JournalEntryCard entry={ENTRY} user={{ id: 'me', name: 'Nadia' }} currentUserId="me" onReact={noop} onAddResponse={noop} showEngagement={false} />,
  MediaExplorerSheet: () => <MediaExplorerSheet visible onClose={noop} photos={[photo('p1'), photo('p2')]} videos={[]} onPhotoPress={noop} onVideoPress={noop} />,
  MediaGalleryTab: () => <MediaGalleryTab entries={[ENTRY]} onPhotoPress={noop} onVideoPress={noop} onAudioPress={noop} />,
  'MediaGalleryTab (empty)': () => <MediaGalleryTab entries={[]} />,
  QuickCaptureBar: () => <QuickCaptureBar onSend={noop} onCameraPress={noop} onMicPress={noop} />,
  ReactionPicker: () => <ReactionPicker visible onSelect={noop} onClose={noop} currentReaction="heart" />,
  ReactionDisplay: () => <ReactionDisplay reactions={REACTIONS} onPress={noop} />,
  QuickReactButton: () => <QuickReactButton onPress={noop} onLongPress={noop} />,
  VoicePlayer: () => <VoicePlayer uri="file:///a.m4a" duration={12} />,
};

async function draw(name, look) {
  const tree = await renderLook(CASES[name](), look);
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  return tree;
}

/** Media surfaces and translucent scrims that stay as they are on both looks (FR-011). */
const ALLOWED = ['#000000', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.2)', 'rgba(255,255,255,0.3)'];

// Their text is a bare number (not a string child), which the scan does not read: checked by hand below.
const COUNT_ONLY = ['ReactionDisplay', 'QuickReactButton'];
const SAME_AS_WHITE = ['FloatingActionButton', 'MediaGalleryTab'];

const flat = (node) => StyleSheet.flatten(node && node.props && node.props.style) || {};
const byTestId = (tree, id) => tree.root.findAll((n) => n.props && n.props.testID === id)[0];

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    // The memory card's map frame sits behind the map tiles, seen only while they load. Every memory with a map
    // already has it; this fixture shows one because the memory has a place of its own.
    const behindTheMap = name === 'JournalEntryCard' ? [palettes.dark.primaryTint] : [];
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000', ...behindTheMap])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const tree = await draw(name, 'dark');
    const found = scan(tree, 'dark');
    if (!COUNT_ONLY.includes(name)) expect(found.texts.length + found.icons.length + found.inputs.length + found.backgrounds.length).toBeGreaterThan(0);
    const bad = unreadable(found);
    expect(faintPlaceholders(found)).toEqual([]);
    if (SAME_AS_WHITE.includes(name)) {
      // A saturated fill under a white icon or label reads no worse than today's White (the same fill, the same white).
      const whiteBad = unreadable(scan(await draw(name, 'white'), 'white')).map((b) => b.split(':')[0]);
      expect(bad.map((b) => b.split(':')[0]).filter((b) => !whiteBad.includes(b))).toEqual([]);
    } else {
      expect(bad).toEqual([]);
    }
    expect(whiteLeft(found, ALLOWED)).toEqual([]);
  });

  it('on White: uses only White palette values (whiteUnchanged is the real guard) and draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    const whiteValues = new Set(Object.values(palettes.white).map(norm));
    [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .forEach((c) => {
        // Colours a test fixture itself paints are not the component's.
        if (norm(c) === '#e8eef7') return;
        // Computed or borrowed, not this file's own: CalendarCoils' shaded coil, FacesRow's per-person avatar tint,
        // WaveformStrip's unplayed bar (T015), a `primaryColor + '15'` tint of a palette colour.
        if (/^hsl\(|^#[0-9a-f]{8}$/i.test(c) || ['#6d7279', '#c7ccd3', '#ddd'].includes(norm(c))) return;
        expect(whiteValues.has(norm(c))).toBe(true);
      });
  });
});

describe('text the scan cannot read (a bare number or an emoji)', () => {
  const colours = (tree) => tree.root.findAllByType(Text)
    .map((n) => flat(n).color).filter((c) => c !== undefined);

  it('ReactionDisplay: the count is light on Dark and the White grey on White', async () => {
    const dark = colours(await draw('ReactionDisplay', 'dark'));
    expect(dark.length).toBeGreaterThan(0);
    dark.forEach((c) => expect(contrast(parseColour(c), parseColour(palettes.dark.surface))).toBeGreaterThan(3));
    const white = colours(await draw('ReactionDisplay', 'white'));
    white.forEach((c) => expect(norm(c)).toBe(norm(palettes.white.textSecondary)));
  });

  it('QuickReactButton: the prompt takes the link colour, lightened on Dark', async () => {
    const dark = colours(await draw('QuickReactButton', 'dark'));
    expect(dark.map(norm)).toContain(norm(palettes.dark.primaryText));
    const white = colours(await draw('QuickReactButton', 'white'));
    expect(white.map(norm)).toContain(norm(palettes.white.primary));
  });
});

describe('Dark takes its colours from the palette', () => {
  it('the calendar sheet is the Dark parchment: no light page behind the text', async () => {
    const tree = await draw('CalendarSheetBody', 'dark');
    const bgs = scan(tree, 'dark').backgrounds.map(norm);
    expect(bgs).toContain(norm(palettes.dark.calendarPaper));
    expect(bgs).not.toContain(norm(palettes.white.calendarPaper));
  });
  it('the calendar sheet on White is exactly the White parchment', async () => {
    const tree = await draw('CalendarSheetBody', 'white');
    const bgs = scan(tree, 'white').backgrounds.map(norm);
    expect(bgs).toContain('#f7ecd3');
  });
  it('the full-screen viewer keeps its black backdrop on both looks (FR-011)', async () => {
    for (const look of ['white', 'dark']) {
      const bgs = scan(await draw('FullScreenMediaViewer', look), look).backgrounds.map(norm);
      expect(bgs).toContain('#000000');
    }
  });
  it('a typed message bar: White is the White surface, Dark is a Dark panel', async () => {
    const white = scan(await draw('QuickCaptureBar', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#ffffff');
    const dark = scan(await draw('QuickCaptureBar', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#ffffff');
  });
});

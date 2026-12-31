/**
 * 070 T047 -- the full-screen "Add a memory" for an event (FR-001, FR-002, FR-003, FR-008,
 * US1-AS1/AS2/AS3/AS5, SC-001, R6). Picture: a-p-add / a-p-added. Online only, like PlaceMemoryScreen:
 * the typed memory is created private through JournalApi.createEntry, dated the event's calendar day,
 * media goes through MediaApi.uploadMedia, then the event link is added. Every call is mocked.
 *
 * T012b finding (for the T048 block below): the period response carries no "sealed" mark, so nothing
 * can be filtered as sealed on the phone; the server's 400 `sealed_memory` on add is the only guard and
 * the page says "That memory cannot be kept with an event." without leaving the screen.
 */

import React from 'react';
import { create, act } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import AddEventMemoryScreen from '../AddEventMemoryScreen';
import JournalApi from '../../api/JournalApi';
import MediaApi from '../../api/MediaApi';
import SettingsService from '../../services/SettingsService';
import { getPeriod } from '../../services/JournalCalendarService';
import { EventsApi } from '../../api';
import { pickMedia } from '../../components/media/MediaPicker';

global.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text: T } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(T, null, name ?? '');
  return { Ionicons: Icon };
});
jest.mock('../../components/media/AudioRecorder', () => {
  const ReactLib = require('react');
  const { TouchableOpacity: TO, Text: T } = require('react-native');
  return {
    AudioRecorder: ({ onRecordingComplete }) => ReactLib.createElement(
      TO,
      { testID: 'mock-audio-complete', onPress: () => onRecordingComplete({ uri: 'file://voice.m4a', duration: 7, type: 'audio', mimeType: 'audio/m4a' }) },
      ReactLib.createElement(T, null, 'complete'),
    ),
  };
});
jest.mock('../../components/media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../components/media/MediaPicker', () => ({ pickMedia: jest.fn(), MediaPickerType: { ALL: 'all' } }));
jest.mock('../../components/media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' }, accessToken: 'tok' }) }));
jest.mock('../../services/SettingsService', () => ({ __esModule: true, default: { getOrCreateDefaultJournal: jest.fn() } }));
jest.mock('../../api/JournalApi', () => ({ __esModule: true, default: { createEntry: jest.fn() } }));
jest.mock('../../api/MediaApi', () => ({ __esModule: true, default: { uploadMedia: jest.fn() } }));
jest.mock('../../services/JournalCalendarService', () => ({ getPeriod: jest.fn() }));
jest.mock('../../api', () => ({
  EventsApi: { addEventMemories: jest.fn(), previewEventMemories: jest.fn() },
}));

const mockNavigation = { replace: jest.fn(), goBack: jest.fn(), getState: () => ({ routeNames: ['AddEventMemory', 'EventMemories'] }) };
let mockParams;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ params: mockParams }),
}));

// 2026-08-15 18:00 local: the event's calendar day is 2026-08-15 whatever the time zone.
const EVENT = {
  id: 'ev1',
  title: "Grandpa Yusuf's 80th",
  date: new Date(2026, 7, 15, 18, 0).toISOString(),
  status: 'published',
  host: { id: 'host', name: 'Rana' },
  guests: [
    { id: 'me', name: 'Me', status: 'going' },
    { id: 'g1', name: 'Sami', status: 'going' },
    { id: 'g2', name: 'Layla', status: 'cant_go' },
  ],
};

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.join('') : n.props.children);
const texts = (tree) => tree.root.findAllByType(Text).map(textOf).filter((v) => typeof v === 'string');
const buttonWith = (tree, label) => tree.root.findAllByType(TouchableOpacity)
  .find((b) => b.findAllByType(Text).some((t) => textOf(t) === label));
const press = async (tree, label) => {
  const b = buttonWith(tree, label);
  if (!b) throw new Error(`no button "${label}"`);
  await act(async () => { await b.props.onPress(); });
};
const typeText = async (tree, value) => {
  const input = tree.root.findAllByType(TextInput)[0];
  await act(async () => { input.props.onChangeText(value); });
};

const render = async (params = { eventId: 'ev1', event: EVENT }) => {
  mockParams = params;
  let tree;
  await act(async () => { tree = create(<AddEventMemoryScreen />); });
  return tree;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = undefined;
  getPeriod.mockResolvedValue([]);
  EventsApi.previewEventMemories.mockResolvedValue([]);
  EventsApi.addEventMemories.mockResolvedValue(['new1']);
  SettingsService.getOrCreateDefaultJournal.mockResolvedValue('journal-1');
  JournalApi.createEntry.mockResolvedValue({ type: 'created', data: { id: 'new1' }, serverId: 'new1' });
  MediaApi.uploadMedia.mockImplementation(async ({ localUri, type }) => ({ mediaId: `m-${localUri}`, url: `https://cdn/${type}/${localUri}` }));
});

describe('what the page shows (US1-AS1, US1-AS2, FR-002)', () => {
  it('is titled "Add a memory" with the event name, the box, the media button and "Who can see it"', async () => {
    const tree = await render();
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining([
      'Add a memory', "Grandpa Yusuf's 80th", 'Photos, video or recording',
      'Who can see it', 'Everyone invited', 'Only me', 'Choose people', 'Add to this event',
    ]));
    expect(tree.root.findAllByType(TextInput)[0].props.placeholder).toBe('What do you remember?');
  });

  it('chooses "Everyone invited" first', async () => {
    const tree = await render();
    expect(buttonWith(tree, 'Everyone invited').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(buttonWith(tree, 'Only me').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it('keeps "Add to this event" off until there are words, media or a ticked memory', async () => {
    const tree = await render();
    expect(buttonWith(tree, 'Add to this event').props.disabled).toBe(true);
    await typeText(tree, 'The cake');
    expect(buttonWith(tree, 'Add to this event').props.disabled).toBe(false);
  });
});

describe('adding a typed memory (US1-AS3, FR-003, R6)', () => {
  it('creates it private, dated the event day (a civil date), then keeps it with the event and opens the list with it on top', async () => {
    const tree = await render();
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');

    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    const entry = JournalApi.createEntry.mock.calls[0][0];
    expect(entry.date).toBe('2026-08-15');
    expect(entry.visibility).toBe('private');
    expect(entry.journalId).toBe('journal-1');
    expect(JSON.stringify(entry.contentBlocks)).toContain('The cake');
    expect(EventsApi.addEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['new1'], audience: 'everyone_invited', chosenIds: [] });
    expect(mockNavigation.replace).toHaveBeenCalledWith('EventMemories', { eventId: 'ev1', event: EVENT, highlightEntryId: 'new1' });
  });

  it("dates the memory and the saved-that-day list by the Hub's civil event date (C2), in any zone", async () => {
    const tree = await render({ eventId: 'ev1', event: { ...EVENT, date: '2026-12-06' } });
    expect(getPeriod).toHaveBeenCalledWith('tok', expect.objectContaining({ from: '2026-12-06', to: '2026-12-06' }));
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry.mock.calls[0][0].date).toBe('2026-12-06');
  });

  it('sends the chosen audience: "Only me" with no names', async () => {
    const tree = await render();
    await typeText(tree, 'x');
    await press(tree, 'Only me');
    await press(tree, 'Add to this event');
    expect(EventsApi.addEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['new1'], audience: 'only_me', chosenIds: [] });
  });

  it('uploads a picked photo through MediaApi before creating the memory', async () => {
    pickMedia.mockResolvedValue([{ uri: 'file://a.jpg', type: 'image', width: 10, height: 10 }]);
    const tree = await render();
    await press(tree, 'Photos, video or recording');
    await press(tree, 'Add to this event');
    expect(MediaApi.uploadMedia).toHaveBeenCalledWith(expect.objectContaining({ localUri: 'file://a.jpg', type: 'image' }));
    expect(JSON.stringify(JournalApi.createEntry.mock.calls[0][0].contentBlocks)).toContain('https://cdn/image/file://a.jpg');
    expect(EventsApi.addEventMemories).toHaveBeenCalled();
  });
});

describe('"Choose people" (US1-AS5, FR-008)', () => {
  it('offers the host and the guests, never the author', async () => {
    const tree = await render();
    await press(tree, 'Choose people');
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining(['Rana', 'Sami', 'Layla']));
    expect(t).not.toContain('Me');
  });

  it('offers only the guests when the author is the host', async () => {
    const tree = await render({ eventId: 'ev1', event: { ...EVENT, host: { id: 'me', name: 'Me' }, guests: EVENT.guests.filter((g) => g.id !== 'me') } });
    await press(tree, 'Choose people');
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining(['Sami', 'Layla']));
    expect(t).not.toContain('Rana');
  });

  it('sends the ticked names as chosen, and cannot add with none', async () => {
    const tree = await render();
    await typeText(tree, 'x');
    await press(tree, 'Choose people');
    expect(buttonWith(tree, 'Add to this event').props.disabled).toBe(true);
    await press(tree, 'Sami');
    await press(tree, 'Add to this event');
    expect(EventsApi.addEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['new1'], audience: 'chosen', chosenIds: ['g1'] });
  });
});

describe('a failed add keeps the text and the created memory (R6)', () => {
  it('says so, keeps the text, and a retry adds the link without creating a second memory', async () => {
    EventsApi.addEventMemories.mockRejectedValueOnce(new Error('network'));
    const tree = await render();
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');

    expect(texts(tree)).toContain('Not added. Your words are still here.');
    expect(tree.root.findAllByType(TextInput)[0].props.value).toBe('The cake');
    expect(mockNavigation.replace).not.toHaveBeenCalled();

    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    expect(EventsApi.addEventMemories).toHaveBeenCalledTimes(2);
    expect(EventsApi.addEventMemories).toHaveBeenLastCalledWith('ev1', { entryIds: ['new1'], audience: 'everyone_invited', chosenIds: [] });
    expect(mockNavigation.replace).toHaveBeenCalledWith('EventMemories', expect.objectContaining({ highlightEntryId: 'new1' }));
  });

  it('a failed media upload says so, keeps the text, creates nothing, and a retry succeeds', async () => {
    pickMedia.mockResolvedValue([{ uri: 'file://a.jpg', type: 'image' }]);
    MediaApi.uploadMedia.mockRejectedValueOnce(new Error('offline'));
    const tree = await render();
    await typeText(tree, 'The cake');
    await press(tree, 'Photos, video or recording');
    await press(tree, 'Add to this event');

    expect(texts(tree)).toContain('Not added. Your words are still here.');
    expect(tree.root.findAllByType(TextInput)[0].props.value).toBe('The cake');
    expect(JournalApi.createEntry).not.toHaveBeenCalled();
    expect(EventsApi.addEventMemories).not.toHaveBeenCalled();

    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    expect(EventsApi.addEventMemories).toHaveBeenCalledTimes(1);
  });

  it('a failed create keeps the text and a retry creates once', async () => {
    JournalApi.createEntry.mockRejectedValueOnce(new Error('500'));
    const tree = await render();
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');
    expect(texts(tree)).toContain('Not added. Your words are still here.');
    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry).toHaveBeenCalledTimes(2);
    expect(EventsApi.addEventMemories).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------------------------
// 070 T048 -- keeping memories already saved that day (US2, FR-003, FR-005, FR-006, SC-002, R5, R18).
//
// T012b finding: the server's period response carries NO sealed mark, so the phone cannot filter a
// sealed memory out of the list; nothing is filtered as sealed. The guard is the server's 400
// `sealed_memory` on add, and the page then says "That memory cannot be kept with an event." and stays.
// ---------------------------------------------------------------------------------------------

const memory = (id, text, hour, minute, extra = {}) => ({
  serverId: id,
  date: '2026-08-15',
  createdAt: new Date(2026, 7, 15, hour, minute).getTime(),
  contentBlocks: [
    ...(extra.photo ? [{ id: `${id}p`, type: 'photos', media: [{ id: `${id}m`, serverUrl: extra.photo, thumbnailUrl: null }] }] : []),
    { id: `${id}t`, type: 'text', content: text, media: [] },
  ],
});
const SAVED = [
  memory('s1', 'Cake time', 14, 10, { photo: 'https://cdn/cake.jpg' }),
  memory('s2', 'Grandpa and the cousins', 15, 5),
  memory('s3', 'Table by the window', 13, 20),
];
const preview = (rows) => rows.map(([entryId, newlySeeing, alreadyKept = false]) => ({ entryId, newlySeeing, alreadyKept }));

describe('the list of memories saved that day (US2-AS1, AS2, R18)', () => {
  it('asks the server period call for my memories on the event day only', async () => {
    await render();
    expect(getPeriod).toHaveBeenCalledWith('tok', expect.objectContaining({ authorIds: ['me'], from: '2026-08-15', to: '2026-08-15' }));
  });

  it('lists each with its first words and its time, and leaves out the heading when none', async () => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 0], ['s3', 0]]));
    const tree = await render();
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining(['Or add ones you already saved that day', 'Cake time', 'Grandpa and the cousins', 'Table by the window']));
    expect(t.some((v) => /2:10\s?PM/.test(v))).toBe(true);
    expect(t.some((v) => /3:05\s?PM/.test(v))).toBe(true);

    getPeriod.mockResolvedValue([]);
    const empty = await render();
    expect(texts(empty)).not.toContain('Or add ones you already saved that day');
    expect(texts(empty)).toContain('Add to this event');
  });

  it('does not offer a memory the period call dates another day (a month-dated one)', async () => {
    getPeriod.mockResolvedValue([{ ...SAVED[1], date: '2026-08-01' }, SAVED[0]]);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0]]));
    const t = texts(await render());
    expect(t).toContain('Cake time');
    expect(t).not.toContain('Grandpa and the cousins');
  });

  it('calls the preview on opening with everyone invited, and does not offer one already kept with this event', async () => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0, true], ['s2', 0], ['s3', 0]]));
    const t = texts(await render());
    expect(EventsApi.previewEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['s1', 's2', 's3'], audience: 'everyone_invited', chosenIds: [] });
    expect(t).not.toContain('Cake time');
    expect(t).toEqual(expect.arrayContaining(['Grandpa and the cousins', 'Table by the window']));
  });

  it('a memory already in ANOTHER event is still offered (it is not marked kept here)', async () => {
    getPeriod.mockResolvedValue([SAVED[1]]);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s2', 3, false]]));
    expect(texts(await render())).toContain('Grandpa and the cousins');
  });

  it('when the list cannot be checked it offers nothing and says so, never a guess', async () => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockRejectedValue(new Error('503'));
    const t = texts(await render());
    expect(t).not.toContain('Cake time');
    expect(t).toContain('Saved memories could not be loaded.');
  });
});

describe('ticking and adding saved memories (US2-AS3, SC-002)', () => {
  beforeEach(() => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 2], ['s3', 1]]));
  });

  it('keeps every ticked memory, and the typed words as one more', async () => {
    EventsApi.addEventMemories.mockResolvedValue(['new1', 's2', 's3']);
    const tree = await render();
    await press(tree, 'Grandpa and the cousins');
    await press(tree, 'Table by the window');
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');
    expect(EventsApi.addEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['new1', 's2', 's3'], audience: 'everyone_invited', chosenIds: [] });
  });

  it('adds only ticked memories without creating a new one when nothing is typed', async () => {
    const tree = await render();
    await press(tree, 'Cake time');
    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry).not.toHaveBeenCalled();
    expect(EventsApi.addEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['s1'], audience: 'everyone_invited', chosenIds: [] });
    expect(mockNavigation.replace).toHaveBeenCalledWith('EventMemories', { eventId: 'ev1', event: EVENT, highlightEntryId: 's1' });
  });

  it('unticking takes a memory out of the add', async () => {
    const tree = await render();
    await press(tree, 'Cake time');
    await press(tree, 'Cake time');
    expect(buttonWith(tree, 'Add to this event').props.disabled).toBe(true);
  });
});

describe('"N more people will see it" (US2-AS4, FR-006)', () => {
  beforeEach(() => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 3], ['s3', 2]]));
  });
  const moreLine = (tree) => texts(tree).find((v) => /will see it/.test(v));

  it('is left out when nothing is ticked and when the ticked ones add nobody (zero)', async () => {
    const tree = await render();
    expect(moreLine(tree)).toBeUndefined();
    await press(tree, 'Cake time');
    expect(moreLine(tree)).toBeUndefined();
  });

  it('says how many more will see the ticked memories', async () => {
    const tree = await render();
    await press(tree, 'Grandpa and the cousins');
    expect(moreLine(tree)).toBe('3 more people will see it');
    await press(tree, 'Table by the window');
    expect(moreLine(tree)).toBe('5 more people will see it');
  });

  it('says "1 more person will see it" for one', async () => {
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 1], ['s3', 0]]));
    const tree = await render();
    await press(tree, 'Grandpa and the cousins');
    expect(moreLine(tree)).toBe('1 more person will see it');
  });

  it('asks again when the choice changes to people, and not for "Only me" (nobody newly sees it)', async () => {
    const tree = await render();
    await press(tree, 'Grandpa and the cousins');
    EventsApi.previewEventMemories.mockClear();
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 1], ['s3', 0]]));
    await press(tree, 'Choose people');
    expect(EventsApi.previewEventMemories).not.toHaveBeenCalled(); // no names yet: not a real choice
    await press(tree, 'Sami');
    expect(EventsApi.previewEventMemories).toHaveBeenCalledWith('ev1', { entryIds: ['s1', 's2', 's3'], audience: 'chosen', chosenIds: ['g1'] });
    expect(moreLine(tree)).toBe('1 more person will see it');
    EventsApi.previewEventMemories.mockClear();
    await press(tree, 'Only me');
    expect(EventsApi.previewEventMemories).not.toHaveBeenCalled();
    expect(moreLine(tree)).toBeUndefined();
  });
});

describe('a sealed memory (T012b: the period response has no sealed mark)', () => {
  it('a 400 sealed_memory on add says so and the page stays with everything ticked and typed', async () => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 0], ['s3', 0]]));
    const err = Object.assign(new Error('sealed'), { status: 400, code: 'sealed_memory' });
    EventsApi.addEventMemories.mockRejectedValueOnce(err);
    const tree = await render();
    await press(tree, 'Cake time');
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');

    expect(texts(tree)).toContain('That memory cannot be kept with an event.');
    expect(mockNavigation.replace).not.toHaveBeenCalled();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(TextInput)[0].props.value).toBe('The cake');
    expect(buttonWith(tree, 'Add to this event').props.disabled).toBe(false);
  });
});

describe('a voice recording (FR-002)', () => {
  const record = async (tree) => {
    await press(tree, 'Record a voice note');
    const done = tree.root.findAll((n) => n.props?.testID === 'mock-audio-complete' && typeof n.props.onPress === 'function')[0];
    await act(async () => { done.props.onPress(); });
  };

  it('uploads the recording and includes it in the created memory', async () => {
    const tree = await render();
    await record(tree);
    await press(tree, 'Add to this event');
    expect(MediaApi.uploadMedia).toHaveBeenCalledWith(expect.objectContaining({ localUri: 'file://voice.m4a', type: 'audio' }));
    expect(JSON.stringify(JournalApi.createEntry.mock.calls[0][0].contentBlocks)).toContain('https://cdn/audio/file://voice.m4a');
  });

  it('a retry after a failed add neither uploads it again nor creates a second memory', async () => {
    EventsApi.addEventMemories.mockRejectedValueOnce(new Error('network'));
    const tree = await render();
    await record(tree);
    await press(tree, 'Add to this event');
    await press(tree, 'Add to this event');
    expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(1);
    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    expect(EventsApi.addEventMemories).toHaveBeenCalledTimes(2);
  });
});

describe('retry after the input is cleared, and plain error lines', () => {
  it('still adds the created memory when the text was cleared after a failed add', async () => {
    EventsApi.addEventMemories.mockRejectedValueOnce(new Error('network'));
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 0], ['s3', 0]]));
    const tree = await render();
    await typeText(tree, 'The cake');
    await press(tree, 'Add to this event');
    await typeText(tree, '');
    await press(tree, 'Add to this event');
    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    expect(EventsApi.addEventMemories).toHaveBeenLastCalledWith('ev1', { entryIds: ['new1'], audience: 'everyone_invited', chosenIds: [] });
  });

  it('400 not_a_guest has its own line', async () => {
    EventsApi.addEventMemories.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 400, code: 'not_a_guest' }));
    const tree = await render();
    await typeText(tree, 'x');
    await press(tree, 'Add to this event');
    expect(texts(tree)).toContain('Someone you chose is no longer on the guest list.');
  });

  it('503 relationships_unavailable has its own line', async () => {
    EventsApi.addEventMemories.mockRejectedValueOnce(Object.assign(new Error('x'), { status: 503, code: 'relationships_unavailable' }));
    const tree = await render();
    await typeText(tree, 'x');
    await press(tree, 'Add to this event');
    expect(texts(tree)).toContain('Could not check the guest list. Nothing was shared.');
  });

  it('does not say "Your words are still here" when nothing was typed', async () => {
    getPeriod.mockResolvedValue(SAVED);
    EventsApi.previewEventMemories.mockResolvedValue(preview([['s1', 0], ['s2', 0], ['s3', 0]]));
    EventsApi.addEventMemories.mockRejectedValueOnce(new Error('network'));
    const tree = await render();
    await press(tree, 'Cake time');
    await press(tree, 'Add to this event');
    expect(texts(tree)).toContain('Not added.');
    expect(texts(tree)).not.toContain('Not added. Your words are still here.');
  });
});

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
jest.mock('../../components/media/AudioRecorder', () => ({ AudioRecorder: () => null }));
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
    { id: 'g3', name: 'Gone', status: 'going', removed: true },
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
  it('offers the host and the guests, never the author or a removed guest', async () => {
    const tree = await render();
    await press(tree, 'Choose people');
    const t = texts(tree);
    expect(t).toEqual(expect.arrayContaining(['Rana', 'Sami', 'Layla']));
    expect(t).not.toContain('Me');
    expect(t).not.toContain('Gone');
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

/**
 * 053 T015 -- PlaceMemoryScreen: the shared add/answer screen.
 *
 * Mounted through a real `@react-navigation/native-stack`, not in isolation (per the brief for
 * the related T016, applied here too): the point of this screen is what it receives through
 * `route.params` and what it does with `navigation` on save/cancel, and a stood-in navigation
 * object would prove none of that.
 */

// Keeps the real module's other exports (`...actual`): `@react-navigation/elements` reads
// `SafeAreaInsetsContext` directly, and a mock with only the three names a screen uses hands it
// `undefined` there (FamilyStack.test.js found this first).
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    ...actual,
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

// Capture/voice are native and not this screen's own concern -- stood in exactly as
// `JournalComposeModal`'s own tests stand them in. AudioRecorder's stand-in renders a
// pressable (053 review-fix) so a voice-attachment save can be driven the same way the
// gallery button already is below -- `onRecordingComplete` is otherwise unreachable from a
// test, since the real recorder is native.
jest.mock('../../components/media/AudioRecorder', () => {
  const ReactLib = require('react');
  const { TouchableOpacity, Text } = require('react-native');
  return {
    AudioRecorder: ({ onRecordingComplete }) => ReactLib.createElement(
      TouchableOpacity,
      {
        testID: 'mock-audio-recording-complete',
        onPress: () => onRecordingComplete({ uri: 'file://voice.m4a', duration: 7, type: 'audio', mimeType: 'audio/m4a' }),
      },
      ReactLib.createElement(Text, null, 'complete'),
    ),
  };
});
jest.mock('../../components/media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../components/media/MediaPicker', () => ({
  pickMedia: jest.fn(),
  MediaPickerType: { ALL: 'all' },
}));
jest.mock('../../components/media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' }, accessToken: 'tok' }),
}));

// 071 T013: the real 058 sheet is stood in by a recorder -- what matters here is what the screen
// hands it (visible, lockedIds), what it does with its answer, and that nothing is saved on its own.
let mockSheetProps = null;
jest.mock('../../components/capture/SaveAudienceSheet', () => ({
  __esModule: true,
  AUDIENCE_OPTIONS: [{ value: 'immediate_family', label: 'Close family' }],
  peopleCount: (n) => (n === 0 ? 'Nobody yet' : n === 1 ? '1 person' : `${n} people`),
  default: (props) => { mockSheetProps = props; return null; },
}));

jest.mock('../../services/SettingsService', () => ({
  __esModule: true,
  default: { getOrCreateDefaultJournal: jest.fn() },
}));

jest.mock('../../api/JournalApi', () => ({
  __esModule: true,
  default: { createEntry: jest.fn() },
}));

jest.mock('../../api/MediaApi', () => ({
  __esModule: true,
  default: { uploadMedia: jest.fn() },
}));

jest.mock('../../services/MemoryQuestionsService', () => ({
  updateMemoryQuestion: jest.fn(),
}));

jest.mock('../../services/waitingChanged', () => ({
  notifyWaitingChanged: jest.fn(),
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import PlaceMemoryScreen from '../PlaceMemoryScreen';
import { pickMedia } from '../../components/media/MediaPicker';
import SettingsService from '../../services/SettingsService';
import JournalApi from '../../api/JournalApi';
import MediaApi from '../../api/MediaApi';
import { updateMemoryQuestion } from '../../services/MemoryQuestionsService';
import { notifyWaitingChanged } from '../../services/waitingChanged';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Stack = createNativeStackNavigator();

const PLACE = { id: 'niagara', name: 'Niagara Falls', location: { lat: 43.08, lng: -79.07 } };
const ASKER = { userId: 'asker-1', name: 'Omar' };

function Behind() {
  return React.createElement(Text, null, 'Behind');
}

let mounted = [];

const mountStack = async () => {
  const navRef = React.createRef();
  let tree;
  await act(async () => {
    tree = renderer.create(
      React.createElement(
        NavigationContainer,
        { ref: navRef },
        React.createElement(
          Stack.Navigator,
          null,
          React.createElement(Stack.Screen, { name: 'Behind', component: Behind }),
          React.createElement(Stack.Screen, { name: 'PlaceMemory', component: PlaceMemoryScreen }),
        ),
      ),
    );
  });
  mounted.push(tree);
  return { tree, navRef };
};

/** Navigates straight to PlaceMemory with the given params, through the real stack. */
const openPlaceMemory = async (params) => {
  const { tree, navRef } = await mountStack();
  await act(async () => {
    navRef.current.navigate('PlaceMemory', params);
  });
  return { tree, navRef };
};

const flush = () => act(async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
});

const find = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];
const pressable = (tree, testID) => {
  const node = tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
  return node;
};

afterEach(() => {
  act(() => { mounted.forEach((t) => t.unmount()); });
  mounted = [];
  jest.clearAllMocks();
});

beforeEach(() => {
  mockSheetProps = null;
  SettingsService.getOrCreateDefaultJournal.mockResolvedValue('journal-1');
  JournalApi.createEntry.mockResolvedValue({ type: 'created', data: { id: 'e1' }, serverId: 'e1' });
  MediaApi.uploadMedia.mockImplementation(async ({ localUri, type }) => ({
    mediaId: `media-${type}-${localUri}`,
    url: `https://cdn.example/${type}/${localUri.replace('file://', '')}`,
  }));
});

describe('PlaceMemoryScreen: preset and non-editable place', () => {
  it('shows the place (never editable) and pre-fills the date from the year preset', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();

    const placeName = find(tree, 'place-memory-place-name');
    expect(placeName.type).toBe(Text);
    expect(placeName.props.children).toBe('Niagara Falls');

    const dateInput = find(tree, 'place-memory-date-input');
    expect(dateInput.type).toBe(TextInput);
    expect(dateInput.props.value).toBe('2019-01-01');
  });

  it('defaults the date to today when no year preset is given', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE });
    await flush();
    const dateInput = find(tree, 'place-memory-date-input');
    expect(dateInput.props.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('PlaceMemoryScreen: who can see it', () => {
  it('offers the four built-in choices', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    ['private', 'family', 'friends', 'family_friends'].forEach((choice) => {
      expect(find(tree, `place-memory-visibility-${choice}`)).toBeTruthy();
    });
  });

  it('renders a non-removable locked-person slot when one is given', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await flush();
    const slot = find(tree, 'place-memory-locked-person');
    expect(slot).toBeTruthy();
    // No touchable inside it can act on the asker -- "Can't be removed" is text, not a control.
    expect(slot.findAllByType(TouchableOpacity)).toHaveLength(0);
    expect(slot.findAllByType(Text).some((t) => [].concat(t.props.children).join('') === 'Omar')).toBe(true);
  });

  it('renders no locked-person slot when none was given', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    expect(find(tree, 'place-memory-locked-person')).toBeUndefined();
  });

  // T015 review, deferred to T011: with a locked person, `pickedPeopleIds` can never become
  // empty, so the saved audience is always the custom/picked list -- these four built-in chips
  // would otherwise look tappable while never being what gets saved.
  it('with a locked person, every built-in chip is inert, not just Private', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await flush();
    ['private', 'family', 'friends', 'family_friends'].forEach((choice) => {
      const chip = find(tree, `place-memory-visibility-${choice}`);
      expect(chip.props.disabled).toBe(true);
    });
  });

  it('with no locked person, every built-in chip stays tappable', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    ['private', 'family', 'friends', 'family_friends'].forEach((choice) => {
      const chip = find(tree, `place-memory-visibility-${choice}`);
      expect(chip.props.disabled).toBe(false);
    });
  });
});

const openAndFill = async (params) => {
  const { tree } = await openPlaceMemory(params);
  await flush();
  await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('words'); });
  return tree;
};
const save = async (tree) => {
  await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
  await flush();
};
const choose = async (choice) => { await act(async () => { mockSheetProps.onChoose(choice); }); };
const textsOf = (node) => node.findAllByType(Text).map((t) => [].concat(t.props.children).join(''));

describe('PlaceMemoryScreen: the row "A group or specific people" (071 T013)', () => {
  it('shows the four chips and the row, and "Add people" is gone', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    expect(textsOf(tree.root)).toContain('A group or specific people');
    expect(textsOf(tree.root)).not.toContain('Add people');
    expect(find(tree, 'place-memory-add-people-button')).toBeUndefined();
  });

  it('opens the sheet from the row; the sheet is closed until then', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    expect(mockSheetProps.visible).toBe(false);
    await act(async () => { pressable(tree, 'place-memory-audience-row').props.onPress(); });
    expect(mockSheetProps.visible).toBe(true);
  });

  it('chosen people show on the row and are saved as exactly those people', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019 });
    await act(async () => { pressable(tree, 'place-memory-audience-row').props.onPress(); });
    await choose({ visibility: 'custom', sharedWith: ['p1', 'p2'] });
    expect(mockSheetProps.visible).toBe(false);
    expect(textsOf(find(tree, 'place-memory-audience-row'))).toContain('2 people');
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('custom');
    expect(body.sharedWith).toEqual(['p1', 'p2']);
  });

  it('nothing is shared until Save: dismissing the sheet changes nothing and calls no API', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019 });
    await act(async () => { pressable(tree, 'place-memory-audience-row').props.onPress(); });
    await act(async () => { mockSheetProps.onDismiss(); });
    expect(mockSheetProps.visible).toBe(false);
    expect(JournalApi.createEntry).not.toHaveBeenCalled();
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('private');
    expect(body.sharedWith).toBeUndefined();
  });

  it('a choice made in the sheet can be changed back to a chip before Save', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019 });
    await choose({ visibility: 'custom', sharedWith: ['p1'] });
    await act(async () => { pressable(tree, 'place-memory-visibility-friends').props.onPress(); });
    expect(textsOf(find(tree, 'place-memory-audience-row'))).not.toContain('1 person');
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('friends');
    expect(body.sharedWith).toBeUndefined();
  });

  it('a word chosen in the sheet is saved as that word', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019 });
    await choose('family');
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('family');
    expect(body.sharedWith).toBeUndefined();
  });

  it('Close family from the sheet is sent as the named kind', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019 });
    await choose({ audienceKind: 'immediate_family' });
    expect(textsOf(find(tree, 'place-memory-audience-row'))).toContain('Close family');
    await save(tree);
    expect(JournalApi.createEntry.mock.calls[0][0].pendingAudienceKind).toBe('immediate_family');
  });
});

describe('PlaceMemoryScreen: the sheet opens ticked with what the chips show', () => {
  it('the current word: Only me by default, then the chip tapped', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    expect(mockSheetProps.preSelected).toBe('private');
    await act(async () => { pressable(tree, 'place-memory-visibility-friends').props.onPress(); });
    expect(mockSheetProps.preSelected).toBe('friends');
  });

  it('Close family once the sheet chose it', async () => {
    await openAndFill({ place: PLACE, year: 2019 });
    await choose({ audienceKind: 'immediate_family' });
    expect(mockSheetProps.preSelected).toBe('immediate_family');
  });

  it('nothing for chosen people', async () => {
    await openAndFill({ place: PLACE, year: 2019 });
    await choose({ visibility: 'custom', sharedWith: ['p1'] });
    expect(mockSheetProps.preSelected).toBeNull();
  });

  it('nothing with a locked asker (the audience is a people list)', async () => {
    await openPlaceMemory({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await flush();
    expect(mockSheetProps.preSelected).toBeNull();
  });
});

describe('PlaceMemoryScreen: Answer mode keeps the asker locked in (FR-016)', () => {
  it('passes the locked person to the sheet', async () => {
    await openPlaceMemory({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await flush();
    expect(mockSheetProps.lockedIds).toEqual(['asker-1']);
  });

  it('with no locked person, the sheet gets no locked ids', async () => {
    await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    expect(mockSheetProps.lockedIds).toEqual([]);
  });

  it('people chosen come back merged with the asker and are saved with the asker', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await choose({ visibility: 'custom', sharedWith: ['p1', 'asker-1'] });
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('custom');
    expect([...body.sharedWith].sort()).toEqual(['asker-1', 'p1']);
  });

  it('even if the sheet hands up people without the asker, the asker is still saved', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await choose({ visibility: 'custom', sharedWith: ['p1'] });
    await save(tree);
    expect([...JournalApi.createEntry.mock.calls[0][0].sharedWith].sort()).toEqual(['asker-1', 'p1']);
  });

  it('a word chosen in the sheet never drops the asker, and the screen says why it was not used', async () => {
    const tree = await openAndFill({ place: PLACE, year: 2019, lockedPerson: ASKER });
    await choose('family_friends');
    expect(find(tree, 'place-memory-audience-note')).toBeTruthy();
    await save(tree);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.visibility).toBe('custom');
    expect(body.sharedWith).toEqual(['asker-1']);
  });
});

describe('PlaceMemoryScreen: media', () => {
  it('the gallery button reuses the app\'s own media picker', async () => {
    pickMedia.mockResolvedValue(null);
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    await act(async () => { pressable(tree, 'place-memory-gallery-button').props.onPress(); });
    expect(pickMedia).toHaveBeenCalled();
  });

  // Whole-branch review, Critical: every other entry-creation path on this phone uploads
  // media before building the wire copy -- this screen, the only caller of
  // `JournalApi.createEntry`, never did, so a save with a photo, a video or a voice
  // recording posted a bare device path the Hub's `MediaInfoRequest` cannot bind (`Id`/`Url`
  // are both required). Each kind is exercised here: photo and video through the gallery
  // picker (already the one exercised media path above), voice through the mock
  // `AudioRecorder`'s own pressable completion (added for this fix -- the real recorder is
  // native and otherwise unreachable from a test).
  describe('uploads attachments before saving (whole-branch review, Critical)', () => {
    it('uploads a photo, a video and a voice recording, and posts them by server id/url -- never a device path', async () => {
      pickMedia
        .mockResolvedValueOnce({ uri: 'file://photo.jpg', type: 'image', width: 100, height: 80 })
        .mockResolvedValueOnce({ uri: 'file://video.mp4', type: 'video', width: 100, height: 80, duration: 5 });

      const { tree, navRef } = await openPlaceMemory({ place: PLACE, year: 2019 });
      await flush();

      await act(async () => { pressable(tree, 'place-memory-gallery-button').props.onPress(); });
      await flush();
      await act(async () => { pressable(tree, 'place-memory-gallery-button').props.onPress(); });
      await flush();

      await act(async () => { pressable(tree, 'place-memory-audio-button').props.onPress(); });
      await flush();
      await act(async () => { pressable(tree, 'mock-audio-recording-complete').props.onPress(); });
      await flush();

      await act(async () => {
        find(tree, 'place-memory-text-input').props.onChangeText('The falls, with everything attached');
      });
      await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
      await flush();

      // Uploaded before the save, not left for a queue this online-only screen has none of.
      expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(3);
      expect(MediaApi.uploadMedia).toHaveBeenCalledWith(
        expect.objectContaining({ localUri: 'file://photo.jpg', type: 'image' }),
      );
      expect(MediaApi.uploadMedia).toHaveBeenCalledWith(
        expect.objectContaining({ localUri: 'file://video.mp4', type: 'video' }),
      );
      expect(MediaApi.uploadMedia).toHaveBeenCalledWith(
        expect.objectContaining({ localUri: 'file://voice.m4a', type: 'audio' }),
      );

      expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
      const body = JournalApi.createEntry.mock.calls[0][0];
      const allMedia = body.contentBlocks.flatMap((b) => b.media || []);
      expect(allMedia.length).toBe(3);
      allMedia.forEach((m) => {
        expect(m.url).toEqual(expect.stringContaining('https://cdn.example/'));
        expect(m.localPath).toBeUndefined();
      });

      // A real save still navigates back, exactly as the plain text-only save does.
      expect(navRef.current.getCurrentRoute().name).toBe('Behind');
    });

    it('on an upload failure, keeps every attachment on screen and does not navigate away (fails the same way a create failure does)', async () => {
      pickMedia.mockResolvedValueOnce({ uri: 'file://photo.jpg', type: 'image', width: 100, height: 80 });
      MediaApi.uploadMedia.mockRejectedValue(new Error('network down'));

      const { tree, navRef } = await openPlaceMemory({ place: PLACE, year: 2019 });
      await flush();

      await act(async () => { pressable(tree, 'place-memory-gallery-button').props.onPress(); });
      await flush();
      await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
      await flush();

      expect(JournalApi.createEntry).not.toHaveBeenCalled();
      expect(find(tree, 'place-memory-error').props.children).toBe('Not saved. Your words are still here.');
      expect(navRef.current.getCurrentRoute().name).toBe('PlaceMemory');
    });
  });
});

describe('PlaceMemoryScreen: saving', () => {
  it('saves online, directly, never through the offline queue', async () => {
    const { tree, navRef } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();

    await act(async () => {
      find(tree, 'place-memory-text-input').props.onChangeText('The falls at dusk');
    });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();

    expect(JournalApi.createEntry).toHaveBeenCalledTimes(1);
    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.journalId).toBe('journal-1');
    expect(body.date).toBe('2019-01-01');
    expect(body.visibility).toBe('private');
    expect(body.location).toEqual({ lat: 43.08, lng: -79.07, name: 'Niagara Falls' });
    expect(body.contentBlocks.some((b) => b.type === 'text' && b.content === 'The falls at dusk')).toBe(true);

    // A real save navigated back -- off PlaceMemory, never left dangling on it.
    expect(navRef.current.getCurrentRoute().name).toBe('Behind');
  });

  it('passes answersRequestId through to the save call when given', async () => {
    const { tree } = await openPlaceMemory({
      place: PLACE, year: 2019, lockedPerson: ASKER, answersRequestId: 'req-1',
    });
    await flush();

    await act(async () => {
      find(tree, 'place-memory-text-input').props.onChangeText('Answering Omar');
    });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();

    const body = JournalApi.createEntry.mock.calls[0][0];
    expect(body.answersRequestId).toBe('req-1');
    // The locked asker is always in the saved audience (contracts/api.md, asker_not_in_audience).
    expect(body.visibility).toBe('custom');
    expect(body.sharedWith).toContain('asker-1');
  });

  it('on failure, keeps the typed words on screen and does not navigate away', async () => {
    JournalApi.createEntry.mockRejectedValue(new Error('network down'));
    const { tree, navRef } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();

    await act(async () => {
      find(tree, 'place-memory-text-input').props.onChangeText('Do not lose this');
    });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();

    expect(find(tree, 'place-memory-error').props.children).toBe('Not saved. Your words are still here.');
    expect(find(tree, 'place-memory-text-input').props.value).toBe('Do not lose this');
    expect(navRef.current.getCurrentRoute().name).toBe('PlaceMemory');
  });
});

describe('PlaceMemoryScreen: answering moves the question out of "waiting" (053 T011, contracts/api.md)', () => {
  it('a plain "I was here too" save never touches the question signal at all', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('Just me'); });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();
    expect(notifyWaitingChanged).not.toHaveBeenCalled();
    expect(updateMemoryQuestion).not.toHaveBeenCalled();
  });

  it('answering signals every mounted waiting list to read again (039 SC-006)', async () => {
    const { tree } = await openPlaceMemory({
      place: PLACE, year: 2019, lockedPerson: ASKER, answersRequestId: 'req-1',
    });
    await flush();
    await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('Answering'); });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();
    expect(notifyWaitingChanged).toHaveBeenCalledTimes(1);
  });

  it('when the create response already marked it fulfilled (answeredRequest: true), the app sends no PUT', async () => {
    JournalApi.createEntry.mockResolvedValue({
      type: 'created', data: { id: 'e1', answeredRequest: true }, serverId: 'e1',
    });
    const { tree } = await openPlaceMemory({
      place: PLACE, year: 2019, lockedPerson: ASKER, answersRequestId: 'req-1',
    });
    await flush();
    await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('Answering'); });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();
    expect(updateMemoryQuestion).not.toHaveBeenCalled();
  });

  it('when the create stored the entry but did not also mark it fulfilled (answeredRequest: false), the app sends the PUT itself', async () => {
    JournalApi.createEntry.mockResolvedValue({
      type: 'created', data: { id: 'e1', answeredRequest: false }, serverId: 'e1',
    });
    const { tree } = await openPlaceMemory({
      place: PLACE, year: 2019, lockedPerson: ASKER, answersRequestId: 'req-1',
    });
    await flush();
    await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('Answering'); });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();
    expect(updateMemoryQuestion).toHaveBeenCalledWith('req-1', { status: 'fulfilled', memoryId: 'e1' }, 'tok');
  });

  it('a failed PUT still leaves the already-saved memory in place -- the save is not undone or reported as failed', async () => {
    JournalApi.createEntry.mockResolvedValue({
      type: 'created', data: { id: 'e1', answeredRequest: false }, serverId: 'e1',
    });
    updateMemoryQuestion.mockRejectedValue(new Error('offline'));
    const { tree, navRef } = await openPlaceMemory({
      place: PLACE, year: 2019, lockedPerson: ASKER, answersRequestId: 'req-1',
    });
    await flush();
    await act(async () => { find(tree, 'place-memory-text-input').props.onChangeText('Answering'); });
    await act(async () => { pressable(tree, 'place-memory-save').props.onPress(); });
    await flush();
    expect(navRef.current.getCurrentRoute().name).toBe('Behind');
    expect(find(tree, 'place-memory-error')).toBeUndefined();
  });
});

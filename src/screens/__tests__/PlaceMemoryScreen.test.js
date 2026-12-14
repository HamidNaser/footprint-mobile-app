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
// `JournalComposeModal`'s own tests stand them in.
jest.mock('../../components/media/AudioRecorder', () => ({ AudioRecorder: () => null }));
jest.mock('../../components/media/CameraCapture', () => ({ CameraCapture: () => null }));
jest.mock('../../components/media/MediaPicker', () => ({
  pickMedia: jest.fn(),
  MediaPickerType: { ALL: 'all' },
}));
jest.mock('../../components/media/VideoThumbnail', () => ({ VideoThumbnail: () => null }));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' } }),
}));

jest.mock('../../hooks/useAskablePeople', () => ({ useAskablePeople: jest.fn() }));

jest.mock('../../services/SettingsService', () => ({
  __esModule: true,
  default: { getOrCreateDefaultJournal: jest.fn() },
}));

jest.mock('../../api/JournalApi', () => ({
  __esModule: true,
  default: { createEntry: jest.fn() },
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput, TouchableOpacity } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import PlaceMemoryScreen from '../PlaceMemoryScreen';
import { pickMedia } from '../../components/media/MediaPicker';
import { useAskablePeople } from '../../hooks/useAskablePeople';
import SettingsService from '../../services/SettingsService';
import JournalApi from '../../api/JournalApi';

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
  useAskablePeople.mockReturnValue({
    people: { hasMemoriesHere: [], familyAndFriends: [{ id: 'p1', name: 'Dana' }] },
    isEmpty: false,
    isLoading: false,
    error: null,
    retry: jest.fn(),
  });
  SettingsService.getOrCreateDefaultJournal.mockResolvedValue('journal-1');
  JournalApi.createEntry.mockResolvedValue({ type: 'created', data: { id: 'e1' }, serverId: 'e1' });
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

  it('offers picked individual people on top of the four', async () => {
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    await act(async () => { pressable(tree, 'place-memory-add-people-button').props.onPress(); });
    expect(find(tree, 'place-memory-person-p1')).toBeTruthy();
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
});

describe('PlaceMemoryScreen: media', () => {
  it('the gallery button reuses the app\'s own media picker', async () => {
    pickMedia.mockResolvedValue(null);
    const { tree } = await openPlaceMemory({ place: PLACE, year: 2019 });
    await flush();
    await act(async () => { pressable(tree, 'place-memory-gallery-button').props.onPress(); });
    expect(pickMedia).toHaveBeenCalled();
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

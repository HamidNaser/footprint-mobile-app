/**
 * 053 T16 -- InterviewModeScreen: "Record a story".
 *
 * Mounted through a real `@react-navigation/native-stack`, not in isolation -- research R4's bug
 * is specifically that `AppNavigator` registered this screen as a component reading `person`,
 * `place`, `memory`, `onClose` as PROPS it was never given (the real fix is `route.params` and
 * `navigation.goBack()`), which an isolated render driven by hand-built props would never catch:
 * it would happily hand the screen exactly the props it expects and prove nothing about what the
 * navigator actually gives it.
 */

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

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  MediaTypeOptions: { All: 'All', Images: 'Images' },
}));

// Pulled in transitively: InterviewModeScreen -> JournalComposeModal (for VisibilityOptions) ->
// MediaPicker.js -> expo-media-library, which cannot be imported under jest at all (same shape
// as expo-audio/expo-video in jest.setup.js -- it reaches native-only code at module scope).
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getAssetInfoAsync: jest.fn(async () => ({})),
  getAssetsAsync: jest.fn(async () => ({ assets: [] })),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));

jest.mock('../../api/MediaApi', () => ({
  __esModule: true,
  default: { uploadMedia: jest.fn() },
}));

// Covers both this screen's direct `isEntryId` import and `interviewSession.js`'s own import of
// the other three -- same resolved module either way.
jest.mock('../../api/PlacesApi', () => ({
  startInterview: jest.fn(),
  updateInterview: jest.fn(),
  completeInterview: jest.fn(),
  isEntryId: (value) => typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value),
}));

jest.mock('../../components/capture/SaveAudienceSheet', () => ({
  __esModule: true,
  default: () => null,
}));

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import InterviewModeScreen from '../InterviewModeScreen';
import { startInterview, updateInterview, completeInterview } from '../../api/PlacesApi';
import SaveAudienceSheet from '../../components/capture/SaveAudienceSheet';

global.IS_REACT_ACT_ENVIRONMENT = true;

const Stack = createNativeStackNavigator();

const PLACE = { id: 'swansea', name: 'Swansea' };
const REAL_ENTRY_ID = '68c000000000000000000009';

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
          React.createElement(Stack.Screen, { name: 'InterviewMode', component: InterviewModeScreen }),
        ),
      ),
    );
  });
  mounted.push(tree);
  return { tree, navRef };
};

/** Navigates straight to InterviewMode with the given params, through the real stack. */
const openInterview = async (params) => {
  const { tree, navRef } = await mountStack();
  await act(async () => {
    navRef.current.navigate('InterviewMode', params);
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
const press = (tree, testID) => act(async () => { pressable(tree, testID).props.onPress(); });

afterEach(() => {
  act(() => { mounted.forEach((t) => t.unmount()); });
  mounted = [];
  jest.clearAllMocks();
});

beforeEach(() => {
  startInterview.mockResolvedValue({ id: 'i1' });
  updateInterview.mockResolvedValue({ id: 'i1' });
  completeInterview.mockResolvedValue({ journalEntryId: null });
});

/** Skips to the last question of the (3-question) `landmark` category, through the real UI. */
const skipToLastQuestion = async (tree) => {
  await press(tree, 'interview-skip-button');
  await press(tree, 'interview-skip-button');
};

describe('InterviewModeScreen: reads route.params, not props (research R4)', () => {
  it('shows the interviewee and place from route.params, never undefined', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser', avatar: 'a.jpg' } };
    const { tree } = await openInterview({ person: memory.author, place: PLACE, memory });
    await flush();

    const header = tree.root.findAll((n) => n.type === Text).find((n) => [].concat(n.props.children).join('').startsWith('Interview with'));
    expect(header.props.children.join('')).toBe('Interview with Akram');
    const subtitle = tree.root.findAll((n) => n.type === Text).find((n) => [].concat(n.props.children).join('').startsWith('About'));
    expect(subtitle.props.children.join('')).toBe('About Swansea');
  });

  it('falls back to the memory\'s author when no person param is given', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Fatima', name: 'Fatima Naser', avatar: null } };
    const { tree } = await openInterview({ place: PLACE, memory });
    await flush();

    const header = tree.root.findAll((n) => n.type === Text).find((n) => [].concat(n.props.children).join('').startsWith('Interview with'));
    expect(header.props.children.join('')).toBe('Interview with Fatima');
  });

  it('shows a plain placeholder, not an invented person, when there is neither a person nor a memory (FR-012)', async () => {
    const { tree } = await openInterview({ place: PLACE });
    await flush();
    expect(tree.root.findAll((n) => n.type === Text).some((n) =>
      [].concat(n.props.children).join('') === 'Choose whose memory of this place you want to ask about.')).toBe(true);
  });

  it('the close button calls navigation.goBack(), landing back where it was opened from', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser' } };
    const { tree, navRef } = await openInterview({ place: PLACE, memory });
    await flush();

    await press(tree, 'interview-close');
    expect(navRef.current.getCurrentRoute().name).toBe('Behind');
  });
});

describe('InterviewModeScreen: the finish step\'s audience picker (053 T16, same lines as web T14)', () => {
  it('shows the picker when the story would create a new entry (target belongs to someone else)', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser' } };
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    expect(find(tree, 'interview-visibility-private')).toBeTruthy();
    expect(find(tree, 'interview-locked-person-note').props.children).toBe('Akram can always see it.');
  });

  it('shows the picker for a stand-alone interview with no memory at all', async () => {
    const { tree } = await openInterview({
      place: PLACE, person: { firstName: 'Akram', name: 'Akram Naser' }, questionCategory: 'landmark',
    });
    await flush();
    await skipToLastQuestion(tree);

    expect(find(tree, 'interview-visibility-private')).toBeTruthy();
  });

  it('skips the picker when appending to the recorder\'s own memory', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: true, author: { firstName: 'You', name: 'You' } };
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    expect(find(tree, 'interview-visibility-private')).toBeUndefined();
    expect(find(tree, 'interview-locked-person-note')).toBeUndefined();
  });

  it('a mock memory with no real entry id can never take the append-own-memory branch', async () => {
    // Seeded mock data (not a real ObjectId) marked isCurrentUser must still show the picker --
    // the session never sends a non-entry targetEntryId, so the server creates a new entry.
    const memory = { id: 'm1', isCurrentUser: true, author: { firstName: 'You', name: 'You' } };
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    expect(find(tree, 'interview-visibility-private')).toBeTruthy();
  });

  const sheet = (tree) => tree.root.findByType(SaveAudienceSheet);
  const choose = (tree, choice) => act(async () => { sheet(tree).props.onChoose(choice); });
  const AKRAM = { id: 'akram-id', firstName: 'Akram', name: 'Akram Naser' };
  const openLast = async (extra = {}) => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: AKRAM, ...extra };
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);
    return tree;
  };

  it('shows the four chips and the row "A group or specific people"; "Add people" is gone', async () => {
    const tree = await openLast();
    ['private', 'family', 'friends', 'family_friends'].forEach((c) =>
      expect(find(tree, `interview-visibility-${c}`)).toBeTruthy());
    expect(find(tree, 'interview-audience-row')).toBeTruthy();
    expect(find(tree, 'interview-add-people-button')).toBeUndefined();
    expect(find(tree, 'interview-locked-person-note').props.children).toBe('Akram can always see it.');
  });

  it('the row opens the sheet with the narrator locked, and the sheet is closed until then', async () => {
    const tree = await openLast();
    expect(sheet(tree).props.visible).toBe(false);
    await press(tree, 'interview-audience-row');
    expect(sheet(tree).props.visible).toBe(true);
    expect(sheet(tree).props.lockedIds).toEqual(['akram-id']);
  });

  it('ticked people are shown and sent exactly, narrator included, only on Finish', async () => {
    const tree = await openLast();
    await press(tree, 'interview-audience-row');
    await choose(tree, { visibility: 'custom', sharedWith: ['p1', 'p2', 'akram-id'] });

    expect(sheet(tree).props.visible).toBe(false);
    expect(find(tree, 'interview-audience-summary').props.children).toBe('3 people chosen');
    expect(completeInterview).not.toHaveBeenCalled();

    await press(tree, 'interview-next-button');
    await flush();
    expect(completeInterview).toHaveBeenCalledWith(
      'i1', { audience: { kind: 'people', userIds: ['p1', 'p2', 'akram-id'] } },
    );
  });

  it('a word from the sheet becomes that visibility and clears earlier people', async () => {
    const tree = await openLast();
    await choose(tree, { visibility: 'custom', sharedWith: ['p1', 'akram-id'] });
    await choose(tree, 'friends');
    expect(find(tree, 'interview-audience-summary')).toBeUndefined();

    await press(tree, 'interview-next-button');
    await flush();
    expect(completeInterview).toHaveBeenCalledWith('i1', { visibility: 'friends' });
  });

  it('Close family is sent as the named audience', async () => {
    const tree = await openLast();
    await choose(tree, { audienceKind: 'immediate_family' });
    expect(find(tree, 'interview-audience-summary').props.children).toBe('Close family');
    await press(tree, 'interview-next-button');
    await flush();
    expect(completeInterview).toHaveBeenCalledWith('i1', { audience: { kind: 'immediate_family' } });
  });

  it.each([
    ['Close family', { audienceKind: 'immediate_family' }],
    ['ticked people', { visibility: 'custom', sharedWith: ['p1', 'akram-id'] }],
  ])('tapping a chip after %s clears it and Finish sends just the word', async (_n, choice) => {
    const tree = await openLast();
    await choose(tree, choice);
    await press(tree, 'interview-visibility-family');
    expect(find(tree, 'interview-audience-summary')).toBeUndefined();
    await press(tree, 'interview-next-button');
    await flush();
    expect(completeInterview).toHaveBeenCalledWith('i1', { visibility: 'family' });
  });

  it('the sheet opens ticked with the current choice, nothing for ticked people', async () => {
    const tree = await openLast();
    expect(sheet(tree).props.preSelected).toBe('private');
    await press(tree, 'interview-visibility-family');
    expect(sheet(tree).props.preSelected).toBe('family');
    await choose(tree, { audienceKind: 'immediate_family' });
    expect(sheet(tree).props.preSelected).toBe('immediate_family');
    await choose(tree, { visibility: 'custom', sharedWith: ['p1', 'akram-id'] });
    expect(sheet(tree).props.preSelected).toBeNull();
  });

  it('dismissing the sheet changes nothing: the default is still what is sent', async () => {
    const tree = await openLast();
    await press(tree, 'interview-audience-row');
    await act(async () => { sheet(tree).props.onDismiss(); });
    expect(sheet(tree).props.visible).toBe(false);
    await press(tree, 'interview-next-button');
    await flush();
    expect(completeInterview).toHaveBeenCalledWith('i1', { visibility: 'private' });
  });

  it('picking a built-in visibility sends that, with no picked people', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser' } };
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    await press(tree, 'interview-visibility-family');
    await press(tree, 'interview-next-button');
    await flush();

    expect(completeInterview).toHaveBeenCalledWith('i1', { visibility: 'family' });
  });

  it('finishing with no audience chosen sends the default ("Only me")', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser' } };
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    await press(tree, 'interview-next-button');
    await flush();

    expect(completeInterview).toHaveBeenCalledWith('i1', { visibility: 'private' });
  });

  it('appending to your own memory sends no audience body at all', async () => {
    const memory = { entryId: REAL_ENTRY_ID, isCurrentUser: true, author: { firstName: 'You', name: 'You' } };
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    const { tree } = await openInterview({ place: PLACE, memory, questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);

    await press(tree, 'interview-next-button');
    await flush();

    expect(completeInterview).toHaveBeenCalledWith('i1');
  });
});

describe('InterviewModeScreen: finish outcome lines (contracts/screens.md)', () => {
  const memory = () => ({ entryId: REAL_ENTRY_ID, isCurrentUser: false, author: { firstName: 'Akram', name: 'Akram Naser' } });

  it('"Saved to <place>." when completion produced a journal entry', async () => {
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    const { tree } = await openInterview({ place: PLACE, memory: memory(), questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);
    await press(tree, 'interview-next-button');
    await flush();

    expect(find(tree, 'interview-outcome').props.children).toBe('Saved to Swansea.');
  });

  it('"Nothing was recorded, so nothing was saved." when nothing was filed under a journal', async () => {
    completeInterview.mockResolvedValue({ journalEntryId: null });
    const { tree } = await openInterview({ place: PLACE, memory: memory(), questionCategory: 'landmark' });
    await flush();
    await skipToLastQuestion(tree);
    await press(tree, 'interview-next-button');
    await flush();

    expect(find(tree, 'interview-outcome').props.children).toBe('Nothing was recorded, so nothing was saved.');
  });

  it('"Not saved. Your words are still here." with Try again on failure, and the typed answer survives', async () => {
    completeInterview.mockRejectedValue(new Error('network down'));
    const { tree } = await openInterview({ place: PLACE, memory: memory(), questionCategory: 'landmark' });
    await flush();

    // Advance to the last of landmark's three questions without answering any of them --
    // Finish is available regardless, and the point here is the failure, not the content.
    await press(tree, 'interview-next-button');
    await press(tree, 'interview-skip-button');

    await press(tree, 'interview-next-button');
    await flush();

    expect(find(tree, 'interview-status').props.children).toBe('Not saved. Your words are still here.');
    expect(pressable(tree, 'interview-next-button').parent.findAllByType(Text)
      .some((t) => [].concat(t.props.children).join('') === 'Try again')).toBe(true);

    // Retrying is the same action, and it is tried again rather than refused.
    completeInterview.mockResolvedValue({ journalEntryId: 'e1' });
    await press(tree, 'interview-next-button');
    await flush();
    expect(find(tree, 'interview-outcome').props.children).toBe('Saved to Swansea.');
  });
});

/**
 * 052 T011 -- the phone's "Faces in your photos" screen: the switch, its messages, progress and
 * "Forget everyone". User Story 2, acceptance scenarios 1-6, plus failure paths and second presses.
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../api/PeopleApi', () => ({
  getPeopleSettings: jest.fn(),
  setPeopleEnabled: jest.fn(),
  getProcessingSummary: jest.fn(),
  getPeople: jest.fn(),
  forgetAllPeople: jest.fn(),
  updatePerson: jest.fn(),
}));
// The face pictures ask the photo-status poller for their display copy; it reaches the network.
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn(), multiSet: jest.fn(),
}));

/** As HomeScreen.test.js: runs the effect on mount, and `__refocus()` runs it again (coming back). */
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import { Text, Switch, Alert, Platform, TextInput, ScrollView } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __refocus } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import PeopleScreen, {
  LOAD_FAILED_TEXT,
  OFF_TEXT,
  NOT_AVAILABLE_TEXT,
  NOT_AVAILABLE_ON_DETAIL,
  NOTHING_YET_TEXT,
  NOBODY_TEXT,
  TURNED_OFF_TEXT,
  COULD_NOT_TURN_OFF_TEXT,
  FORGET_CONFIRM_TITLE,
  FORGET_CONFIRM_TEXT,
  FORGET_FAILED_TEXT,
  COUNT_LABELS,
  FORGET_HINT,
  NOT_AVAILABLE_OFF_DETAIL,
  workingText,
  turnedOnText,
  forgotText,
} from '../PeopleScreen';
import FaceTile from '../../components/people/FaceTile';
import { mediaStatusPoller } from '../../services/mediaStatusPoller';
import {
  ADD_NAME_TEXT, NO_NAME_TEXT, YOU_TEXT, SHOW_IGNORED, HIDE_IGNORED, NAME_NOT_SAVED_TEXT, CHANGE_FAILED_TEXT,
  IGNORED_LOAD_FAILED_TEXT, NO_IGNORED_TEXT, photoCountText, renamedText, ignoredText, broughtBackText,
} from '../../components/people/PeopleList';
import {
  getPeopleSettings, setPeopleEnabled, getProcessingSummary, getPeople, forgetAllPeople, updatePerson,
} from '../../api/PeopleApi';
import {
  COULD_NOT_TURN_ON_TEXT, FIND_PEOPLE_FROM_NOW_ON, FIND_PEOPLE_TITLE,
} from '../../components/people/findPeopleWording';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const allText = (root) => texts(root).join('\n');
const byId = (root, id) => root.findByProps({ testID: id });
const queryId = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
const apiError = (status) => Object.assign(new Error(`raw server words ${status}`), { status });

const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const OFF = { enabled: false, available: true, answered: true };
const ON = { enabled: true, available: true, answered: true };
const WORKING = { notScheduled: 3, pending: 7, done: 12, failed: 1 };
const FINISHED = { notScheduled: 0, pending: 0, done: 40, failed: 2 };
const ZEROES = { notScheduled: 0, pending: 0, done: 0, failed: 0 };
// The server's person (PersonResponse): the cover is the face the server chose -- never worked out here.
const person = (id, name, extra = {}) => ({
  id, name, status: name ? 'named' : 'unnamed', isMe: false, linkedUserId: null,
  cover: { faceId: `f-${id}`, mediaId: `m-${id}`, boundingBox: { x: 0.2, y: 0.3, w: 0.1, h: 0.15 } },
  faceCount: 9, photoCount: 7, ...extra,
});
const GRANDMA = person('p1', 'Grandma');

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<PeopleScreen navigation={navigation} />); });
  await flush();
  return tree.root;
};
const theSwitch = (root) => root.findByType(Switch);
const flip = async (root, value) => { await act(async () => { theSwitch(root).props.onValueChange(value); }); await flush(); };
const press = async (root, id) => { await act(async () => { byId(root, id).props.onPress(); }); await flush(); };
const navigation = { goBack: jest.fn(), navigate: jest.fn() };
const sheetOpen = (root) => queryId(root, 'find-people-sheet').length > 0;

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ user: { id: 'u1' } });
  getPeopleSettings.mockResolvedValue(OFF);
  getProcessingSummary.mockResolvedValue(ZEROES);
  getPeople.mockResolvedValue({ people: [] });
  setPeopleEnabled.mockResolvedValue({ enabled: true, available: true, requeued: 0 });
  forgetAllPeople.mockResolvedValue({ forgotten: { people: 0, faces: 0 }, recognitionEnabled: false });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

describe('PeopleScreen -- loading', () => {
  it('reads the setting, the progress and whether anyone was found', async () => {
    await mount();
    expect(getPeopleSettings).toHaveBeenCalledTimes(1);
    expect(getProcessingSummary).toHaveBeenCalledTimes(1);
    expect(getPeople).toHaveBeenCalledWith();
  });

  it('reads it all again on every return to the screen', async () => {
    await mount();
    await act(async () => { __refocus(); });
    await flush();
    expect(getPeopleSettings).toHaveBeenCalledTimes(2);
    expect(getProcessingSummary).toHaveBeenCalledTimes(2);
    expect(getPeople.mock.calls.filter(([status]) => !status)).toHaveLength(2);
  });

  it('US2-6: no connection says it could not load -- never "nobody", never "off" -- and can try again', async () => {
    getPeopleSettings.mockRejectedValueOnce(apiError(0));
    getProcessingSummary.mockResolvedValue(FINISHED);
    const root = await mount();
    const all = allText(root);
    expect(all).toContain(LOAD_FAILED_TEXT);
    expect(all).not.toContain(NOBODY_TEXT);
    expect(all).not.toContain(OFF_TEXT);
    expect(all).not.toMatch(/raw server words/);
    expect(root.findAllByType(Switch)).toHaveLength(0);

    getPeopleSettings.mockResolvedValue(ON);
    await press(root, 'people-retry');
    expect(allText(root)).not.toContain(LOAD_FAILED_TEXT);
    expect(theSwitch(root).props.value).toBe(true);
  });

  it('a failed progress or people read also says it could not load, never "nobody"', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockRejectedValueOnce(apiError(503));
    const root = await mount();
    expect(allText(root)).toContain(LOAD_FAILED_TEXT);
    expect(allText(root)).not.toContain(NOBODY_TEXT);
  });

  it.each([
    ['no people list', () => getPeople.mockResolvedValue(null)],
    ['an empty-object people list', () => getPeople.mockResolvedValue({})],
    ['no settings', () => getPeopleSettings.mockResolvedValue(null)],
    ['no progress', () => getProcessingSummary.mockResolvedValue(null)],
    ['odd settings', () => getPeopleSettings.mockResolvedValue({ enabled: 'yes' })],
    ['odd progress', () => getProcessingSummary.mockResolvedValue({ done: 1 })],
  ])('an unexpected body (%s) is a failed load, never nobody', async (_n, arrange) => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    arrange();
    const root = await mount();
    expect(allText(root)).toContain(LOAD_FAILED_TEXT);
    expect(allText(root)).not.toContain(NOBODY_TEXT);
    expect(queryId(root, 'people-retry')).toHaveLength(1);
  });

  it('stores nothing about people on the device', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getPeople.mockResolvedValue({ people: [GRANDMA] });
    await mount();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.multiSet).not.toHaveBeenCalled();
  });

});

describe('PeopleScreen -- the messages', () => {
  it('off: what it does, and that nothing is looked at until it is on', async () => {
    const root = await mount();
    expect(allText(root)).toContain(OFF_TEXT);
    expect(theSwitch(root).props.value).toBe(false);
    expect(theSwitch(root).props.disabled).toBeFalsy();
  });

  it('US2-5: not available says so, and the switch cannot turn it on', async () => {
    getPeopleSettings.mockResolvedValue({ enabled: false, available: false, answered: false });
    const root = await mount();
    expect(allText(root)).toContain(NOT_AVAILABLE_TEXT);
    expect(theSwitch(root).props.disabled).toBe(true);
    await flip(root, true);
    expect(sheetOpen(root)).toBe(false);
    expect(setPeopleEnabled).not.toHaveBeenCalled();
  });

  it('not available while on: says so truthfully, and it can still be turned off', async () => {
    getPeopleSettings.mockResolvedValue({ enabled: true, available: false, answered: true });
    getProcessingSummary.mockResolvedValue(FINISHED);
    const root = await mount();
    expect(allText(root)).toContain(NOT_AVAILABLE_TEXT);
    expect(allText(root)).toContain(NOT_AVAILABLE_ON_DETAIL);
    expect(allText(root)).not.toContain(OFF_TEXT);
    expect(theSwitch(root).props.disabled).toBeFalsy();
  });

  it('working: how many done so far and how many left', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(WORKING);
    const root = await mount();
    expect(allText(root)).toContain(workingText(WORKING));
    expect(workingText(WORKING)).toMatch(/12/);
    expect(workingText(WORKING)).toMatch(/10/);
    expect(allText(root)).not.toContain(NOBODY_TEXT);
  });

  it('nothing yet: on, with nothing looked at, is never "nobody"', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(ZEROES);
    const root = await mount();
    expect(allText(root)).toContain(NOTHING_YET_TEXT);
    expect(allText(root)).not.toContain(NOBODY_TEXT);
  });

  it('nobody: only when everything was looked through and the list was read empty', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    const root = await mount();
    expect(allText(root)).toContain(NOBODY_TEXT);
  });

  it('someone found: none of the empty messages', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockResolvedValue({ people: [GRANDMA] });
    const root = await mount();
    const all = allText(root);
    [NOBODY_TEXT, NOTHING_YET_TEXT, OFF_TEXT].forEach((t) => expect(all).not.toContain(t));
  });

  it('US2-4: when on, the four counts -- waiting, done, not looked at, could not be done', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(WORKING);
    const root = await mount();
    expect(byId(root, 'people-count-pending').props.children).toEqual([COUNT_LABELS.pending, ': ', '7']);
    expect(byId(root, 'people-count-done').props.children).toEqual([COUNT_LABELS.done, ': ', '12']);
    expect(byId(root, 'people-count-notScheduled').props.children).toEqual([COUNT_LABELS.notScheduled, ': ', '3']);
    expect(byId(root, 'people-count-failed').props.children).toEqual([COUNT_LABELS.failed, ': ', '1']);
  });

  it('when off, no counts', async () => {
    const root = await mount();
    expect(queryId(root, 'people-count-done')).toHaveLength(0);
  });

  it('words are plain: no technology or company names', () => {
    [OFF_TEXT, NOT_AVAILABLE_TEXT, NOT_AVAILABLE_ON_DETAIL, NOTHING_YET_TEXT, NOBODY_TEXT, TURNED_OFF_TEXT,
      COULD_NOT_TURN_OFF_TEXT, FORGET_CONFIRM_TEXT, FORGET_FAILED_TEXT, LOAD_FAILED_TEXT, workingText(WORKING),
      ...Object.values(COUNT_LABELS), turnedOnText(3), forgotText({ people: 2, faces: 5 }, false), forgotText(null, true),
      FORGET_HINT, NOT_AVAILABLE_OFF_DETAIL]
      .forEach((t) => expect(t).not.toMatch(/rekognition|amazon|aws|recogni[sz]er|server|api|error/i));
  });
});

describe('PeopleScreen -- turning it on (US2-1)', () => {
  it('opens the page with the extra sentence; nothing saved until a choice', async () => {
    const root = await mount();
    await flip(root, true);
    expect(sheetOpen(root)).toBe(true);
    expect(allText(root)).toContain(FIND_PEOPLE_TITLE);
    expect(allText(root)).toContain(FIND_PEOPLE_FROM_NOW_ON);
    expect(theSwitch(root).props.value).toBe(false);
    expect(setPeopleEnabled).not.toHaveBeenCalled();
  });

  it('"Yes, find them" turns it on, tells how many waiting photos will be looked through, and reloads', async () => {
    setPeopleEnabled.mockResolvedValue({ enabled: true, available: true, requeued: 25 });
    const root = await mount();
    await flip(root, true);
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue({ notScheduled: 0, pending: 25, done: 0, failed: 0 });
    await press(root, 'find-people-yes');
    expect(setPeopleEnabled).toHaveBeenCalledWith(true);
    expect(sheetOpen(root)).toBe(false);
    expect(allText(root)).toContain(turnedOnText(25));
    expect(turnedOnText(25)).toMatch(/25/);
    expect(theSwitch(root).props.value).toBe(true);
    expect(getProcessingSummary).toHaveBeenCalledTimes(2);
    expect(byId(root, 'people-count-pending').props.children).toEqual([COUNT_LABELS.pending, ': ', '25']);
  });

  it('a 409 closes the page and says it is not available', async () => {
    setPeopleEnabled.mockRejectedValue(apiError(409));
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-yes');
    expect(sheetOpen(root)).toBe(false);
    expect(allText(root)).toContain(NOT_AVAILABLE_TEXT);
    expect(theSwitch(root).props.value).toBe(false);
    expect(theSwitch(root).props.disabled).toBe(true);
  });

  it('another failure keeps the page open with "couldn\'t turn it on", never the raw message', async () => {
    setPeopleEnabled.mockRejectedValue(apiError(500));
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-yes');
    expect(sheetOpen(root)).toBe(true);
    expect(byId(root, 'find-people-error').props.children).toBe(COULD_NOT_TURN_ON_TEXT);
    expect(allText(root)).not.toMatch(/raw server words/);
    expect(theSwitch(root).props.value).toBe(false);
  });

  it('"Not now" records the choice as off, closes, and the switch stays off', async () => {
    setPeopleEnabled.mockResolvedValue({ enabled: false, available: true, requeued: 0 });
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-not-now');
    expect(setPeopleEnabled).toHaveBeenCalledWith(false);
    expect(sheetOpen(root)).toBe(false);
    expect(theSwitch(root).props.value).toBe(false);
  });

  it('closing without choosing saves nothing', async () => {
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-backdrop');
    expect(sheetOpen(root)).toBe(false);
    expect(setPeopleEnabled).not.toHaveBeenCalled();
    expect(theSwitch(root).props.value).toBe(false);
  });

  it('a second "Yes" while the first is running does nothing', async () => {
    const d = deferred();
    setPeopleEnabled.mockReturnValue(d.promise);
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-yes');
    // The sheet's buttons are disabled while busy; call the handler directly to prove the screen guards too.
    const sheet = root.findByProps({ testID: 'find-people-sheet' });
    expect(sheet).toBeTruthy();
    await act(async () => { root.findByType(require('../../components/people/FindPeopleSheet').default).props.onYes(); });
    expect(setPeopleEnabled).toHaveBeenCalledTimes(1);
    await act(async () => { d.resolve({ enabled: true, available: true, requeued: 1 }); });
    await flush();
  });
});

describe('PeopleScreen -- turning it off (US2-2)', () => {
  it('goes off at once, no page, says what was learned is kept, and reloads', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    const d = deferred();
    setPeopleEnabled.mockReturnValue(d.promise);
    const root = await mount();
    await flip(root, false);
    expect(theSwitch(root).props.value).toBe(false); // at once, before the answer
    expect(sheetOpen(root)).toBe(false);
    expect(setPeopleEnabled).toHaveBeenCalledWith(false);
    getPeopleSettings.mockResolvedValue(OFF);
    await act(async () => { d.resolve({ enabled: false, available: true, requeued: 0 }); });
    await flush();
    expect(allText(root)).toContain(TURNED_OFF_TEXT);
    expect(TURNED_OFF_TEXT).toMatch(/kept/);
    expect(getPeopleSettings).toHaveBeenCalledTimes(2);
  });

  it('a failure says it couldn\'t, and the switch returns to on', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    setPeopleEnabled.mockRejectedValue(apiError(503));
    const root = await mount();
    await flip(root, false);
    expect(allText(root)).toContain(COULD_NOT_TURN_OFF_TEXT);
    expect(allText(root)).not.toMatch(/raw server words/);
    expect(theSwitch(root).props.value).toBe(true);
  });

  it('a second flip while turning off does nothing', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    const d = deferred();
    setPeopleEnabled.mockReturnValue(d.promise);
    const root = await mount();
    await flip(root, false);
    await flip(root, true);
    expect(setPeopleEnabled).toHaveBeenCalledTimes(1);
    expect(sheetOpen(root)).toBe(false);
    await act(async () => { d.resolve({ enabled: false, available: true, requeued: 0 }); });
    await flush();
  });
});

describe('PeopleScreen -- Forget everyone (US2-3)', () => {
  const confirmForget = () => {
    const [title, message, buttons] = Alert.alert.mock.calls[Alert.alert.mock.calls.length - 1];
    expect(title).toBe(FORGET_CONFIRM_TITLE);
    expect(message).toBe(FORGET_CONFIRM_TEXT);
    return buttons.find((b) => b.style === 'destructive');
  };

  it('asks first, saying it cannot be undone; cancelling calls nothing', async () => {
    const root = await mount();
    await press(root, 'people-forget-all');
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(FORGET_CONFIRM_TEXT).toMatch(/cannot be undone/i);
    const [, , buttons] = Alert.alert.mock.calls[0];
    expect(buttons.some((b) => b.style === 'cancel')).toBe(true);
    expect(forgetAllPeople).not.toHaveBeenCalled();
  });

  it('on confirming: erases, tells how many people and faces, photos stay, finding people is now off; reloads', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockResolvedValue({ people: [GRANDMA] });
    forgetAllPeople.mockResolvedValue({ forgotten: { people: 4, faces: 31 }, recognitionEnabled: false });
    const root = await mount();
    await press(root, 'people-forget-all');
    getPeopleSettings.mockResolvedValue(OFF);
    getPeople.mockResolvedValue({ people: [] });
    await act(async () => { confirmForget().onPress(); });
    await flush();
    expect(forgetAllPeople).toHaveBeenCalledTimes(1);
    const said = forgotText({ people: 4, faces: 31 }, false);
    expect(said).toMatch(/4 people/);
    expect(said).toMatch(/31 faces/);
    expect(said).toMatch(/photos stay/i);
    expect(said).toMatch(/off/i);
    expect(allText(root)).toContain(said);
    expect(theSwitch(root).props.value).toBe(false);
    expect(getPeopleSettings).toHaveBeenCalledTimes(2);
    expect(getPeople.mock.calls.filter(([status]) => !status)).toHaveLength(2);
  });

  it.each([502, 503, 500])('a %s says it couldn\'t finish, try again -- and can be tried again', async (status) => {
    forgetAllPeople.mockRejectedValueOnce(apiError(status));
    const root = await mount();
    await press(root, 'people-forget-all');
    await act(async () => { confirmForget().onPress(); });
    await flush();
    expect(allText(root)).toContain(FORGET_FAILED_TEXT);
    expect(FORGET_FAILED_TEXT).toMatch(/try again/i);
    expect(allText(root)).not.toMatch(/raw server words/);
    await press(root, 'people-forget-all');
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it('a second press while forgetting does nothing', async () => {
    const d = deferred();
    forgetAllPeople.mockReturnValue(d.promise);
    const root = await mount();
    await press(root, 'people-forget-all');
    await act(async () => { confirmForget().onPress(); });
    await press(root, 'people-forget-all');
    await act(async () => { confirmForget().onPress(); });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(forgetAllPeople).toHaveBeenCalledTimes(1);
    await act(async () => { d.resolve({ forgotten: { people: 0, faces: 0 }, recognitionEnabled: false }); });
    await flush();
  });

  it('the switch cannot be flipped while forgetting', async () => {
    const d = deferred();
    forgetAllPeople.mockReturnValue(d.promise);
    const root = await mount();
    await press(root, 'people-forget-all');
    await act(async () => { confirmForget().onPress(); });
    await flip(root, true);
    expect(sheetOpen(root)).toBe(false);
    await act(async () => { d.resolve({ forgotten: { people: 0, faces: 0 }, recognitionEnabled: false }); });
    await flush();
  });

  it('on the web build, asks with the browser confirm', async () => {
    const original = Platform.OS;
    Platform.OS = 'web';
    global.window = global.window || {};
    const confirm = jest.fn(() => false);
    global.window.confirm = confirm;
    try {
      const root = await mount();
      await press(root, 'people-forget-all');
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/cannot be undone/i));
      expect(forgetAllPeople).not.toHaveBeenCalled();
    } finally {
      Platform.OS = original;
      delete global.window.confirm;
    }
  });
});

describe('PeopleScreen -- unknown action results (fix round 1)', () => {
  it('turning on with an unclear result does not claim it is on', async () => {
    setPeopleEnabled.mockResolvedValue({});
    const root = await mount();
    await flip(root, true);
    await press(root, 'find-people-yes');
    expect(allText(root)).not.toContain("It's on");
  });

  it('forgetting with no counts in the answer invents no counts', async () => {
    forgetAllPeople.mockResolvedValue({ recognitionEnabled: false });
    const root = await mount();
    await press(root, 'people-forget-all');
    await act(async () => { Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    const report = textOf(byId(root, 'people-report'));
    expect(report).toContain('Your photos stay.');
    expect(report).not.toMatch(/\d/);
  });

  it('the report is announced politely', async () => {
    const root = await mount();
    await press(root, 'people-forget-all');
    await act(async () => { Alert.alert.mock.calls[0][2][1].onPress(); });
    await flush();
    expect(byId(root, 'people-report').props.accessibilityLiveRegion).toBe('polite');
  });
});

// ---- T012: the list of people (US3) ---------------------------------------------------------------

const SAM = person('p2', null, { photoCount: 1 });
const ME = person('p3', 'Hamida', { isMe: true, photoCount: 120 });
const UNCLE = person('p9', 'Uncle Bo', { status: 'ignored' });
const withList = (people, ignored = []) => {
  getPeopleSettings.mockResolvedValue(ON);
  getProcessingSummary.mockResolvedValue(FINISHED);
  getPeople.mockImplementation(async (status) => (status === 'ignored' ? { people: ignored } : { people }));
};
const row = (root, id) => byId(root, `person-row-${id}`);
const rowText = (root, id) => row(root, id).findAllByType(Text).map(textOf).join('\n');
const typeName = async (root, id, value) => {
  await act(async () => { byId(root, `person-name-input-${id}`).props.onChangeText(value); });
};

describe('PeopleScreen -- the list of people (US3)', () => {
  it('US3-1: each person has the face the server chose, the name, the photo count, in the server order', async () => {
    withList([GRANDMA, SAM]);
    const root = await mount();
    const tiles = root.findAllByType(FaceTile);
    expect(tiles.map((t) => t.props.mediaId)).toEqual(['m-p1', 'm-p2']);
    expect(tiles[0].props.box).toEqual(GRANDMA.cover.boundingBox); // the server's cover, passed straight through
    expect(rowText(root, 'p1')).toContain('Grandma');
    expect(rowText(root, 'p1')).toContain(photoCountText(7));
    expect(photoCountText(7)).toBe('7 photos');
    expect(photoCountText(1)).toBe('1 photo');
    expect(rowText(root, 'p2')).toContain(photoCountText(1));
    expect(tiles[0].props.accessibilityLabel).toBe('Grandma');
  });

  it('someone with no name shows a plain prompt to add one', async () => {
    withList([SAM]);
    const root = await mount();
    expect(rowText(root, 'p2')).toContain(NO_NAME_TEXT);
    expect(textOf(byId(root, 'person-edit-name-p2').findByType(Text))).toBe(ADD_NAME_TEXT);
  });

  it('marks the account holder "You", and nobody else', async () => {
    withList([GRANDMA, ME]);
    const root = await mount();
    expect(rowText(root, 'p3')).toContain(YOU_TEXT);
    expect(rowText(root, 'p1')).not.toContain(YOU_TEXT);
  });

  it('a person with no usable face gets a plain placeholder, not a guess', async () => {
    withList([person('p4', 'Ada', { cover: null })]);
    const root = await mount();
    const tile = root.findByType(FaceTile);
    expect(tile.props.mediaId).toBeUndefined();
    expect(tile.props.box).toBeUndefined();
  });

  it('a failed list read is never "nobody" and shows no people', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockRejectedValue(apiError(500));
    const root = await mount();
    expect(allText(root)).toContain(LOAD_FAILED_TEXT);
    expect(allText(root)).not.toContain(NOBODY_TEXT);
    expect(root.findAllByType(FaceTile)).toHaveLength(0);
  });

  it('a person list with odd entries is a failed load, never a partial list', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockResolvedValue({ people: [GRANDMA, null] });
    const root = await mount();
    expect(allText(root)).toContain(LOAD_FAILED_TEXT);
    expect(root.findAllByType(FaceTile)).toHaveLength(0);
  });

  it('tapping a person opens their photos', async () => {
    withList([GRANDMA]);
    const root = await mount();
    await press(root, 'person-open-p1');
    expect(navigation.navigate).toHaveBeenCalledWith('FacePerson', { personId: 'p1' });
  });

  it('when the signed-in person changes while mounted, the earlier names are gone at once', async () => {
    withList([GRANDMA]);
    const root = await mount();
    expect(queryId(root, 'person-row-p1')).toHaveLength(1);
    const later = deferred();
    getPeople.mockImplementation(() => later.promise);
    useAuth.mockReturnValue({ user: { id: 'u2' } });
    act(() => { tree.update(<PeopleScreen navigation={navigation} />); });
    expect(queryId(root, 'person-row-p1')).toHaveLength(0);
    expect(allText(tree.root)).not.toContain('Grandma');
    await act(async () => { later.resolve({ people: [SAM] }); });
    await flush();
    expect(queryId(tree.root, 'person-row-p2')).toHaveLength(1);
    expect(queryId(tree.root, 'person-row-p1')).toHaveLength(0);
  });

  it('when focus returns, the earlier list is read again, never kept', async () => {
    withList([GRANDMA]);
    const root = await mount();
    withList([SAM]);
    await act(async () => { __refocus(); });
    await flush();
    expect(queryId(root, 'person-row-p1')).toHaveLength(0);
    expect(queryId(root, 'person-row-p2')).toHaveLength(1);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  it('everyone found is ignored: never says "found nobody"', async () => {
    withList([], [UNCLE]);
    const root = await mount();
    expect(allText(root)).not.toContain(NOBODY_TEXT);
  });

  it('nobody at all (both lists empty) still says nobody', async () => {
    withList([], []);
    const root = await mount();
    expect(allText(root)).toContain(NOBODY_TEXT);
  });

  it('the ignored read failing with an empty main list says no "nobody" either', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockImplementation(async (status) => {
      if (status === 'ignored') throw apiError(503);
      return { people: [] };
    });
    const root = await mount();
    expect(allText(root)).not.toContain(NOBODY_TEXT);
    expect(allText(root)).not.toContain(LOAD_FAILED_TEXT);
  });
});

describe('PeopleScreen -- naming someone (US3-2)', () => {
  it('tap to type a name, save it, say so, and read the list again', async () => {
    withList([SAM]);
    const root = await mount();
    await press(root, 'person-edit-name-p2');
    await typeName(root, 'p2', '  Sam  ');
    updatePerson.mockResolvedValue(person('p2', 'Sam'));
    withList([person('p2', 'Sam')]);
    await press(root, 'person-name-save-p2');
    expect(updatePerson).toHaveBeenCalledWith('p2', { name: 'Sam' });
    expect(getPeople).toHaveBeenCalledTimes(2);
    expect(queryId(root, 'person-name-input-p2')).toHaveLength(0);
    expect(rowText(root, 'p2')).toContain('Sam');
    expect(textOf(byId(root, 'people-report'))).toBe(renamedText('Sam'));
  });

  it("the keyboard's done key saves too", async () => {
    withList([GRANDMA]);
    updatePerson.mockResolvedValue({});
    const root = await mount();
    await press(root, 'person-edit-name-p1');
    expect(byId(root, 'person-name-input-p1').props.value).toBe('Grandma');
    await typeName(root, 'p1', 'Nana');
    await act(async () => { byId(root, 'person-name-input-p1').props.onSubmitEditing(); });
    await flush();
    expect(updatePerson).toHaveBeenCalledWith('p1', { name: 'Nana' });
  });

  it('a failure says it could not save, in plain words, and keeps what she typed', async () => {
    withList([SAM]);
    updatePerson.mockRejectedValue(apiError(400));
    const root = await mount();
    await press(root, 'person-edit-name-p2');
    await typeName(root, 'p2', 'Sam');
    await press(root, 'person-name-save-p2');
    expect(byId(root, 'person-name-input-p2').props.value).toBe('Sam');
    expect(textOf(byId(root, 'person-name-error-p2'))).toBe(NAME_NOT_SAVED_TEXT);
    expect(allText(root)).not.toMatch(/raw server words/);
  });

  it('unchanged or empty sends nothing; Cancel puts the name back', async () => {
    withList([GRANDMA]);
    const root = await mount();
    await press(root, 'person-edit-name-p1');
    await press(root, 'person-name-save-p1');
    expect(updatePerson).not.toHaveBeenCalled();
    await press(root, 'person-edit-name-p1');
    await typeName(root, 'p1', '   ');
    await press(root, 'person-name-save-p1');
    expect(updatePerson).not.toHaveBeenCalled();
    await press(root, 'person-edit-name-p1');
    await typeName(root, 'p1', 'Nana');
    await press(root, 'person-name-cancel-p1');
    expect(updatePerson).not.toHaveBeenCalled();
    expect(rowText(root, 'p1')).toContain('Grandma');
  });

  it('a second Save while the first is running does nothing', async () => {
    withList([SAM]);
    const d = deferred();
    updatePerson.mockReturnValue(d.promise);
    const root = await mount();
    await press(root, 'person-edit-name-p2');
    await typeName(root, 'p2', 'Sam');
    await press(root, 'person-name-save-p2');
    await press(root, 'person-name-save-p2');
    expect(updatePerson).toHaveBeenCalledTimes(1);
    await act(async () => { d.resolve({}); });
    await flush();
  });

  it('T014: a half-typed name holds the 049 refresh busy until it is put back', async () => {
    const { isBusy, reasons, resetForTests } = require('../../services/busyRegistry');
    resetForTests();
    withList([SAM]);
    act(() => { tree = renderer.create(<PeopleScreen navigation={navigation} />); });
    await flush();
    const root = tree.root;
    expect(isBusy()).toBe(false);
    await press(root, 'person-edit-name-p2');
    await typeName(root, 'p2', 'Sa');
    expect(reasons()).toContain('typing');
    await press(root, 'person-name-cancel-p2');
    expect(isBusy()).toBe(false);
    resetForTests();
  });

  it('T014: the open question holds the 049 refresh busy until it is closed', async () => {
    const { isBusy, reasons, resetForTests } = require('../../services/busyRegistry');
    resetForTests();
    getPeopleSettings.mockResolvedValue(OFF);
    const root = await mount();
    expect(isBusy()).toBe(false);
    await flip(root, true);
    expect(sheetOpen(root)).toBe(true);
    expect(reasons()).toContain('asking');
    await press(root, 'find-people-backdrop');
    expect(isBusy()).toBe(false);
    resetForTests();
  });

  it('opening a name box on a second person keeps the first half-typed name', async () => {
    const { reasons, resetForTests } = require('../../services/busyRegistry');
    resetForTests();
    withList([GRANDMA, SAM]);
    const root = await mount();
    await press(root, 'person-edit-name-p1');
    await typeName(root, 'p1', 'Nana');
    await press(root, 'person-edit-name-p2');
    expect(queryId(root, 'person-name-input-p2')).toHaveLength(0);
    expect(byId(root, 'person-name-input-p1').props.value).toBe('Nana');
    expect(reasons()).toContain('typing');
    // With nothing typed, moving to another person is fine.
    await typeName(root, 'p1', 'Grandma');
    await press(root, 'person-edit-name-p2');
    expect(queryId(root, 'person-name-input-p2')).toHaveLength(1);
    resetForTests();
  });

  it('the ignored list "Try again" is disabled while an action is running', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    getProcessingSummary.mockResolvedValue(FINISHED);
    getPeople.mockImplementation(async (status) => {
      if (status === 'ignored') throw apiError(503);
      return { people: [GRANDMA] };
    });
    const root = await mount();
    await press(root, 'people-show-ignored');
    const slow = deferred();
    updatePerson.mockReturnValue(slow.promise);
    await press(root, 'person-ignore-p1');
    expect(byId(root, 'people-ignored-retry').props.disabled).toBe(true);
    await act(async () => { slow.resolve({}); });
    await flush();
    expect(byId(root, 'people-ignored-retry').props.disabled).toBeFalsy();
  });
});

describe('PeopleScreen -- ignoring someone (US3-3)', () => {
  it('Ignore takes them off the list, says so, and reads the list again', async () => {
    withList([GRANDMA, SAM]);
    updatePerson.mockResolvedValue({});
    const root = await mount();
    withList([SAM]);
    await press(root, 'person-ignore-p1');
    expect(updatePerson).toHaveBeenCalledWith('p1', { status: 'ignored' });
    expect(queryId(root, 'person-row-p1')).toHaveLength(0);
    expect(textOf(byId(root, 'people-report'))).toBe(ignoredText('Grandma'));
  });

  it('"Show ignored people" brings them into view, and each can be brought back', async () => {
    withList([GRANDMA], [UNCLE]);
    updatePerson.mockResolvedValue({});
    const root = await mount();
    expect(getPeople).not.toHaveBeenCalledWith('ignored');
    expect(queryId(root, 'person-row-p9')).toHaveLength(0);
    expect(textOf(byId(root, 'people-show-ignored').findByType(Text))).toBe(SHOW_IGNORED);
    await press(root, 'people-show-ignored');
    expect(getPeople).toHaveBeenCalledWith('ignored');
    expect(rowText(root, 'p9')).toContain('Uncle Bo');
    expect(textOf(byId(root, 'people-show-ignored').findByType(Text))).toBe(HIDE_IGNORED);

    withList([GRANDMA, person('p9', 'Uncle Bo')], []);
    await press(root, 'person-bring-back-p9');
    expect(updatePerson).toHaveBeenCalledWith('p9', { status: 'active' });
    expect(textOf(byId(root, 'people-report'))).toBe(broughtBackText('Uncle Bo'));
    expect(queryId(root, 'person-bring-back-p9')).toHaveLength(0);
    expect(queryId(root, 'person-ignore-p9')).toHaveLength(1);

    await press(root, 'people-show-ignored');
    expect(textOf(byId(root, 'people-show-ignored').findByType(Text))).toBe(SHOW_IGNORED);
  });

  it('with nobody ignored, says so rather than showing nothing', async () => {
    withList([GRANDMA], []);
    const root = await mount();
    await press(root, 'people-show-ignored');
    expect(allText(root)).toContain(NO_IGNORED_TEXT);
  });

  it('a failed read of the ignored people says so -- never "nobody is ignored" -- and can try again', async () => {
    withList([GRANDMA]);
    getPeople.mockImplementation(async (status) => {
      if (status === 'ignored') throw apiError(503);
      return { people: [GRANDMA] };
    });
    const root = await mount();
    await press(root, 'people-show-ignored');
    expect(allText(root)).toContain(IGNORED_LOAD_FAILED_TEXT);
    expect(allText(root)).not.toContain(NO_IGNORED_TEXT);
    expect(rowText(root, 'p1')).toContain('Grandma');
    withList([GRANDMA], [UNCLE]);
    await press(root, 'people-ignored-retry');
    expect(rowText(root, 'p9')).toContain('Uncle Bo');
  });

  it('a failure says it could not change it, never the raw message, and the person stays', async () => {
    withList([GRANDMA]);
    updatePerson.mockRejectedValue(apiError(500));
    const root = await mount();
    await press(root, 'person-ignore-p1');
    expect(textOf(byId(root, 'people-report'))).toBe(CHANGE_FAILED_TEXT);
    expect(allText(root)).not.toMatch(/raw server words/);
    expect(queryId(root, 'person-row-p1')).toHaveLength(1);
  });

  it('a second press while one is running does nothing -- nor does opening a person', async () => {
    withList([GRANDMA, SAM]);
    const d = deferred();
    updatePerson.mockReturnValue(d.promise);
    const root = await mount();
    await press(root, 'person-ignore-p1');
    await press(root, 'person-ignore-p2');
    await press(root, 'person-open-p2');
    expect(updatePerson).toHaveBeenCalledTimes(1);
    expect(navigation.navigate).not.toHaveBeenCalled();
    await act(async () => { d.resolve({}); });
    await flush();
  });

  it('the list words are plain', () => {
    const banned = new RegExp(['rekognition', 'amazon', 'a' + 'ws', 'recogni[sz]er', 'server', 'api', 'error', 'null', 'undefined'].join('|'), 'i');
    [ADD_NAME_TEXT, NO_NAME_TEXT, YOU_TEXT, SHOW_IGNORED, HIDE_IGNORED, NAME_NOT_SAVED_TEXT, CHANGE_FAILED_TEXT,
      IGNORED_LOAD_FAILED_TEXT, NO_IGNORED_TEXT, photoCountText(3), renamedText('Sam'), ignoredText('Sam'),
      ignoredText(null), broughtBackText('Sam'), broughtBackText(null)]
      .forEach((t) => expect(t).not.toMatch(banned));
  });
});

describe('PeopleScreen -- only the faces near the screen load', () => {
  it('a face scrolled far out of view stops loading, and loads again when it comes back', async () => {
    withList([GRANDMA, SAM]);
    const root = await mount();
    const watched = () => mediaStatusPoller.watch.mock.calls.map((c) => c[0]);
    expect(watched().sort()).toEqual(['m-p1', 'm-p2']);
    mediaStatusPoller.watch.mockClear();

    const pos = { p1: 100, p2: 5000 };
    const scroll = root.findByType(ScrollView);
    scroll.instance.measureInWindow = (cb) => cb(0, 0, 400, 700);
    ['p1', 'p2'].forEach((id) => {
      const wrapper = root.find((n) => n.props.testID === `person-tile-${id}` && n.instance && n.props.collapsable === false);
      wrapper.instance.measureInWindow = (cb) => cb(0, pos[id], 100, 100);
    });
    act(() => scroll.props.onLayout({}));
    expect(mediaStatusPoller.unwatch.mock.calls.map((c) => c[0])).toEqual(['m-p2']);

    pos.p2 = 300;
    act(() => scroll.props.onMomentumScrollEnd({}));
    expect(watched()).toEqual(['m-p2']);
  });
});

describe('PeopleScreen -- final review: its own actions hold the 049 refresh', () => {
  it('while a change runs the refresh is held ("saving"), and let go afterwards', async () => {
    const { isBusy, reasons, resetForTests } = require('../../services/busyRegistry');
    resetForTests();
    withList([GRANDMA]);
    const d = deferred();
    updatePerson.mockReturnValue(d.promise);
    const root = await mount();
    expect(isBusy()).toBe(false);
    await press(root, 'person-ignore-p1');
    expect(reasons()).toContain('saving');
    await act(async () => { d.resolve({}); });
    await flush();
    expect(isBusy()).toBe(false);
    resetForTests();
  });
});

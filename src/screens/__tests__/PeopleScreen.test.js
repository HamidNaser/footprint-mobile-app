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
jest.mock('../../api/PeopleApi', () => ({
  getPeopleSettings: jest.fn(),
  setPeopleEnabled: jest.fn(),
  getProcessingSummary: jest.fn(),
  getPeople: jest.fn(),
  forgetAllPeople: jest.fn(),
}));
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
import { Text, Switch, Alert, Platform } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { __refocus } from '@react-navigation/native';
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
import {
  getPeopleSettings, setPeopleEnabled, getProcessingSummary, getPeople, forgetAllPeople,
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
const GRANDMA = { personId: 'p1', name: 'Grandma', status: 'named', faceCount: 9 };

let tree;
const mount = async () => {
  act(() => { tree = renderer.create(<PeopleScreen navigation={{ goBack: jest.fn() }} />); });
  await flush();
  return tree.root;
};
const theSwitch = (root) => root.findByType(Switch);
const flip = async (root, value) => { await act(async () => { theSwitch(root).props.onValueChange(value); }); await flush(); };
const press = async (root, id) => { await act(async () => { byId(root, id).props.onPress(); }); await flush(); };
const sheetOpen = (root) => queryId(root, 'find-people-sheet').length > 0;

beforeEach(() => {
  jest.clearAllMocks();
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
    expect(getPeople).toHaveBeenCalledTimes(2);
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

  it('leaves a marked place for the list of people (T012)', async () => {
    getPeopleSettings.mockResolvedValue(ON);
    const root = await mount();
    expect(queryId(root, 'people-list-place')).toHaveLength(1);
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
    expect(getPeople).toHaveBeenCalledTimes(2);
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

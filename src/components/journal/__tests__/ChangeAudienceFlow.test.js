/**
 * 071 T006 -- ChangeAudienceFlow: change who can see a saved memory.
 *
 * Pinned here (FR-002 to FR-005, FR-007, FR-016, FR-020; US1-2 to US1-5):
 *   - the 058 sheet opens with the memory's current word ticked, nothing for Public, chosen
 *     people or an unknown audience;
 *   - widening saves in one tap with no extra question, also from Only me;
 *   - narrowing shows who loses it, with Keep as it is / Change it, and saves nothing until
 *     Change it; a double tap saves once;
 *   - Public and an unreadable stored list have their own lines;
 *   - a narrator is never named; a memory not yet sent never shows the line;
 *   - dismissing, a failed read, or no connection saves nothing.
 * The real SaveAudienceSheet is rendered; the services and the network are mocked.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import ChangeAudienceFlow, { currentChoiceOf, losingLine, CHANGE_LINES } from '../ChangeAudienceFlow';
import { listGroups, groupPeople, connections, previewFamily, wordPeople } from '../../../services/AudienceService';
import { JournalApi } from '../../../api/JournalApi';
import JournalService from '../../../services/JournalService';

jest.mock('../../../services/AudienceService', () => ({
  listGroups: jest.fn(),
  groupPeople: jest.fn(),
  connections: jest.fn(),
  previewFamily: jest.fn(),
  wordPeople: jest.fn(),
}));
jest.mock('../../../api/JournalApi', () => ({
  JournalApi: { getEntry: jest.fn() },
}));
jest.mock('../../../services/JournalService', () => ({
  __esModule: true,
  default: { changeAudience: jest.fn() },
}));
jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({ accessToken: 'token-1' })),
}));
jest.mock('../../../sync/NetworkMonitor', () => {
  const monitor = {
    online: true,
    isOnline: jest.fn(() => monitor.online),
    isOffline: jest.fn(() => !monitor.online),
    addListener: jest.fn(() => () => {}),
  };
  return { NetworkMonitor: monitor };
});
const { NetworkMonitor } = require('../../../sync/NetworkMonitor');

global.IS_REACT_ACT_ENVIRONMENT = true;

const WORD_PEOPLE = {
  private: [],
  immediate_family: ['omar'],
  family: ['omar', 'yusuf'],
  friends: ['dana'],
  family_friends: ['omar', 'yusuf', 'dana'],
};

const sent = (extra = {}) => ({
  localId: 'local-1',
  serverId: 'server-1',
  userId: 'me',
  visibility: 'family_friends',
  sharedWith: null,
  pendingAudienceKind: null,
  narratorName: null,
  ...extra,
});

const RESULT = { entry: { localId: 'local-1' }, peopleCount: null, countUnknown: false };

let trees = [];
let onClose;
let onDone;
let onError;

/** The server's copy mirrors the phone's unless a test says otherwise. */
const render = async (entry) => {
  if (!JournalApi.getEntry.getMockImplementation()) {
    JournalApi.getEntry.mockResolvedValue({
      visibility: entry.pendingAudienceKind ? 'custom' : entry.visibility,
      sharedWith: entry.pendingAudienceKind ? WORD_PEOPLE.immediate_family : entry.sharedWith,
      storyOf: null,
    });
  }
  let tree;
  await act(async () => {
    tree = renderer.create(
      <ChangeAudienceFlow visible entry={entry} onClose={onClose} onDone={onDone} onError={onError} />,
    );
  });
  trees.push(tree);
  return tree;
};

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];
const has = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID).length > 0;
const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};
const lineOf = (tree) => tree.root.findAll((n) => n.props?.testID === 'change-audience-line')[0]?.props.children;
const ticked = (tree) =>
  ['private', 'immediate_family', 'family', 'friends', 'family_friends'].filter((v) =>
    has(tree, `audience-option-${v}-selected`),
  );

beforeEach(() => {
  onClose = jest.fn();
  onDone = jest.fn();
  onError = jest.fn();
  NetworkMonitor.online = true;
  listGroups.mockReset().mockResolvedValue([]);
  groupPeople.mockReset();
  previewFamily.mockReset().mockRejectedValue(new Error('no preview'));
  wordPeople.mockReset().mockImplementation(async (word) => WORD_PEOPLE[word]);
  connections.mockReset().mockResolvedValue([
    { userId: 'omar', name: 'Omar' },
    { userId: 'yusuf', name: 'Yusuf' },
    { userId: 'leo', name: 'Leo' },
  ]);
  JournalApi.getEntry.mockReset();
  JournalService.changeAudience.mockReset().mockResolvedValue(RESULT);
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  trees = [];
});

describe('the sheet opens with the current choice ticked (FR-002, US1-2)', () => {
  it.each([
    ['Family & Friends', { visibility: 'family_friends' }, ['family_friends']],
    ['Only me', { visibility: 'private' }, ['private']],
    ['Friends', { visibility: 'friends' }, ['friends']],
    ['Close family still pending', { visibility: 'private', pendingAudienceKind: 'immediate_family' }, ['immediate_family']],
    ['Public', { visibility: 'public' }, []],
    ['chosen people', { visibility: 'custom', sharedWith: ['omar'] }, []],
    ['an unknown audience', { visibility: 'mystery' }, []],
  ])('%s', async (_label, extra, expected) => {
    const tree = await render(sent(extra));
    expect(has(tree, 'audience-sheet')).toBe(true);
    expect(ticked(tree)).toEqual(expected);
  });

  it('currentChoiceOf never falls back to a default', () => {
    expect(currentChoiceOf({ visibility: 'public' })).toBeNull();
    expect(currentChoiceOf({ visibility: 'custom' })).toBeNull();
    expect(currentChoiceOf({})).toBeNull();
  });
});

describe('widening is one tap, no extra question (FR-003, FR-007, US1-3)', () => {
  it('Only me -> Friends saves at once', async () => {
    const tree = await render(sent({ visibility: 'private' }));
    await tap(tree, 'audience-option-friends');
    expect(JournalService.changeAudience).toHaveBeenCalledTimes(1);
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', 'friends');
    expect(has(tree, 'change-audience-confirm')).toBe(false);
    expect(onDone).toHaveBeenCalledWith(RESULT);
  });

  it('All family -> Family & Friends saves at once', async () => {
    const tree = await render(sent({ visibility: 'family' }));
    await tap(tree, 'audience-option-family_friends');
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', 'family_friends');
    expect(has(tree, 'change-audience-confirm')).toBe(false);
  });
});

describe('narrowing shows who loses it (FR-004, SC-004, US1-4, US1-5)', () => {
  it('Family & Friends -> Only me: "Omar, Yusuf and 1 other" and nothing saved yet', async () => {
    const tree = await render(sent());
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe('Omar, Yusuf and 1 other will no longer see this memory.');
    expect(has(tree, 'change-audience-keep')).toBe(true);
    expect(has(tree, 'change-audience-confirm-button')).toBe(true);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });

  it('Keep as it is closes and changes nothing', async () => {
    const tree = await render(sent());
    await tap(tree, 'audience-option-private');
    await tap(tree, 'change-audience-keep');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });

  it('Change it saves once, even tapped twice', async () => {
    let finish;
    JournalService.changeAudience.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const tree = await render(sent());
    await tap(tree, 'audience-option-private');
    const button = pressable(tree, 'change-audience-confirm-button');
    await act(async () => {
      button.props.onPress();
      button.props.onPress();
    });
    expect(JournalService.changeAudience).toHaveBeenCalledTimes(1);
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', 'private');
    await act(async () => finish(RESULT));
    expect(onDone).toHaveBeenCalledWith(RESULT);
  });

  it('a group that leaves someone out names them', async () => {
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Book club', memberCount: 2, memberIds: ['omar', 'leo'] }]);
    groupPeople.mockResolvedValue(['omar', 'leo']);
    const tree = await render(sent({ visibility: 'family' }));
    await tap(tree, 'audience-group-g1');
    expect(lineOf(tree)).toBe('Yusuf will no longer see this memory.');
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    await tap(tree, 'change-audience-confirm-button');
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', {
      visibility: 'custom',
      sharedWith: ['omar', 'leo'],
    });
  });

  it('a chosen-people memory reads its stored list, once', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'custom', sharedWith: ['omar', 'leo'], storyOf: null });
    const tree = await render(sent({ visibility: 'custom', sharedWith: ['omar', 'leo'] }));
    await tap(tree, 'audience-option-friends');
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
    expect(JournalApi.getEntry).toHaveBeenCalledWith('server-1');
    expect(lineOf(tree)).toBe('Omar and Leo will no longer see this memory.');
  });

  it('Public: "Anyone can see this memory now", saved only on Change it (FR-020)', async () => {
    const tree = await render(sent({ visibility: 'public' }));
    await tap(tree, 'audience-option-family_friends');
    expect(lineOf(tree)).toBe(CHANGE_LINES.public);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    await tap(tree, 'change-audience-confirm-button');
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', 'family_friends');
  });

  it('the server copy cannot be read: "Some people may no longer see this memory."', async () => {
    JournalApi.getEntry.mockRejectedValue(new Error('500'));
    const tree = await render(sent({ visibility: 'custom', sharedWith: ['omar'] }));
    await tap(tree, 'audience-option-family_friends');
    expect(lineOf(tree)).toBe(CHANGE_LINES.unknown);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });

  it('a chosen-people copy with no list is unknown, never "nobody"', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'custom', sharedWith: [], storyOf: null });
    const tree = await render(sent({ visibility: 'custom', sharedWith: ['omar'] }));
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe(CHANGE_LINES.unknown);
  });

  it('judges from the server, not a stale phone copy: phone Only me, server Family & Friends', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'family_friends', sharedWith: null, storyOf: null });
    const tree = await render(sent({ visibility: 'private' }));
    await tap(tree, 'audience-option-friends');
    expect(lineOf(tree)).toBe('Omar and Yusuf will no longer see this memory.');
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });

  it('judges from the server for a pending Close family the server still holds wider', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'custom', sharedWith: ['omar', 'yusuf', 'leo'], storyOf: null });
    const tree = await render(sent({ visibility: 'private', pendingAudienceKind: 'immediate_family' }));
    await tap(tree, 'audience-option-immediate_family');
    expect(lineOf(tree)).toBe('Yusuf and Leo will no longer see this memory.');
  });
});

describe('the narrator is never named (FR-016)', () => {
  it('is left out of the line, from the same single read', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'family', storyOf: { id: 'yusuf', name: 'Yusuf', isMe: false } });
    const tree = await render(sent({ visibility: 'family', narratorName: 'Yusuf' }));
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe('Omar will no longer see this memory.');
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
  });

  it('is left out even when the phone has no narrator name', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'family', storyOf: { id: 'yusuf', name: 'Yusuf', isMe: false } });
    const tree = await render(sent({ visibility: 'family', narratorName: null }));
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe('Omar will no longer see this memory.');
  });

  it('a narrator as the only one "losing" it is no narrowing: saved at once', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'family', storyOf: { id: 'yusuf', name: 'Yusuf', isMe: false } });
    const tree = await render(sent({ visibility: 'family', narratorName: 'Yusuf' }));
    await tap(tree, 'audience-option-immediate_family');
    expect(has(tree, 'change-audience-confirm')).toBe(false);
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', { audienceKind: 'immediate_family' });
  });

  it('a narrator the server copy does not name gives the general line, never names', async () => {
    JournalApi.getEntry.mockResolvedValue({ visibility: 'family', storyOf: null });
    const tree = await render(sent({ visibility: 'family', narratorName: 'Yusuf' }));
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe(CHANGE_LINES.unknown);
  });
});

describe('the narrator is locked in the sheet (FR-016, including when narrowing)', () => {
  const NARRATED = { visibility: 'family_friends', sharedWith: null, storyOf: { id: 'yusuf', name: 'Yusuf', isMe: false } };
  const row = (tree, id) => pressable(tree, `people-row-${id}`);

  it('reads the server copy once, on opening, and waits for it with the busy line', async () => {
    let answer;
    JournalApi.getEntry.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const tree = await render(sent({ narratorName: 'Yusuf' }));
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
    expect(JournalApi.getEntry).toHaveBeenCalledWith('server-1');
    expect(has(tree, 'change-audience-busy')).toBe(true);
    expect(has(tree, 'audience-option-private')).toBe(false);
    await act(async () => answer(NARRATED));
    expect(has(tree, 'change-audience-busy')).toBe(false);
    expect(ticked(tree)).toEqual(['family_friends']);
  });

  it('shows the narrator ticked and not removable in Specific people, and hands them up', async () => {
    JournalApi.getEntry.mockResolvedValue(NARRATED);
    const tree = await render(sent({ narratorName: 'Yusuf' }));
    await tap(tree, 'audience-specific-people');
    expect(row(tree, 'yusuf').props.accessibilityState).toEqual({ checked: true, disabled: true });
    await tap(tree, 'people-row-yusuf');
    expect(row(tree, 'yusuf').props.accessibilityState.checked).toBe(true);
    await tap(tree, 'people-row-omar');
    await tap(tree, 'people-save');
    // Dana loses it; the narrator is never named and is kept.
    expect(lineOf(tree)).toBe('1 person will no longer see this memory.');
    await tap(tree, 'change-audience-confirm-button');
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', {
      visibility: 'custom',
      sharedWith: ['omar', 'yusuf'],
    });
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
  });

  it('is locked even when the phone has no narrator name', async () => {
    JournalApi.getEntry.mockResolvedValue(NARRATED);
    const tree = await render(sent({ narratorName: null }));
    await tap(tree, 'audience-specific-people');
    expect(row(tree, 'yusuf').props.accessibilityState).toEqual({ checked: true, disabled: true });
  });

  it('a group choice hands the narrator up with the group, from the one read', async () => {
    JournalApi.getEntry.mockResolvedValue(NARRATED);
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Book club', memberCount: 2, memberIds: ['omar', 'leo'] }]);
    groupPeople.mockResolvedValue(['omar', 'leo']);
    const tree = await render(sent({ narratorName: 'Yusuf' }));
    await tap(tree, 'audience-group-g1');
    await tap(tree, 'change-audience-confirm-button');
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', {
      visibility: 'custom',
      sharedWith: ['omar', 'leo', 'yusuf'],
    });
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
  });

  it('no narrator on the server copy: nobody locked', async () => {
    const tree = await render(sent());
    await tap(tree, 'audience-specific-people');
    expect(row(tree, 'yusuf').props.accessibilityState).toEqual({ checked: false });
  });

  it('a failed opening read locks nobody, and a choice still gets the general line, read once', async () => {
    JournalApi.getEntry.mockRejectedValue(new Error('500'));
    const tree = await render(sent({ narratorName: 'Yusuf' }));
    expect(has(tree, 'change-audience-busy')).toBe(false);
    await tap(tree, 'audience-option-private');
    expect(lineOf(tree)).toBe(CHANGE_LINES.unknown);
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(1);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });

  it('each opening reads again, once', async () => {
    JournalApi.getEntry.mockResolvedValue(NARRATED);
    const entry = sent({ narratorName: 'Yusuf' });
    const tree = await render(entry);
    const props = { entry, onClose, onDone, onError };
    await act(async () => tree.update(<ChangeAudienceFlow visible={false} {...props} />));
    await act(async () => tree.update(<ChangeAudienceFlow visible {...props} />));
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(2);
    await tap(tree, 'audience-option-private');
    expect(JournalApi.getEntry).toHaveBeenCalledTimes(2);
  });
});

describe('nothing is saved without a clear answer (FR-005)', () => {
  it('the new people cannot be read: nothing saved, and it says so', async () => {
    wordPeople.mockImplementation(async (word) => {
      if (word === 'friends') throw new Error('500');
      return WORD_PEOPLE[word];
    });
    const tree = await render(sent());
    await tap(tree, 'audience-option-friends');
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith('check_failed', CHANGE_LINES.checkFailed);
    expect(has(tree, 'change-audience-confirm')).toBe(false);
  });

  it('offline: nothing read, nothing saved, and it says so', async () => {
    NetworkMonitor.online = false;
    const tree = await render(sent({ visibility: 'private' }));
    await tap(tree, 'audience-option-friends');
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    expect(wordPeople).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith('offline', CHANGE_LINES.offline);
  });

  it('a refused change is reported with its code', async () => {
    JournalService.changeAudience.mockRejectedValue(Object.assign(new Error('no'), { code: 'change_failed' }));
    const tree = await render(sent({ visibility: 'private' }));
    await tap(tree, 'audience-option-friends');
    expect(onError).toHaveBeenCalledWith('change_failed', CHANGE_LINES.changeFailed);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('dismissing, before or at the line, saves nothing', async () => {
    const tree = await render(sent());
    await tap(tree, 'audience-sheet-cancel-button');
    await tap(tree, 'audience-option-private');
    await tap(tree, 'audience-sheet-backdrop');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
  });
});

describe('closing while it works', () => {
  it('closed while the opening read runs: a late answer saves nothing, even if the caller keeps it shown', async () => {
    let answer;
    JournalApi.getEntry.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const tree = await render(sent({ visibility: 'private' }));
    expect(has(tree, 'change-audience-busy')).toBe(true);
    await tap(tree, 'audience-sheet-backdrop');
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => answer({ visibility: 'private', storyOf: null }));
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    expect(has(tree, 'change-audience-confirm')).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('closed while checking: a late answer saves nothing, even if the caller keeps it shown', async () => {
    let answer;
    wordPeople.mockImplementation((word) =>
      word === 'friends' ? new Promise((resolve) => { answer = resolve; }) : Promise.resolve(WORD_PEOPLE[word]),
    );
    const tree = await render(sent({ visibility: 'family' }));
    await tap(tree, 'audience-option-friends');
    expect(has(tree, 'change-audience-busy')).toBe(true);
    await tap(tree, 'audience-sheet-backdrop');
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => answer(WORD_PEOPLE.friends));
    expect(JournalService.changeAudience).not.toHaveBeenCalled();
    expect(has(tree, 'change-audience-confirm')).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('closing while the change is sent is ignored, and its answer is reported', async () => {
    let finish;
    JournalService.changeAudience.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const tree = await render(sent({ visibility: 'private' }));
    await tap(tree, 'audience-option-friends');
    await tap(tree, 'audience-sheet-backdrop');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish(RESULT));
    expect(onDone).toHaveBeenCalledWith(RESULT);
  });
});

describe('a memory not yet sent (research R3)', () => {
  it('has no line: narrowing is saved at once, nothing read', async () => {
    const tree = await render(sent({ serverId: null }));
    await tap(tree, 'audience-option-private');
    expect(has(tree, 'change-audience-confirm')).toBe(false);
    expect(wordPeople).not.toHaveBeenCalled();
    expect(JournalApi.getEntry).not.toHaveBeenCalled();
    expect(JournalService.changeAudience).toHaveBeenCalledWith('local-1', 'private');
  });
});

describe('losingLine', () => {
  it.each([
    [['Omar'], 1, 'Omar will no longer see this memory.'],
    [['Omar', 'Yusuf'], 2, 'Omar and Yusuf will no longer see this memory.'],
    [['Omar', 'Yusuf'], 3, 'Omar, Yusuf and 1 other will no longer see this memory.'],
    [['Omar', 'Yusuf', 'Leo'], 5, 'Omar, Yusuf and 3 others will no longer see this memory.'],
    [['Omar'], 2, 'Omar and 1 other will no longer see this memory.'],
    [[], 1, '1 person will no longer see this memory.'],
    [[], 4, '4 people will no longer see this memory.'],
  ])('%j of %i', (names, total, expected) => {
    expect(losingLine(names, total)).toBe(expected);
  });
});

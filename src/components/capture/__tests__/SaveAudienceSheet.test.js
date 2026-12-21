/**
 * 013 T027 -- `SaveAudienceSheet`.
 *
 * What is pinned down here:
 *   - the options are exactly **Only me, Family, Friends, Family & Friends**, in that order,
 *     with **Family pre-selected** and nothing else selected (FR-010);
 *   - no title and no other field is asked for (FR-010): there is nothing to type into;
 *   - tapping one calls `onChoose` with today's visibility value -- `private`, `family`,
 *     `friends` or `family_friends` (research R13, and `VisibilityOptions` in
 *     `src/components/journal/JournalComposeModal.js`), and with nothing else;
 *   - **dismissing calls `onDismiss` and never `onChoose`, by any route the sheet offers**
 *     (FR-011).
 *
 * That last one is the load-bearing case, and it is here in the strongest form the component
 * allows. FR-011: *"A memory MUST NOT be saved without an explicit audience choice from that
 * sheet."* This project's standing rule is that **sharing fails closed** -- if the audience
 * cannot be reliably determined, never store a partial audience and never fall back to a
 * different one. A dismissal that saves anything, or that reports *any* audience upward, is
 * exactly the failure that rule exists to prevent. So every dismissal route is checked, not
 * one of them: the backdrop, the hardware back button (`Modal`'s `onRequestClose`) and Cancel.
 * The last test walks all three in one render and asserts `onChoose` was never called with
 * anything at all.
 *
 * The sheet is **presentational**: it has no save logic, no network, no idea whether it was
 * opened for a new memory or to re-share a refused one. That is deliberate -- the card's
 * re-share reuses this same component (T035/T036). FR-010's *"Save on an edit MUST save
 * straight away, keeping the memory's existing audience, no sheet"* is the **caller's** rule,
 * so there is no edit mode here to test.
 */

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';

import SaveAudienceSheet, { FAMILY_LINES } from '../SaveAudienceSheet';
import { listGroups, groupPeople, connections, previewFamily } from '../../../services/AudienceService';
import { useAuth } from '../../../context/AuthContext';

// 058 T007: the sheet reads the person's groups when it opens, with the signed-in token.
jest.mock('../../../services/AudienceService', () => ({
  listGroups: jest.fn(),
  groupPeople: jest.fn(),
  connections: jest.fn(),
  previewFamily: jest.fn(),
}));
// Every render here is signed in.
jest.mock('../../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: jest.fn(() => ({ accessToken: 'token-1' })),
}));

// 058 T012: count ActivityIndicator renders, to prove a loading state never flashes offline.
const mockActivityIndicatorRenders = jest.fn();
jest.mock('react-native/Libraries/Components/ActivityIndicator/ActivityIndicator', () => {
  const R = require('react');
  const Stub = (props) => {
    mockActivityIndicatorRenders();
    return R.createElement('ActivityIndicator', props);
  };
  return { __esModule: true, default: Stub };
});
const activityIndicatorRenders = mockActivityIndicatorRenders;

// 058 T012: a controllable connection. Listeners are called on every change.
jest.mock('../../../sync/NetworkMonitor', () => {
  const listeners = new Set();
  const monitor = {
    online: true,
    isOnline: jest.fn(() => monitor.online),
    addListener: jest.fn((cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }),
    setOnline(value) {
      monitor.online = value;
      listeners.forEach((cb) => cb({}, null));
    },
  };
  return { NetworkMonitor: monitor };
});
const { NetworkMonitor } = require('../../../sync/NetworkMonitor');

global.IS_REACT_ACT_ENVIRONMENT = true;

/** Today's visibility values (research R13), in the order the sheet must show them. */
const EXPECTED_OPTIONS = [
  { testID: 'audience-option-private', label: 'Only me', value: 'private' },
  { testID: 'audience-option-immediate_family', label: 'Close family', value: 'immediate_family' },
  { testID: 'audience-option-family', label: 'All family', value: 'family' },
  { testID: 'audience-option-friends', label: 'Friends', value: 'friends' },
  { testID: 'audience-option-family_friends', label: 'Family & Friends', value: 'family_friends' },
];

let trees = [];
let onChoose;
let onDismiss;

const render = async (props = {}) => {
  let tree;
  // Awaited: `@expo/vector-icons` loads its font asynchronously and sets state when it
  // resolves, which outside `act` would add a warning to the suite's output.
  await act(async () => {
    tree = renderer.create(
      <SaveAudienceSheet visible onChoose={onChoose} onDismiss={onDismiss} {...props} />,
    );
  });
  trees.push(tree);
  return tree;
};

const pressable = (tree, testID) =>
  tree.root.findAll((n) => n.props?.testID === testID && typeof n.props?.onPress === 'function')[0];

const nodeAt = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID)[0];

const has = (tree, testID) => tree.root.findAll((n) => n.props?.testID === testID).length > 0;

const tap = async (tree, testID) => {
  const target = pressable(tree, testID);
  expect(target).toBeDefined();
  await act(async () => {
    target.props.onPress();
  });
};

/** Every option the sheet shows, in render order. */
const optionIds = (tree) =>
  tree.root
    .findAll(
      (n) =>
        typeof n.props?.testID === 'string' &&
        n.props.testID.startsWith('audience-option-') &&
        typeof n.props?.onPress === 'function',
    )
    .map((n) => n.props.testID)
    .filter((id, index, all) => all.indexOf(id) === index);

const textIn = (node) => {
  const texts = [];
  node.findAll((n) => typeof n.type === 'string' || typeof n.type === 'function').forEach((n) => {
    const { children } = n.props ?? {};
    if (typeof children === 'string') texts.push(children);
    else if (Array.isArray(children)) children.forEach((c) => {
      if (typeof c === 'string') texts.push(c);
    });
  });
  return texts.join(' ');
};

beforeEach(() => {
  onChoose = jest.fn();
  onDismiss = jest.fn();
  useAuth.mockImplementation(() => ({ accessToken: 'token-1' }));
  NetworkMonitor.online = true;
  listGroups.mockReset();
  groupPeople.mockReset();
  connections.mockReset();
  // 065: the family preview is not what the older tests are about; it fails, which the sheet
  // treats like offline (no names, no counts, saving still works).
  previewFamily.mockReset();
  previewFamily.mockRejectedValue(new Error('no preview'));
  // The 013 tests below are about the four choices; a person with no groups leaves them as
  // they were.
  listGroups.mockResolvedValue([]);
});

afterEach(() => {
  trees.forEach((tree) => act(() => tree.unmount()));
  trees = [];
});

describe('SaveAudienceSheet: the audiences, Close family pre-selected (FR-010, 065 FR-009)', () => {
  it('offers exactly Only me, Close family, All family, Friends and Family & Friends, in that order', async () => {
    const tree = await render();

    expect(optionIds(tree)).toEqual(EXPECTED_OPTIONS.map((option) => option.testID));

    EXPECTED_OPTIONS.forEach(({ testID, label }) => {
      expect(textIn(nodeAt(tree, testID))).toContain(label);
    });
  });

  it('pre-selects Close family, and nothing else', async () => {
    const tree = await render();

    EXPECTED_OPTIONS.forEach(({ testID, value }) => {
      const option = pressable(tree, testID);
      const selected = value === 'immediate_family';
      expect(option.props.accessibilityState).toEqual(
        expect.objectContaining({ selected }),
      );
      // The tick is on the pre-selected one only.
      expect(has(tree, `${testID}-selected`)).toBe(selected);
    });
  });

  /**
   * Fix round 1 after the whole-branch review, Important 2. The Journal's quick bar carries its
   * own "Who can see this?" picker, and what the person leaves it on now travels with the note
   * into this sheet. Without that, somebody who picked **Only me** on the bar and tapped Send
   * arrived at a sheet pre-selecting **Family** -- their choice discarded, and the replacement
   * *wider* than what they asked for, which is the one direction this project's "sharing fails
   * closed" rule forbids.
   *
   * It is still only a pre-selection: nothing is ever sent without a tap (the dismissal block
   * below is unchanged and still the load-bearing one).
   */
  it('pre-selects the audience it is given instead of Family, when the caller carries one', async () => {
    const tree = await render({ preSelected: 'private' });

    EXPECTED_OPTIONS.forEach(({ testID, value }) => {
      const selected = value === 'private';
      expect(pressable(tree, testID).props.accessibilityState).toEqual(
        expect.objectContaining({ selected }),
      );
      expect(has(tree, `${testID}-selected`)).toBe(selected);
    });
  });

  it('honours each of the four, so the carried value is not special-cased to one of them', async () => {
    for (const { value } of EXPECTED_OPTIONS) {
      const tree = await render({ preSelected: value });
      const ticked = EXPECTED_OPTIONS.filter(({ testID }) => has(tree, `${testID}-selected`));
      expect(ticked.map((option) => option.value)).toEqual([value]);
    }
  });

  it('falls back to Close family when it is given nothing, which is every caller that carries no choice', async () => {
    const tree = await render({ preSelected: undefined });

    expect(
      EXPECTED_OPTIONS.filter(({ testID }) => has(tree, `${testID}-selected`)).map((o) => o.value),
    ).toEqual(['immediate_family']);
  });

  it('ticks nothing at all for a value it does not offer, rather than falling back to a wider one', async () => {
    // Fail closed: an unrecognised audience is a caller bug, and the safe shape of that bug is
    // a sheet with no tick -- where the person has to say what they mean -- not a sheet quietly
    // suggesting Family, which may be wider than they wanted.
    const tree = await render({ preSelected: 'everyone' });

    expect(EXPECTED_OPTIONS.filter(({ testID }) => has(tree, `${testID}-selected`))).toEqual([]);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('asks for no title and no other field (FR-010)', async () => {
    const tree = await render();

    expect(tree.root.findAllByType(TextInput)).toHaveLength(0);
  });

  it('lifts the sheet above the keyboard on iOS only (058 review)', async () => {
    const { Platform } = require('react-native');
    const original = Platform.OS;
    try {
      Platform.OS = 'ios';
      let tree = await render();
      expect(tree.root.findByProps({ testID: 'audience-sheet-keyboard' }).props.behavior).toBe('padding');
      Platform.OS = 'android';
      tree = await render();
      expect(tree.root.findByProps({ testID: 'audience-sheet-keyboard' }).props.behavior).toBeUndefined();
    } finally {
      Platform.OS = original;
    }
  });

  it('renders nothing while it is not visible', async () => {
    const tree = await render({ visible: false });

    expect(optionIds(tree)).toEqual([]);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });
});

describe('SaveAudienceSheet: a tap is the save (FR-010, research R13)', () => {
  EXPECTED_OPTIONS.forEach(({ testID, label, value }) => {
    it(`“${label}” calls onChoose with "${value}"`, async () => {
      const tree = await render();

      await tap(tree, testID);

      expect(onChoose).toHaveBeenCalledTimes(1);
      // 065: Close family is a named kind, not a word; the others are the words they always were.
      expect(onChoose).toHaveBeenCalledWith(
        value === 'immediate_family' ? { audienceKind: 'immediate_family' } : value,
      );
      // A choice is not a dismissal; the caller closes the sheet itself.
      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  it('sends only the four real visibility words and the one named kind, and invents none', async () => {
    const tree = await render();

    const sent = [];
    for (const { testID } of EXPECTED_OPTIONS) {
      // eslint-disable-next-line no-await-in-loop
      await tap(tree, testID);
      sent.push(onChoose.mock.calls[onChoose.mock.calls.length - 1][0]);
    }

    expect(sent).toEqual([
      'private',
      { audienceKind: 'immediate_family' },
      'family',
      'friends',
      'family_friends',
    ]);
    onChoose.mock.calls.forEach((call) => {
      expect(call).toHaveLength(1); // the visibility, and nothing beside it
    });
  });
});

describe('SaveAudienceSheet: dismissing never saves (FR-011, sharing fails closed)', () => {
  it('reports the backdrop as a dismissal and saves nothing', async () => {
    const tree = await render();

    await tap(tree, 'audience-sheet-backdrop');

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('reports Cancel as a dismissal and saves nothing', async () => {
    const tree = await render();

    await tap(tree, 'audience-sheet-cancel-button');

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('reports the hardware back button as a dismissal and saves nothing', async () => {
    const tree = await render();

    // Android's back button reaches a Modal through onRequestClose, which is the one
    // dismissal route with no control on screen to tap.
    const modal = tree.root.findAll((n) => n.props?.testID === 'audience-sheet-modal')[0];
    expect(modal).toBeDefined();
    expect(typeof modal.props.onRequestClose).toBe('function');

    await act(async () => {
      modal.props.onRequestClose();
    });

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('never calls onChoose on any dismissal route, with anything at all', async () => {
    const tree = await render();

    const modal = tree.root.findAll((n) => n.props?.testID === 'audience-sheet-modal')[0];

    await tap(tree, 'audience-sheet-backdrop');
    await tap(tree, 'audience-sheet-cancel-button');
    await act(async () => {
      modal.props.onRequestClose();
    });

    expect(onDismiss).toHaveBeenCalledTimes(3);
    // Not "not called with the pre-selected value" -- not called, full stop. A dismissal
    // that reported any audience at all would be the partial audience the standing rule
    // forbids.
    expect(onChoose).not.toHaveBeenCalled();
    expect(onChoose.mock.calls).toEqual([]);
  });

  it('offers no dismissal route that is not one of those three', async () => {
    const tree = await render();

    const controls = Array.from(
      new Set(
        tree.root
          .findAll(
            (n) => typeof n.props?.onPress === 'function' && typeof n.props?.testID === 'string',
          )
          .map((n) => n.props.testID),
      ),
    ).sort();

    expect(controls).toEqual([
      'audience-option-family',
      'audience-option-family_friends',
      'audience-option-friends',
      'audience-option-immediate_family',
      'audience-option-private',
      'audience-sheet-backdrop',
      'audience-sheet-cancel-button',
      // 058 T011: opens the list of people; it saves nothing by itself.
      'audience-specific-people',
    ]);
    // Nothing pressable hides from the list above, so no untested route can save or dismiss.
    expect(
      tree.root.findAll(
        (n) => typeof n.props?.onPress === 'function' && typeof n.props?.testID !== 'string',
      ),
    ).toHaveLength(0);
  });
});


/* ------------------------------------------------------------------------------------------ *
 * 058 T007 -- the person's groups, under the four choices (FR-001, FR-002, FR-004, FR-005).
 * ------------------------------------------------------------------------------------------ */

const GROUPS = [
  { id: 'g-cousins', name: 'Cousins', memberCount: 3 },
  { id: 'g-neighbours', name: 'Neighbours', memberCount: 5 },
];

/** A promise the test settles by hand, to hold a read "in flight". */
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

/** Every pressable row of the sheet, in render order (options and groups). */
const rowIds = (tree) =>
  tree.root
    .findAll(
      (n) =>
        typeof n.props?.testID === 'string' &&
        (n.props.testID.startsWith('audience-option-') || n.props.testID.startsWith('audience-group-')) &&
        typeof n.props?.onPress === 'function',
    )
    .map((n) => n.props.testID)
    .filter((id, index, all) => all.indexOf(id) === index);

describe('SaveAudienceSheet: groups under the four choices (058 FR-001)', () => {
  it('reads the groups with the signed-in token when it opens', async () => {
    listGroups.mockResolvedValue(GROUPS);
    await render();

    expect(listGroups).toHaveBeenCalledTimes(1);
    expect(listGroups).toHaveBeenCalledWith('token-1');
  });

  it('does not read the groups while it is closed', async () => {
    await render({ visible: false });

    expect(listGroups).not.toHaveBeenCalled();
  });

  it('shows the four choices, then each group with its size, in that order', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const tree = await render();

    expect(rowIds(tree)).toEqual([
      ...EXPECTED_OPTIONS.map((o) => o.testID),
      'audience-group-g-cousins',
      'audience-group-g-neighbours',
    ]);
    expect(textIn(nodeAt(tree, 'audience-group-g-cousins'))).toContain('Cousins');
    expect(textIn(nodeAt(tree, 'audience-group-g-cousins'))).toContain('3 people');
    expect(textIn(nodeAt(tree, 'audience-group-g-neighbours'))).toContain('5 people');
  });

  it("075 T014: each group shows its picture or initials beside its name; the built-in rows keep their icons", async () => {
    listGroups.mockResolvedValue([
      { id: 'g-a', name: 'Close family', memberCount: 3, picture: 'emoji:house' },
      { id: 'g-b', name: 'Book club', memberCount: 2, picture: null },
    ]);
    const tree = await render();
    const pic = (id) => nodeAt(tree, id).findAll((n) => typeof n.type === 'string' && n.props?.testID === 'group-picture');
    expect(pic('audience-group-g-a')).toHaveLength(1);
    expect(textIn(nodeAt(tree, 'audience-group-g-a'))).toContain('\u{1F3E0}');
    expect(pic('audience-group-g-b')).toHaveLength(1);
    expect(textIn(nodeAt(tree, 'audience-group-g-b'))).toContain('BC');
    ['private', 'immediate_family', 'family', 'friends', 'family_friends'].forEach((v) => {
      expect(nodeAt(tree, `audience-option-${v}`).findAll((n) => n.props?.testID === 'group-picture')).toHaveLength(0);
    });
  });

  it('says "1 person" for a group of one', async () => {
    listGroups.mockResolvedValue([{ id: 'g-1', name: 'Gran', memberCount: 1 }]);
    const tree = await render();

    expect(textIn(nodeAt(tree, 'audience-group-g-1'))).toContain('1 person');
  });

  it('keeps the pre-selection on the four choices and ticks no group', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const tree = await render();

    expect(has(tree, 'audience-option-immediate_family-selected')).toBe(true);
    GROUPS.forEach(({ id }) => {
      expect(pressable(tree, `audience-group-${id}`).props.accessibilityState).toEqual(
        expect.objectContaining({ selected: false }),
      );
    });
  });

  it('never makes the four choices wait for the groups', async () => {
    const read = deferred();
    listGroups.mockReturnValue(read.promise);
    const tree = await render();

    // The read is still in flight: the four are there and work.
    expect(has(tree, 'audience-groups-loading')).toBe(true);
    await tap(tree, 'audience-option-friends');
    expect(onChoose).toHaveBeenCalledWith('friends');
  });

  it('puts the rows in a scrolling list and keeps Cancel outside it, always reachable', async () => {
    listGroups.mockResolvedValue(
      Array.from({ length: 30 }, (_, i) => ({ id: `g-${i}`, name: `Group ${i}`, memberCount: 2 })),
    );
    const tree = await render();

    const scroll = nodeAt(tree, 'audience-sheet-scroll');
    expect(scroll).toBeDefined();
    const inScroll = (testID) => scroll.findAll((n) => n.props?.testID === testID).length > 0;
    expect(inScroll('audience-option-family')).toBe(true);
    expect(inScroll('audience-group-g-29')).toBe(true);
    expect(inScroll('audience-sheet-cancel-button')).toBe(false);
    expect(has(tree, 'audience-sheet-cancel-button')).toBe(true);
  });

  it('says groups can be made in Settings when the person has none', async () => {
    listGroups.mockResolvedValue([]);
    const tree = await render();

    expect(textIn(nodeAt(tree, 'audience-groups-none'))).toMatch(/^No groups yet. You can make groups in Settings./);
    expect(textIn(nodeAt(tree, 'audience-groups-none'))).not.toMatch(/website/i);
    expect(rowIds(tree)).toEqual(EXPECTED_OPTIONS.map((o) => o.testID));
  });

  it('shows a group with nobody in it, but it cannot be chosen', async () => {
    listGroups.mockResolvedValue([{ id: 'g-empty', name: 'Book club', memberCount: 0 }]);
    const tree = await render();

    const row = nodeAt(tree, 'audience-group-g-empty');
    expect(row).toBeDefined();
    expect(textIn(row)).toContain('Book club');
    const button = pressable(tree, 'audience-group-g-empty');
    expect(button.props.disabled).toBe(true);
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));

    await act(async () => {
      button.props.onPress();
    });
    expect(groupPeople).not.toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('outside a signed-in session it asks nobody, says the groups could not be read, and the four still work', async () => {
    useAuth.mockImplementation(() => {
      throw new Error('useAuth must be used within an AuthProvider');
    });
    const tree = await render();

    expect(listGroups).not.toHaveBeenCalled();
    expect(has(tree, 'audience-groups-failed')).toBe(true);
    await tap(tree, 'audience-option-family');
    expect(onChoose).toHaveBeenCalledWith('family');
  });

  it('says so when the groups cannot be read, and the four choices still work', async () => {
    listGroups.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
    const tree = await render();

    expect(has(tree, 'audience-groups-failed')).toBe(true);
    expect(has(tree, 'audience-groups-none')).toBe(false);
    expect(rowIds(tree)).toEqual(EXPECTED_OPTIONS.map((o) => o.testID));
    await tap(tree, 'audience-option-private');
    expect(onChoose).toHaveBeenCalledWith('private');
  });
});

describe('SaveAudienceSheet: a group tap saves for its people (058 FR-002, FR-005)', () => {
  it('asks who the group means now and saves for exactly them, in one tap', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockResolvedValue(['u-1', 'u-2', 'u-3']);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');

    expect(groupPeople).toHaveBeenCalledWith('g-cousins', 'token-1');
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-1', 'u-2', 'u-3'] });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('does nothing on a second tap while the first is waiting', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const people = deferred();
    groupPeople.mockReturnValue(people.promise);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');
    await tap(tree, 'audience-group-g-cousins');
    await tap(tree, 'audience-group-g-neighbours');
    expect(groupPeople).toHaveBeenCalledTimes(1);

    await act(async () => {
      people.resolve(['u-1']);
    });
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-1'] });
  });

  it('saves nothing and says so when the people cannot be read', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).not.toHaveBeenCalled();
    expect(textIn(nodeAt(tree, 'audience-group-error'))).toMatch(/nothing was saved/i);
  });

  it('saves nothing and says so when the group means nobody now', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockRejectedValue(Object.assign(new Error('none'), { code: 'nobody_in_group' }));
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).not.toHaveBeenCalled();
    const message = textIn(nodeAt(tree, 'audience-group-error'));
    expect(message).toMatch(/nobody/i);
    expect(message).toMatch(/nothing was saved/i);
  });

  it('lets the person try again after a failure', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople
      .mockRejectedValueOnce(Object.assign(new Error('down'), { status: 503 }))
      .mockResolvedValueOnce(['u-9']);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');
    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-9'] });
  });

  it('never saves an empty list, even if one comes back', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockResolvedValue([]);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).not.toHaveBeenCalled();
    expect(has(tree, 'audience-group-error')).toBe(true);
  });
});

describe('SaveAudienceSheet: leaving while a group is being read saves nothing (058 FR-004)', () => {
  const dismissRoutes = {
    Cancel: async (tree) => tap(tree, 'audience-sheet-cancel-button'),
    'the backdrop': async (tree) => tap(tree, 'audience-sheet-backdrop'),
    'the back button': async (tree) => {
      await act(async () => {
        nodeAt(tree, 'audience-sheet-modal').props.onRequestClose();
      });
    },
  };

  Object.entries(dismissRoutes).forEach(([route, dismiss]) => {
    it(`ignores the late answer after ${route}`, async () => {
      listGroups.mockResolvedValue(GROUPS);
      const people = deferred();
      groupPeople.mockReturnValue(people.promise);
      const tree = await render();

      await tap(tree, 'audience-group-g-cousins');
      await dismiss(tree);
      await act(async () => {
        people.resolve(['u-1', 'u-2']);
      });

      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(onChoose).not.toHaveBeenCalled();
    });
  });

  it('ignores the late answer after the caller closes the sheet', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const people = deferred();
    groupPeople.mockReturnValue(people.promise);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');
    await act(async () => {
      tree.update(<SaveAudienceSheet visible={false} onChoose={onChoose} onDismiss={onDismiss} />);
    });
    await act(async () => {
      people.resolve(['u-1']);
    });

    expect(onChoose).not.toHaveBeenCalled();
  });

  it('a word tapped while a group is waiting wins, and the late group answer is ignored', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const people = deferred();
    groupPeople.mockReturnValue(people.promise);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');
    await tap(tree, 'audience-option-private');
    await act(async () => {
      people.resolve(['u-1']);
    });

    expect(onChoose.mock.calls).toEqual([['private']]);
  });
});

describe('SaveAudienceSheet: closing resets the groups (058 T007 review, Minor)', () => {
  it('reopening never shows the previous opening\'s groups while the new read is waiting', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const tree = await render();
    expect(has(tree, 'audience-group-g-cousins')).toBe(true);

    await act(async () => {
      tree.update(<SaveAudienceSheet visible={false} onChoose={onChoose} onDismiss={onDismiss} />);
    });

    // What the reopened sheet first commits, seen from inside the read it starts.
    let groupsOnScreenAtRead = null;
    const read = deferred();
    listGroups.mockImplementation(() => {
      groupsOnScreenAtRead = has(tree, 'audience-group-g-cousins');
      return read.promise;
    });
    await act(async () => {
      tree.update(<SaveAudienceSheet visible onChoose={onChoose} onDismiss={onDismiss} />);
    });

    expect(groupsOnScreenAtRead).toBe(false);
    expect(has(tree, 'audience-groups-loading')).toBe(true);
    expect(has(tree, 'audience-group-g-cousins')).toBe(false);
  });
});

/* ------------------------------------------------------------------------------------------ *
 * 058 T011 -- "Specific people" opens the PeopleChooser inside the sheet (FR-001, FR-003,
 * FR-004; US2 acceptance 2 and 3).
 * ------------------------------------------------------------------------------------------ */

const PEOPLE = [
  { userId: 'u-lina', name: 'Lina' },
  { userId: 'u-omar', name: 'Omar' },
  { userId: 'u-sami', name: 'Sami' },
];

/** Every pressable in the sheet's scrolling list, in render order. */
const scrollRowIds = (tree) =>
  nodeAt(tree, 'audience-sheet-scroll')
    .findAll((n) => typeof n.props?.testID === 'string' && typeof n.props?.onPress === 'function')
    .map((n) => n.props.testID)
    .filter((id, index, all) => all.indexOf(id) === index);

const openPeople = async (tree) => tap(tree, 'audience-specific-people');

describe('SaveAudienceSheet: the Specific people row (058 FR-001)', () => {
  it('comes after the groups, inside the scrolling list, with Cancel still outside it', async () => {
    listGroups.mockResolvedValue(GROUPS);
    const tree = await render();

    expect(scrollRowIds(tree)).toEqual([
      ...EXPECTED_OPTIONS.map((o) => o.testID),
      'audience-group-g-cousins',
      'audience-group-g-neighbours',
      'audience-specific-people',
    ]);
    expect(textIn(nodeAt(tree, 'audience-specific-people'))).toContain('Specific people');
    expect(has(tree, 'audience-sheet-cancel-button')).toBe(true);
  });

  it('is there when the person has no groups, and when the groups could not be read', async () => {
    listGroups.mockResolvedValue([]);
    const none = await render();
    expect(has(none, 'audience-specific-people')).toBe(true);

    listGroups.mockRejectedValue(new Error('down'));
    const failed = await render();
    expect(has(failed, 'audience-specific-people')).toBe(true);
  });

  it('does not read the people until it is tapped', async () => {
    await render();

    expect(connections).not.toHaveBeenCalled();
  });
});

describe('SaveAudienceSheet: choosing specific people (058 FR-003, US2)', () => {
  it('shows the chooser in place of the list and reads the people with the signed-in token', async () => {
    const read = deferred();
    connections.mockReturnValue(read.promise);
    const tree = await render();

    await openPeople(tree);

    expect(connections).toHaveBeenCalledTimes(1);
    expect(connections).toHaveBeenCalledWith('token-1');
    expect(has(tree, 'people-chooser')).toBe(true);
    expect(has(tree, 'people-loading')).toBe(true);
    // The list and Cancel are swapped out, as the prototype does.
    expect(has(tree, 'audience-option-family')).toBe(false);
    expect(has(tree, 'audience-sheet-cancel-button')).toBe(false);

    await act(async () => {
      read.resolve(PEOPLE);
    });
    expect(has(tree, 'people-row-u-lina')).toBe(true);
    expect(has(tree, 'people-row-u-sami')).toBe(true);
  });

  it('saves for exactly the two people ticked, once (US2 acceptance 2)', async () => {
    connections.mockResolvedValue(PEOPLE);
    const tree = await render();

    await openPeople(tree);
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');

    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-lina', 'u-sami'] });
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('saves nothing with nobody ticked', async () => {
    connections.mockResolvedValue(PEOPLE);
    const tree = await render();

    await openPeople(tree);
    await act(async () => {
      pressable(tree, 'people-save').props.onPress();
    });

    expect(onChoose).not.toHaveBeenCalled();
  });

  it('says the people could not be read, and saves nothing, when the read fails', async () => {
    connections.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }));
    const tree = await render();

    await openPeople(tree);

    expect(has(tree, 'people-failed')).toBe(true);
    expect(has(tree, 'people-none')).toBe(false);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('says there is nobody to pick when the person has no connections', async () => {
    connections.mockResolvedValue([]);
    const tree = await render();

    await openPeople(tree);

    expect(has(tree, 'people-none')).toBe(true);
  });

  it('outside a signed-in session it asks nobody and says the people could not be read', async () => {
    useAuth.mockImplementation(() => {
      throw new Error('useAuth must be used within an AuthProvider');
    });
    const tree = await render();

    await openPeople(tree);

    expect(connections).not.toHaveBeenCalled();
    expect(has(tree, 'people-failed')).toBe(true);
  });

  it('reads the people afresh at every opening, and starts with nobody ticked', async () => {
    connections.mockResolvedValue(PEOPLE);
    const tree = await render();

    await openPeople(tree);
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-back');
    await openPeople(tree);

    expect(connections).toHaveBeenCalledTimes(2);
    expect(pressable(tree, 'people-row-u-sami').props.accessibilityState).toEqual({ checked: false });
    expect(pressable(tree, 'people-save').props.disabled).toBe(true);
  });
});

describe('SaveAudienceSheet: leaving the people saves nothing (058 FR-004, US2 acceptance 3)', () => {
  it('Back returns to the sheet\'s list and saves nothing', async () => {
    connections.mockResolvedValue(PEOPLE);
    const tree = await render();

    await openPeople(tree);
    await tap(tree, 'people-row-u-sami');
    await tap(tree, 'people-back');

    expect(has(tree, 'people-chooser')).toBe(false);
    expect(has(tree, 'audience-option-family')).toBe(true);
    expect(has(tree, 'audience-sheet-cancel-button')).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  const closeRoutes = {
    'the backdrop': async (tree) => tap(tree, 'audience-sheet-backdrop'),
  };

  Object.entries(closeRoutes).forEach(([route, close]) => {
    it(`closing by ${route} with people ticked saves nothing`, async () => {
      connections.mockResolvedValue(PEOPLE);
      const tree = await render();

      await openPeople(tree);
      await tap(tree, 'people-row-u-sami');
      await tap(tree, 'people-row-u-lina');
      await close(tree);

      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(onChoose).not.toHaveBeenCalled();
    });
  });

  it('a late read after Back is ignored, and never fills a later opening', async () => {
    const first = deferred();
    const second = deferred();
    connections.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const tree = await render();

    await openPeople(tree);
    await tap(tree, 'people-back');
    await act(async () => {
      first.resolve([{ userId: 'u-stale', name: 'Stale' }]);
    });
    expect(has(tree, 'people-chooser')).toBe(false);

    await openPeople(tree);
    expect(has(tree, 'people-loading')).toBe(true);
    expect(has(tree, 'people-row-u-stale')).toBe(false);

    await act(async () => {
      second.resolve(PEOPLE);
    });
    expect(has(tree, 'people-row-u-stale')).toBe(false);
    expect(has(tree, 'people-row-u-lina')).toBe(true);
  });

  it('a late read after the caller closes the sheet is ignored, and the sheet reopens on its list', async () => {
    const read = deferred();
    connections.mockReturnValue(read.promise);
    const tree = await render();

    await openPeople(tree);
    await act(async () => {
      tree.update(<SaveAudienceSheet visible={false} onChoose={onChoose} onDismiss={onDismiss} />);
    });
    await act(async () => {
      read.resolve(PEOPLE);
    });
    await act(async () => {
      tree.update(<SaveAudienceSheet visible onChoose={onChoose} onDismiss={onDismiss} />);
    });

    expect(has(tree, 'people-chooser')).toBe(false);
    expect(has(tree, 'audience-option-family')).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
  });
});

describe('SaveAudienceSheet: offline (058 FR-008, US3 acceptance 1)', () => {
  it('the very first render is already offline: the loading state is never rendered, not even once', async () => {
    NetworkMonitor.online = false;
    activityIndicatorRenders.mockClear();
    // The loading row is the only place the sheet draws an ActivityIndicator while offline.
    const tree = await render();
    expect(has(tree, 'audience-offline-note')).toBe(true);
    expect(activityIndicatorRenders).not.toHaveBeenCalled();
  });

  it('disables Specific people with one line, reads no groups, and the four still work', async () => {
    NetworkMonitor.online = false;
    const tree = await render();

    expect(listGroups).not.toHaveBeenCalled();
    expect(has(tree, 'audience-groups-failed')).toBe(false);
    expect(has(tree, 'audience-groups-loading')).toBe(false);
    expect(nodeAt(tree, 'audience-offline-note').props.children).toBe(
      'Groups and specific people need a connection.',
    );
    const people = nodeAt(tree, 'audience-specific-people');
    expect(people.props.disabled).toBe(true);
    expect(people.props.accessibilityState.disabled).toBe(true);

    await tap(tree, 'audience-option-friends');
    expect(onChoose).toHaveBeenCalledWith('friends');
  });

  it('groups already read are disabled when the connection drops, and tapping one does nothing', async () => {
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Cousins', memberCount: 3 }]);
    const tree = await render();
    expect(nodeAt(tree, 'audience-group-g1').props.disabled).toBe(false);

    await act(async () => {
      NetworkMonitor.setOnline(false);
    });
    const row = nodeAt(tree, 'audience-group-g1');
    expect(row.props.disabled).toBe(true);
    expect(row.props.accessibilityState.disabled).toBe(true);
    expect(has(tree, 'audience-offline-note')).toBe(true);
    await act(async () => {
      row.props.onPress();
    });
    expect(groupPeople).not.toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('when the connection returns the groups are read and the rows become available', async () => {
    NetworkMonitor.online = false;
    const tree = await render();
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Cousins', memberCount: 3 }]);

    await act(async () => {
      NetworkMonitor.setOnline(true);
    });
    expect(listGroups).toHaveBeenCalledTimes(1);
    expect(nodeAt(tree, 'audience-group-g1').props.disabled).toBe(false);
    expect(nodeAt(tree, 'audience-specific-people').props.disabled).toBe(false);
    expect(has(tree, 'audience-offline-note')).toBe(false);
  });
});

describe('SaveAudienceSheet: Android back from the chooser (058 controller ruling)', () => {
  it('with people ticked, back returns to the list and calls neither onChoose nor onDismiss', async () => {
    connections.mockResolvedValue([
      { userId: 'u-lina', name: 'Lina' },
      { userId: 'u-sami', name: 'Sami' },
    ]);
    const tree = await render();
    await tap(tree, 'audience-specific-people');
    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-row-u-sami');

    await act(async () => {
      nodeAt(tree, 'audience-sheet-modal').props.onRequestClose();
    });

    expect(has(tree, 'people-chooser')).toBe(false);
    expect(has(tree, 'audience-option-family')).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('returns to the list and saves nothing; on the list it still dismisses', async () => {
    connections.mockResolvedValue([{ userId: 'u-lina', name: 'Lina' }]);
    const tree = await render();
    await tap(tree, 'audience-specific-people');
    expect(has(tree, 'people-chooser')).toBe(true);

    await act(async () => {
      nodeAt(tree, 'audience-sheet-modal').props.onRequestClose();
    });
    expect(has(tree, 'people-chooser')).toBe(false);
    expect(has(tree, 'audience-option-family')).toBe(true);
    expect(onDismiss).not.toHaveBeenCalled();
    expect(onChoose).not.toHaveBeenCalled();

    await act(async () => {
      nodeAt(tree, 'audience-sheet-modal').props.onRequestClose();
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });
});


describe('SaveAudienceSheet: Close family and All family show who is included (065 US3)', () => {
  const person = (userId, displayName) => (displayName ? { userId, displayName } : { userId });
  const CLOSE = [person('u1', 'Omar'), person('u2', 'Huda'), person('u3', 'Sami'), person('u4', 'Maya'), person('u5', 'Adam')];
  const ALL = [...CLOSE, person('u6', 'Aunt Lina'), person('u7', 'Cousin Zed')];
  const NOT_SET = [{ userId: 'u8', name: 'Noor Hadi' }];
  const preview = (over = {}) => ({ close: CLOSE, all: ALL, notSet: [], ...over });

  it('asks for the preview with the signed-in token, once per opening', async () => {
    previewFamily.mockResolvedValue(preview());
    await render();
    expect(previewFamily).toHaveBeenCalledTimes(1);
    expect(previewFamily).toHaveBeenCalledWith('token-1');
  });

  it('shows each family choice its own count and names (5 close, 7 in all)', async () => {
    previewFamily.mockResolvedValue(preview());
    const tree = await render();

    const close = textIn(nodeAt(tree, 'audience-option-immediate_family'));
    expect(close).toContain('5 people');
    ['Omar', 'Huda', 'Sami', 'Maya', 'Adam'].forEach((n) => expect(close).toContain(n));
    expect(close).not.toContain('Aunt Lina');

    const all = textIn(nodeAt(tree, 'audience-option-family'));
    expect(all).toContain('7 people');
    expect(all).toContain('Aunt Lina');
    expect(all).toContain('Cousin Zed');
  });

  it('names the people left out of Close family because no relationship is set, and still saves', async () => {
    previewFamily.mockResolvedValue(preview({ notSet: NOT_SET }));
    const tree = await render();

    const note = textIn(nodeAt(tree, 'audience-option-immediate_family-left-out'));
    expect(note).toContain('Noor Hadi');
    expect(note.toLowerCase()).toContain('relationship');

    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).toHaveBeenCalledWith({ audienceKind: 'immediate_family' });
  });

  it('says nothing about people left out when there are none', async () => {
    previewFamily.mockResolvedValue(preview());
    const tree = await render();
    expect(has(tree, 'audience-option-immediate_family-left-out')).toBe(false);
  });

  it('blocks Close family when it would reach nobody, says so, and saves nothing (FR-012)', async () => {
    previewFamily.mockResolvedValue(preview({ close: [], notSet: NOT_SET }));
    const tree = await render();

    expect(has(tree, 'audience-option-immediate_family-empty')).toBe(true);
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family-empty')).toLowerCase()).toContain('choose again');
    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).not.toHaveBeenCalled();

    // All family is not blocked by Close family's emptiness.
    expect(has(tree, 'audience-option-family-empty')).toBe(false);
    await tap(tree, 'audience-option-family');
    expect(onChoose).toHaveBeenCalledWith('family');
  });

  it('blocks All family when it would reach nobody', async () => {
    previewFamily.mockResolvedValue(preview({ close: [], all: [] }));
    const tree = await render();

    await tap(tree, 'audience-option-family');
    expect(onChoose).not.toHaveBeenCalled();
    expect(has(tree, 'audience-option-family-empty')).toBe(true);
  });

  it('invents no name for a person the Hub gave no name for, but still counts them', async () => {
    previewFamily.mockResolvedValue(preview({ close: [person('u1', 'Omar'), person('u2')], all: [person('u1', 'Omar'), person('u2')] }));
    const tree = await render();
    const close = textIn(nodeAt(tree, 'audience-option-immediate_family'));
    expect(close).toContain('2 people');
    expect(close).toContain('Omar');
    expect(close).not.toContain('u2');
  });

  it('offline: no preview is asked, no names and no counts are shown, and every family choice still saves', async () => {
    NetworkMonitor.online = false;
    previewFamily.mockResolvedValue(preview());
    const tree = await render();

    expect(previewFamily).not.toHaveBeenCalled();
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).not.toMatch(/people|person|Omar/);
    expect(has(tree, 'audience-option-immediate_family-empty')).toBe(false);

    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).toHaveBeenLastCalledWith({ audienceKind: 'immediate_family' });
    await tap(tree, 'audience-option-family');
    expect(onChoose).toHaveBeenLastCalledWith('family');
  });

  it('a failed preview is shown as nothing known (no names, no counts), never as empty, and saving works', async () => {
    previewFamily.mockRejectedValue(new Error('boom'));
    const tree = await render();

    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).not.toMatch(/people|person|Nobody/);
    expect(has(tree, 'audience-option-immediate_family-empty')).toBe(false);
    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).toHaveBeenCalledWith({ audienceKind: 'immediate_family' });
  });

  it('online, while the preview is still loading, a family tap saves nothing and says it is checking (FR-012)', async () => {
    previewFamily.mockReturnValue(new Promise(() => {}));
    const tree = await render();
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).not.toMatch(/people|person/);
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family-checking'))).toContain(FAMILY_LINES.checking);
    expect(textIn(nodeAt(tree, 'audience-option-family-checking'))).toContain(FAMILY_LINES.checking);
    await tap(tree, 'audience-option-immediate_family');
    await tap(tree, 'audience-option-family');
    expect(onChoose).not.toHaveBeenCalled();
    // A choice that is not a family one never waits for the preview.
    await tap(tree, 'audience-option-private');
    expect(onChoose).toHaveBeenCalledWith('private');
  });

  it('once a loading preview arrives with people, the family tap saves', async () => {
    let resolve;
    previewFamily.mockReturnValue(new Promise((r) => { resolve = r; }));
    const tree = await render();
    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).not.toHaveBeenCalled();
    await act(async () => { resolve(preview()); });
    expect(has(tree, 'audience-option-immediate_family-checking')).toBe(false);
    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).toHaveBeenCalledWith({ audienceKind: 'immediate_family' });
  });

  it('a loading preview that arrives empty blocks the family choice with the usual message', async () => {
    let resolve;
    previewFamily.mockReturnValue(new Promise((r) => { resolve = r; }));
    const tree = await render();
    await act(async () => { resolve(preview({ close: [] })); });
    await tap(tree, 'audience-option-immediate_family');
    expect(onChoose).not.toHaveBeenCalled();
    expect(has(tree, 'audience-option-immediate_family-empty')).toBe(true);
  });

  it('a failed preview is not "checking": it shows no checking line', async () => {
    previewFamily.mockRejectedValue(new Error('boom'));
    const tree = await render();
    expect(has(tree, 'audience-option-immediate_family-checking')).toBe(false);
  });

  it('an answer that arrives after the sheet closed is dropped, and a reopening reads afresh', async () => {
    let resolveFirst;
    previewFamily.mockReturnValueOnce(new Promise((r) => { resolveFirst = r; }));
    const tree = await render();
    await act(async () => { tree.update(<SaveAudienceSheet visible={false} onChoose={onChoose} onDismiss={onDismiss} />); });
    await act(async () => { resolveFirst(preview()); });
    previewFamily.mockResolvedValueOnce(preview({ close: [person('u9', 'Fresh')], all: [person('u9', 'Fresh')] }));
    await act(async () => { tree.update(<SaveAudienceSheet visible onChoose={onChoose} onDismiss={onDismiss} />); });
    expect(previewFamily).toHaveBeenCalledTimes(2);
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).toContain('Fresh');
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).not.toContain('Omar');
  });

  it('keeps every other choice (FR-008): Only me, Friends, Family & Friends, groups and Specific people', async () => {
    previewFamily.mockResolvedValue(preview());
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Cousins', memberCount: 3 }]);
    const tree = await render();
    ['private', 'friends', 'family_friends'].forEach((v) => expect(has(tree, `audience-option-${v}`)).toBe(true));
    expect(has(tree, 'audience-group-g1')).toBe(true);
    expect(has(tree, 'audience-specific-people')).toBe(true);
  });

  it('Cancel after the preview has loaded reports no choice, only a dismissal', async () => {
    previewFamily.mockResolvedValue(preview());
    const tree = await render();
    await tap(tree, 'audience-sheet-cancel-button');
    expect(onChoose).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('a null left-out list (links could not be read) shows no left-out line but keeps counts, names and the empty block', async () => {
    previewFamily.mockResolvedValue(preview({ notSet: null }));
    const tree = await render();
    expect(has(tree, 'audience-option-immediate_family-left-out')).toBe(false);
    expect(textIn(nodeAt(tree, 'audience-option-immediate_family'))).toContain('5 people');
    previewFamily.mockResolvedValue(preview({ close: [], notSet: null }));
    const tree2 = await render();
    expect(has(tree2, 'audience-option-immediate_family-empty')).toBe(true);
  });

  it('tapping a blocked choice does not cancel a group save already in flight', async () => {
    previewFamily.mockResolvedValue(preview({ close: [] }));
    listGroups.mockResolvedValue([{ id: 'g1', name: 'Cousins', memberCount: 2 }]);
    let resolveGroup;
    groupPeople.mockReturnValue(new Promise((r) => { resolveGroup = r; }));
    const tree = await render();
    await tap(tree, 'audience-group-g1');
    await tap(tree, 'audience-option-immediate_family'); // blocked
    await act(async () => { resolveGroup(['u1', 'u2']); });
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u1', 'u2'] });
  });
});

describe('SaveAudienceSheet: a confirmation in place of the choices (071 T006)', () => {
  const { View: RNView } = require('react-native');
  const slot = <RNView testID="the-confirmation" />;

  it('shows the confirmation instead of the choices, and every way out only dismisses', async () => {
    const tree = await render({ confirmation: slot });
    expect(has(tree, 'the-confirmation')).toBe(true);
    expect(has(tree, 'audience-option-private')).toBe(false);
    expect(has(tree, 'audience-sheet-cancel-button')).toBe(false);

    await tap(tree, 'audience-sheet-backdrop');
    const modal = tree.root.findAll((n) => n.props?.testID === 'audience-sheet-modal')[0];
    await act(async () => { modal.props.onRequestClose(); });
    expect(onDismiss).toHaveBeenCalledTimes(2);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('without it the choices show as before', async () => {
    const tree = await render();
    expect(has(tree, 'audience-option-private')).toBe(true);
  });
});

describe('SaveAudienceSheet: locked people (071 T012, FR-016)', () => {
  it('hands up a group\'s people with the locked ones merged in, without repeats', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockResolvedValue(['u-1', 'u-2']);
    const tree = await render({ lockedIds: ['u-2', 'u-yusuf'] });

    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-1', 'u-2', 'u-yusuf'] });
  });

  it('shows the locked person ticked in Specific people, unremovable, and hands them up', async () => {
    connections.mockResolvedValue(PEOPLE);
    const tree = await render({ lockedIds: ['u-omar'] });

    await openPeople(tree);
    const row = () => pressable(tree, 'people-row-u-omar');
    expect(row().props.accessibilityState.checked).toBe(true);
    await tap(tree, 'people-row-u-omar');
    expect(row().props.accessibilityState.checked).toBe(true);

    await tap(tree, 'people-row-u-lina');
    await tap(tree, 'people-save');
    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-lina', 'u-omar'] });
  });

  it('hands up a word choice as the word, locked or not (the screen keeps its locked person)', async () => {
    const tree = await render({ lockedIds: ['u-omar'] });

    await tap(tree, 'audience-option-friends');

    expect(onChoose).toHaveBeenCalledWith('friends');
  });

  it('without lockedIds a group and people hand up exactly what they did', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockResolvedValue(['u-1', 'u-2']);
    connections.mockResolvedValue(PEOPLE);
    const tree = await render();

    await tap(tree, 'audience-group-g-cousins');
    expect(onChoose).toHaveBeenLastCalledWith({ visibility: 'custom', sharedWith: ['u-1', 'u-2'] });

    await openPeople(tree);
    expect(pressable(tree, 'people-row-u-omar').props.accessibilityState.checked).toBe(false);
    await tap(tree, 'people-row-u-omar');
    await tap(tree, 'people-save');
    expect(onChoose).toHaveBeenLastCalledWith({ visibility: 'custom', sharedWith: ['u-omar'] });
  });
});

describe('SaveAudienceSheet: locked people, fix round 1 (071 T012)', () => {
  it('uses lockedIds set after the sheet mounted when a group is tapped', async () => {
    listGroups.mockResolvedValue(GROUPS);
    groupPeople.mockResolvedValue(['u-1']);
    const tree = await render();
    await act(async () => {
      tree.update(
        <SaveAudienceSheet visible onChoose={onChoose} onDismiss={onDismiss} lockedIds={['u-yusuf']} />,
      );
    });

    await tap(tree, 'audience-group-g-cousins');

    expect(onChoose).toHaveBeenCalledWith({ visibility: 'custom', sharedWith: ['u-1', 'u-yusuf'] });
  });

  it('still refuses a group that means nobody, even with a locked person', async () => {
    listGroups.mockResolvedValue([...GROUPS, { id: 'g-empty', name: 'Empty', memberCount: 0 }]);
    groupPeople.mockRejectedValue(Object.assign(new Error('none'), { code: 'nobody_in_group' }));
    const tree = await render({ lockedIds: ['u-yusuf'] });

    await tap(tree, 'audience-group-g-empty'); // memberCount 0: does nothing
    expect(groupPeople).not.toHaveBeenCalled();
    await tap(tree, 'audience-group-g-cousins'); // Hub says nobody
    expect(has(tree, 'audience-group-error')).toBe(true);
    expect(onChoose).not.toHaveBeenCalled();
  });
});

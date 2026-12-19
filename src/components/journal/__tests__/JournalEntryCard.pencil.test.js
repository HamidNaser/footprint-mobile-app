/**
 * 067 T034 (FR-001, FR-018, research R10) — the card's pencil, in place of the old "⋯".
 *
 * Today the header carries an unconditional `ellipsis-horizontal` button, wired to
 * `onMenuPress`: it renders on every card, own or not, and `JournalScreen.handleMenuPress` is
 * the thing that actually withholds the "Memory options" menu from somebody else's memory. That
 * is the offer being suppressed one layer too late — a stranger's card still shows a control
 * that does nothing when pressed, which is not the same as "no pencil elsewhere" (FR-001).
 *
 * The pencil replaces that: the card itself decides whether to draw anything there at all, from
 * the same two inputs it already reads for the share line and for Edit elsewhere in this
 * feature — `isOwnMemory(entry, currentUserId)` and `entry.readOnly` (research R10: "read-only
 * copies get neither"). One pencil for a memory the reader owns and can still write to; nothing
 * for anybody else's, and nothing for a read-only copy of the reader's own (the server copy
 * `JournalScreen`'s `openMemory` shows when there is no local row yet).
 *
 * `onMenuPress` and the "Memory options" Alert it drove are gone with it: tapping the pencil
 * reports straight up as `onEdit(entry)`, once — there is no menu in between, because the one
 * thing it ever offered (FR-018's Edit) is now the only thing the pencil does. `testID`,
 * `memory-edit-<id>`, follows this file's own convention for a per-memory control
 * (`memory-piece-<n>`, `memory-voice-player-<block>-<item>`) so a list of cards can find the one
 * it means (`JournalScreen.capture.test.js`, which drives this end to end through the real
 * screen).
 *
 * Whole-branch review fix (Important 2): the gate below was originally `isOwnEntry &&
 * entry.readOnly !== true` alone, so a screen that rendered this card over the reader's own
 * memories but never wired `onEdit` at all (`HomeScreen`, `PersonJournalScreen`,
 * `FamilySummaryScreen` all did) drew a pencil that quietly did nothing on tap — a dead control.
 * `typeof onEdit === 'function'` is now part of the gate itself, matching
 * `JournalEntryDetail`'s own `canEdit = isOwn && typeof onEdit === 'function'`, so "no handler
 * wired" reads the same as "no Edit here" rather than as a control nobody finished connecting.
 */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));

import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Sam' };

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: 'walked to the station' }],
  ...overrides,
});

const trees = [];

const render = async (entry, props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryCard
        entry={entry}
        user={user}
        currentUserId="u1"
        showEngagement={false}
        {...props}
      />,
    );
  });
  trees.push(tree);
  return tree;
};

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try {
      act(() => tree.unmount());
    } catch {
      /* already gone */
    }
  }
  jest.clearAllMocks();
});

/** Every icon name the card has drawn, anywhere in the tree. */
const icons = (tree) => tree.root.findAllByType(Ionicons).map((icon) => icon.props.name);

/** The pencil for `entry` — the one and only route into editing it now. */
const pencil = (tree, entry) => {
  const testID = `memory-edit-${entry.localId || entry.id}`;
  const matches = tree.root.findAll(
    (node) =>
      node.type === TouchableOpacity &&
      node.props?.testID === testID &&
      typeof node.props?.onPress === 'function',
  );
  return matches[matches.length - 1];
};

const tap = async (control) => {
  expect(control).toBeDefined();
  await act(async () => {
    control.props.onPress();
  });
};

// ---------------------------------------------------------------------------
// FR-001 — one pencil on an own, editable memory; none elsewhere
// ---------------------------------------------------------------------------

describe('the pencil shows on a memory the reader can edit today, and nowhere else (FR-001)', () => {
  it('shows one pencil on the reader’s own, editable memory', async () => {
    const entry = entryWith();
    const tree = await render(entry, { onEdit: jest.fn() });

    expect(pencil(tree, entry)).toBeDefined();
  });

  it('shows no pencil on someone else’s memory', async () => {
    // `onEdit` wired anyway, as the card must withhold the pencil itself rather than rely on a
    // caller that never passes the handler for somebody else's memory.
    const entry = entryWith({ userId: 'someone-else', authorId: 'someone-else' });
    const tree = await render(entry, { onEdit: jest.fn() });

    expect(pencil(tree, entry)).toBeUndefined();
  });

  it('shows no pencil on a read-only copy of the reader’s own memory', async () => {
    // The server's own copy, shown while there is no local row yet (`JournalScreen.openMemory`,
    // research R10: "read-only copies get neither"). Still the reader's memory by `userId` —
    // ownership alone is not enough to earn the pencil.
    const entry = entryWith({ readOnly: true });
    const tree = await render(entry, { onEdit: jest.fn() });

    expect(pencil(tree, entry)).toBeUndefined();
  });

  it('shows no pencil when nobody is signed in', async () => {
    // `isOwnMemory` is false for a falsy `currentUserId` by design — a card rendered without an
    // account cannot claim a memory belongs to it, so it must not offer to edit it either.
    const entry = entryWith();
    const tree = await render(entry, { currentUserId: undefined, onEdit: jest.fn() });

    expect(pencil(tree, entry)).toBeUndefined();
  });

  it('shows no pencil on someone else’s read-only memory either — both reasons at once', async () => {
    const entry = entryWith({ userId: 'someone-else', authorId: 'someone-else', readOnly: true });
    const tree = await render(entry, { onEdit: jest.fn() });

    expect(pencil(tree, entry)).toBeUndefined();
  });

  it('shows no pencil when the memory is own and editable but no onEdit is wired at all', async () => {
    // The exact shape of the whole-branch review's Important 2: `HomeScreen`,
    // `PersonJournalScreen` and `FamilySummaryScreen` all rendered this card over the reader's
    // own, writable memories without ever passing `onEdit` — the first two gate conditions held,
    // so the pencil drew anyway and `onEdit?.(entry)` quietly did nothing on tap. "No handler" is
    // now withheld the same way `JournalEntryDetail`'s `canEdit` withholds its own pencil.
    const entry = entryWith();
    const tree = await render(entry);

    expect(pencil(tree, entry)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The old "⋯" is gone, not merely hidden behind a refusal downstream
// ---------------------------------------------------------------------------

describe('the old "⋯" menu is gone (FR-001, research R10)', () => {
  it('draws no ellipsis-horizontal icon on the reader’s own memory', async () => {
    const tree = await render(entryWith(), { onEdit: jest.fn() });

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('draws no ellipsis-horizontal icon on someone else’s memory', async () => {
    const tree = await render(
      entryWith({ userId: 'someone-else', authorId: 'someone-else' }),
      { onEdit: jest.fn() },
    );

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('draws no ellipsis-horizontal icon on a read-only copy', async () => {
    const tree = await render(entryWith({ readOnly: true }), { onEdit: jest.fn() });

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('accepts no onMenuPress callback any more — nothing calls it', async () => {
    // Defence against the menu coming back under its old name: a prop that nothing in the card
    // reads is dead, not a second way to reach the same "Memory options" Alert.
    const onMenuPress = jest.fn();
    const onEdit = jest.fn();
    const entry = entryWith();
    const tree = await render(entry, { onMenuPress, onEdit });

    await tap(pencil(tree, entry));

    expect(onMenuPress).not.toHaveBeenCalled();
    expect(onEdit).toHaveBeenCalledWith(entry);
  });
});

// ---------------------------------------------------------------------------
// Tapping it — straight to onEdit(entry), nothing in between
// ---------------------------------------------------------------------------

describe('tapping the pencil reports onEdit(entry) directly — no menu in between (FR-018)', () => {
  it('calls onEdit with the whole entry, once', async () => {
    const onEdit = jest.fn();
    const entry = entryWith();
    const tree = await render(entry, { onEdit });

    await tap(pencil(tree, entry));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(entry);
  });

  it('draws no pencil at all when onEdit is not wired, rather than a dead control', async () => {
    // Superseded by the whole-branch review's Important 2: a tap with no `onEdit` used to be a
    // silent no-op (`onEdit?.(entry)`) on a pencil that still rendered. The gate itself now
    // withholds the pencil whenever `onEdit` is not a function, so there is nothing left to tap
    // — see "shows no pencil when the memory is own and editable but no onEdit is wired at all"
    // above for the same case asserted directly against the gate.
    const entry = entryWith();
    const tree = await render(entry);

    expect(pencil(tree, entry)).toBeUndefined();
  });
});

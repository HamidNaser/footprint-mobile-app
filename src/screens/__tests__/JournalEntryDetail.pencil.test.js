/**
 * 067 T034 (FR-001, FR-007, FR-018, research R10) — the detail view's pencil, in place of the
 * old "⋯" → "Entry Options" → Edit/Delete menu.
 *
 * Today `showMenu` offers **both** "Edit" and "Delete" unconditionally, whoever is looking: the
 * ellipsis button, the Alert and its two buttons are all drawn regardless of `isOwn`, and
 * `onEdit?.(entry)` / `onDelete?.(entry)` are simply no-ops when `JournalScreen` has left them
 * undefined (its own comment: "leaving both undefined is 'no Edit, no Delete'"). That is the
 * same gap FR-001 names on the card — a control that does nothing on a press is not the same as
 * no control at all — and research R10 says plainly: *"the detail view has Edit and Delete;
 * read-only copies get neither. The pencil replaces both, on the same screens and under the same
 * condition."*
 *
 * The replacement drawn here, mirroring the comment-row pattern this feature already built
 * (`EngagementSection`'s pencil + trash, FR-013/FR-014): a pencil (`onEdit`) and a trash
 * (`onDelete`) in the header, each shown only when the screen has **both** reasons to offer it —
 * `isOwn` (the ownership test every other entry point in this feature uses) and the handler
 * itself being wired (the signal `JournalScreen` already uses to mean "read-only copy"). Neither
 * shows for somebody else's memory, and neither shows for a read-only copy of the reader's own
 * — even though `isOwn` is true there, because nothing has been wired to act on it.
 *
 * The pencil opens the edit directly, with no menu in between — the one thing the old menu's
 * "Edit" ever did. The trash still asks first (FR-007): that confirmation is this file's own,
 * unchanged, and only its *gating* moves.
 *
 * `JournalEntryDetail.web.js` carries the identical "⋯ → window.prompt('edit / delete')"
 * pattern and the identical unconditional offer. It is **not** covered here — this task's brief
 * names only `JournalEntryCard.*.test.js` and `JournalScreen.capture.test.js`, and the web
 * variant is a separate, crude placeholder (`window.prompt`) rather than the product's real web
 * client (`foot-print-web`, a different repository). Left for whoever next touches that file:
 * fixing one surface and not its twin is exactly the drift `JournalEntryDetail.share.test.js`
 * exists to catch for the sharing rule, and the same risk applies here.
 */

jest.mock('expo-video', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    VideoView: (props) => React.createElement(View, props, props.children),
    useVideoPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() })),
  };
});

jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});

jest.mock('../../components/media/AudioPlayer', () => ({ AudioPlayer: () => null }));

import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryDetail } from '../JournalEntryDetail';

global.IS_REACT_ACT_ENVIRONMENT = true;

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'pending',
  createdAt: Date.now(),
  date: '2026-11-08',
  contentBlocks: [{ type: 'text', content: 'walked to the station' }],
  ...overrides,
});

const trees = [];

const render = async (entry, props = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <JournalEntryDetail entry={entry} user={{ id: 'u1', name: 'Sam' }} onBack={() => {}} {...props} />,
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

/** Every icon name the screen has drawn, anywhere in the tree. */
const icons = (tree) => tree.root.findAllByType(Ionicons).map((icon) => icon.props.name);

/** A header control carrying this testID, or `undefined` when the screen drew none. */
const controlWithTestID = (tree, testID) => {
  const matches = tree.root.findAll(
    (node) =>
      node.type === TouchableOpacity &&
      node.props?.testID === testID &&
      typeof node.props?.onPress === 'function',
  );
  return matches[matches.length - 1];
};

const pencil = (tree) => controlWithTestID(tree, 'entry-detail-edit');
const trash = (tree) => controlWithTestID(tree, 'entry-detail-delete');

const tap = async (control) => {
  expect(control).toBeDefined();
  await act(async () => {
    control.props.onPress();
  });
};

// ---------------------------------------------------------------------------
// FR-001 — the pencil (and the trash beside it) on an own, editable memory; neither elsewhere
// ---------------------------------------------------------------------------

describe('the detail view offers the pencil and the trash only on a memory the reader can edit today (FR-001, research R10)', () => {
  it('shows both on the reader’s own, editable memory', async () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const tree = await render(entryWith(), { isOwn: true, onEdit, onDelete });

    expect(pencil(tree)).toBeDefined();
    expect(trash(tree)).toBeDefined();
  });

  it('shows neither on somebody else’s memory', async () => {
    // `onEdit`/`onDelete` are wired anyway, as `JournalEntryDetail` never gates on `isOwn`
    // itself today — the gap this file exists to close. The component must withhold both
    // controls on its own, not rely on the caller never passing the handlers.
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const tree = await render(entryWith({ userId: 'someone-else' }), {
      isOwn: false,
      onEdit,
      onDelete,
    });

    expect(pencil(tree)).toBeUndefined();
    expect(trash(tree)).toBeUndefined();
  });

  it('shows neither on a read-only copy of the reader’s own memory', async () => {
    // `JournalScreen`'s `openMemory` route: `isOwn` is still true (it is the reader's memory by
    // `userId`), but the screen leaves `onEdit`/`onDelete` undefined for a server copy it holds
    // no local row for — "no Edit, no Delete" expressed by absent handlers, same as today.
    const tree = await render(entryWith(), { isOwn: true, onEdit: undefined, onDelete: undefined });

    expect(pencil(tree)).toBeUndefined();
    expect(trash(tree)).toBeUndefined();
  });

  it('shows neither when the memory is not the reader’s and no handler is wired either', async () => {
    const tree = await render(entryWith({ userId: 'someone-else' }), { isOwn: false });

    expect(pencil(tree)).toBeUndefined();
    expect(trash(tree)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The old "⋯" → "Entry Options" menu is gone, not merely withheld downstream
// ---------------------------------------------------------------------------

describe('the old "⋯" menu is gone from the detail view (FR-001, research R10)', () => {
  it('draws no ellipsis-horizontal icon on the reader’s own memory', async () => {
    const tree = await render(entryWith(), {
      isOwn: true,
      onEdit: jest.fn(),
      onDelete: jest.fn(),
    });

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('draws no ellipsis-horizontal icon on somebody else’s memory', async () => {
    const tree = await render(entryWith({ userId: 'someone-else' }), { isOwn: false });

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('draws no ellipsis-horizontal icon on a read-only copy', async () => {
    const tree = await render(entryWith(), { isOwn: true });

    expect(icons(tree)).not.toContain('ellipsis-horizontal');
  });

  it('never shows an "Entry Options" menu at all, even when the trash is pressed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const tree = await render(entryWith(), {
      isOwn: true,
      onEdit: jest.fn(),
      onDelete: jest.fn(),
    });

    await tap(trash(tree));

    expect(alert.mock.calls.some(([title]) => title === 'Entry Options')).toBe(false);
    alert.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// The pencil opens the edit directly, with no menu in between (FR-018)
// ---------------------------------------------------------------------------

describe('tapping the pencil reports onEdit(entry) directly (FR-018)', () => {
  it('calls onEdit with the whole entry, once, and shows no dialog first', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onEdit = jest.fn();
    const entry = entryWith();
    const tree = await render(entry, { isOwn: true, onEdit, onDelete: jest.fn() });

    await tap(pencil(tree));

    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(entry);
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// FR-007 — deleting a memory always asks first
// ---------------------------------------------------------------------------

describe('the trash still asks first before deleting (FR-007)', () => {
  it('asks before calling onDelete at all', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onDelete = jest.fn();
    const entry = entryWith();
    const tree = await render(entry, { isOwn: true, onEdit: jest.fn(), onDelete });

    await tap(trash(tree));

    expect(alert).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('deletes only once the person confirms the destructive option', async () => {
    const onDelete = jest.fn();
    const entry = entryWith();
    let confirm;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
      confirm = buttons.find((b) => b.style === 'destructive');
    });
    const tree = await render(entry, { isOwn: true, onEdit: jest.fn(), onDelete });

    await tap(trash(tree));
    await act(async () => {
      confirm.onPress();
    });

    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(entry);
    alert.mockRestore();
  });

  it('deletes nothing when the person backs out', async () => {
    const onDelete = jest.fn();
    let cancel;
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
      cancel = buttons.find((b) => b.style === 'cancel');
    });
    const tree = await render(entryWith(), { isOwn: true, onEdit: jest.fn(), onDelete });

    await tap(trash(tree));
    await act(async () => {
      cancel.onPress?.();
    });

    expect(onDelete).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

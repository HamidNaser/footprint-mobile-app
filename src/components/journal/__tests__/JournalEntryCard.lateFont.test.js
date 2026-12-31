/**
 * A font that finishes loading AFTER the first render actually changes what is drawn (073, final
 * review I2).
 *
 * `fonts.js` registers Caveat and Playfair Display with `expo-font` at app start, fire and
 * forget, and `isFontAvailable` reports "not yet" until each resolves -- which is right, and is
 * what FR-011's Default fallback is for. What was missing is the other half: nothing re-rendered
 * when "not yet" became "yes". A card that drew while Caveat was still loading asked once, got
 * `false`, drew the Default family, and had no reason to ask again -- so Handwriting could stay
 * Default for the rest of the session.
 *
 * It is masked most of the time, because the Hub round trip that brings the account's look is
 * slower than reading a font file off the device, so the look's own re-render picks the font up.
 * Offline it is not masked at all: the look resolves out of AsyncStorage in milliseconds, very
 * likely before `Font.loadAsync` has registered anything.
 *
 * So this file uses the **real** `theme/fonts` over a controllable `expo-font`, renders a card
 * with the font still loading, and resolves the load with the card already mounted. The question
 * it asks is the only one that matters: what family is the entry's text drawn in afterwards?
 * `fonts.test.js` covers the notification itself; this covers a card hearing it.
 */
jest.setTimeout(30000);
jest.mock('../../../api/MediaApi', () => ({ MediaApi: { retry: jest.fn() } }));
jest.mock('../../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../EngagementSection', () => ({ EngagementSection: () => null }));
jest.mock('../../media/AudioPlayer', () => ({ AudioPlayer: () => null }));

jest.mock('../../../services/LookService', () => {
  const svc = { getCachedLookSync: jest.fn(), addListener: jest.fn(() => () => {}) };
  return { LookService: svc, default: svc };
});

/**
 * `Font.loadAsync`, held open until the test says so -- the window the bug lives in. One promise
 * per font (`loadJournalFonts` calls it once for Caveat and once for Playfair Display), so both
 * have to be settled or `loadJournalFonts`'s own `Promise.all` never resolves.
 *
 * `isLoaded` is stubbed too, and is nothing to do with this feature: `@expo/vector-icons` calls
 * it while rendering the card's own Ionicons.
 */
const pendingFontLoads = [];
jest.mock('expo-font', () => ({
  isLoaded: jest.fn(() => true),
  loadAsync: jest.fn(() => new Promise((resolve, reject) => {
    pendingFontLoads.push({ resolve, reject });
  })),
}));

const releaseFontLoads = () => pendingFontLoads.splice(0).forEach(({ resolve }) => resolve());
const failFontLoads = () => pendingFontLoads.splice(0)
  .forEach(({ reject }) => reject(new Error('simulated font load failure')));

import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';
import { LookProvider } from '../../../theme/LookProvider';
import { LookService } from '../../../services/LookService';
import { loadJournalFonts } from '../../../theme/fonts';
import { JOURNAL_FONT_FAMILIES } from '../../../theme/journalLook';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Mira Sample' };
const CONTENT = 'Picnic at the lake. Yusuf brought the good bread.';

const entry = {
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: CONTENT }],
};

const HANDWRITING = Object.freeze({
  journalType: 'classic',
  backgroundId: 'classic-2',
  font: 'handwriting',
  textSize: 'medium',
  textColour: null,
});

function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.children);
}

function findTextNode(tree, needle) {
  let found = null;
  const walk = (node) => {
    if (node == null || typeof node === 'string' || found) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'Text' && textOf(node.children).includes(needle)) { found = node; return; }
    (node.children || []).forEach(walk);
  };
  walk(tree.toJSON());
  return found;
}

const entryFontFamily = (tree) =>
  StyleSheet.flatten(findTextNode(tree, CONTENT)?.props?.style)?.fontFamily;

const trees = [];

const render = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook="white">
        <JournalEntryCard entry={entry} user={user} currentUserId="u1" showEngagement={false} />
      </LookProvider>,
    );
  });
  trees.push(tree);
  return tree;
};

beforeEach(() => {
  LookService.getCachedLookSync.mockReturnValue(HANDWRITING);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  while (trees.length) {
    const tree = trees.pop();
    try { act(() => tree.unmount()); } catch { /* already gone */ }
  }
  jest.restoreAllMocks();
});

/**
 * ⚠ These three run in order on purpose, and share one `theme/fonts` module.
 *
 * That module's load state only ever moves forward -- "not yet" to loaded, exactly as it does in
 * the real app, where it is a singleton behind a fire-and-forget call at start-up -- and
 * resetting it between tests would mean re-requiring the card and everything it imports. So the
 * failure case goes first, while nothing has loaded yet, and the two successful loads follow.
 */
describe('a font that loads after the card has already drawn (I2)', () => {
  it('stays on Default when the font load fails, and does not throw', async () => {
    const loading = loadJournalFonts();
    const tree = await render();

    await act(async () => {
      failFontLoads();
      await loading;
    });

    expect(entryFontFamily(tree)).toBe(JOURNAL_FONT_FAMILIES.default);
  });

  it('redraws the entry text in the real family instead of staying on Default', async () => {
    // App start: the load is in flight and will not finish before the card renders.
    const loading = loadJournalFonts();

    const tree = await render();
    // Honest and correct so far: the family is not registered, so the card must not claim it.
    expect(entryFontFamily(tree)).toBe(JOURNAL_FONT_FAMILIES.default);

    // ...and now Caveat finishes, with the card already on screen and nothing else changing --
    // no new look, no new entry, no re-mount.
    await act(async () => {
      releaseFontLoads();
      await loading;
    });

    expect(entryFontFamily(tree)).toBe(JOURNAL_FONT_FAMILIES.handwriting);
  });

  it('a card mounted after the font has loaded draws it straight away', async () => {
    const loading = loadJournalFonts();
    await act(async () => {
      releaseFontLoads();
      await loading;
    });

    const tree = await render();

    expect(entryFontFamily(tree)).toBe(JOURNAL_FONT_FAMILIES.handwriting);
  });
});

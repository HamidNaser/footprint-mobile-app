/**
 * 073 T009: the entry's text content uses the account's look -- font, size and colour (FR-006,
 * US2 acceptance scenario 1) -- read from `LookService`'s cache and turned into a style by
 * `journalLook.js`'s `getJournalTextStyle` (T008), with `fonts.js`'s `isFontAvailable` (T011)
 * deciding whether Handwriting/Elegant can actually be drawn yet.
 *
 * This file does not re-derive `getJournalTextStyle`'s own maths (covered by
 * `theme/__tests__/journalLook.test.js`) or `fonts.js`'s own loading state (covered by
 * `theme/__tests__/fonts.test.js`). It checks the one thing that belongs to this file: that the
 * card reads the cached look, calls through to `getJournalTextStyle` with the right theme/palette
 * and `fontAvailable`, and applies the result to the entry's text ONLY -- never to the card's own
 * background, border or layout (FR-012).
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
  // `addListener` (T010 fix round 1): `useAccountLook` subscribes to it on mount. A no-op
  // unsubscribe is enough here -- this file is about the cached value turning into a style, not
  // about a fetch resolving after mount (that is `useAccountLook.test.js`'s own file).
  const svc = { getCachedLookSync: jest.fn(), addListener: jest.fn(() => () => {}) };
  return { LookService: svc, default: svc };
});
// `useFontsReady` (final review, I2) re-renders the card when a font finishes loading. Inert
// here -- this file is about the cached look turning into a style, not about load timing, which
// `JournalEntryCard.lateFont.test.js` covers against the real module.
jest.mock('../../../theme/fonts', () => ({
  isFontAvailable: jest.fn(() => true),
  useFontsReady: () => 0,
}));

import React from 'react';
import { StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { JournalEntryCard } from '../JournalEntryCard';
import { LookProvider } from '../../../theme/LookProvider';
import { palettes } from '../../../theme/palettes';
import { getJournalTextStyle } from '../../../theme/journalLook';
import { LookService } from '../../../services/LookService';
import { isFontAvailable } from '../../../theme/fonts';

global.IS_REACT_ACT_ENVIRONMENT = true;

const user = { id: 'u1', name: 'Mira Sample' };
const CONTENT = 'Picnic at the lake, final final';

const entryWith = (overrides = {}) => ({
  localId: 'local-1',
  id: 'local-1',
  userId: 'u1',
  visibility: 'family',
  syncStatus: 'synced',
  createdAt: Date.now(),
  contentBlocks: [{ type: 'text', content: CONTENT }],
  ...overrides,
});

/** The never-chosen look: every field `null`, same shape as `LookService.DEFAULT_LOOK`. */
const NEVER_CHOSEN = Object.freeze({
  journalType: null,
  backgroundId: null,
  font: null,
  textSize: null,
  textColour: null,
});

const trees = [];

const render = async (entry, { theme = 'white', ...props } = {}) => {
  let tree;
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={theme}>
        <JournalEntryCard
          entry={entry}
          user={user}
          currentUserId="u1"
          showEngagement={false}
          {...props}
        />
      </LookProvider>,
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
  LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN);
  isFontAvailable.mockImplementation(() => true);
});

beforeEach(() => {
  LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN);
  isFontAvailable.mockImplementation(() => true);
});

/** Every string a JSON-tree node renders, concatenated -- deep enough to read a Text's words. */
function textOf(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(textOf).join('');
  return textOf(node.children);
}

/** The host `Text` node that renders `needle`, searching the whole rendered tree. */
function findTextNode(tree, needle) {
  let found = null;
  const walk = (node) => {
    if (node == null || typeof node === 'string' || found) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node.type === 'Text' && textOf(node.children).includes(needle)) {
      found = node;
      return;
    }
    (node.children || []).forEach(walk);
  };
  walk(tree.toJSON());
  return found;
}

const entryTextStyle = (tree) => StyleSheet.flatten(findTextNode(tree, CONTENT)?.props?.style);
const authorNameStyle = (tree) => StyleSheet.flatten(findTextNode(tree, user.name)?.props?.style);
const cardStyle = (tree) => StyleSheet.flatten(tree.toJSON().props.style);

// ---------------------------------------------------------------------------------------
// Each font/size/colour combination (US2 acceptance scenario 1, FR-006)
// ---------------------------------------------------------------------------------------

describe('073 T009: entry text uses the account font, size and colour (FR-006)', () => {
  it.each(['default', 'serif', 'monospace', 'handwriting', 'elegant', 'bookserif'])(
    'applies the %s font to the entry text',
    async (font) => {
      const look = { ...NEVER_CHOSEN, font, textSize: 'medium' };
      LookService.getCachedLookSync.mockReturnValue(look);
      const tree = await render(entryWith(), { theme: 'white' });

      const expected = getJournalTextStyle(look, 'white', palettes.white, { fontAvailable: isFontAvailable });
      const style = entryTextStyle(tree);

      expect(style.fontFamily).toBe(expected.fontFamily);
      expect(style.fontSize).toBe(expected.fontSize);
      expect(style.lineHeight).toBe(expected.lineHeight);
    },
  );

  it.each(['small', 'medium', 'large'])('applies the %s size to the entry text', async (textSize) => {
    const look = { ...NEVER_CHOSEN, font: 'default', textSize };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render(entryWith(), { theme: 'white' });

    const expected = getJournalTextStyle(look, 'white', palettes.white, { fontAvailable: isFontAvailable });
    const style = entryTextStyle(tree);

    expect(style.fontSize).toBe(expected.fontSize);
    expect(style.lineHeight).toBe(expected.lineHeight);
  });

  it.each(['#ff0000', '#1a365d', null])('applies the saved colour %s on White', async (textColour) => {
    const look = { ...NEVER_CHOSEN, font: 'default', textSize: 'medium', textColour };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render(entryWith(), { theme: 'white' });

    const expected = getJournalTextStyle(look, 'white', palettes.white, { fontAvailable: isFontAvailable });
    const style = entryTextStyle(tree);

    expect(style.color).toBe(expected.color);
  });

  it('108: Book serif draws SourceSerif4 once loaded, and Default before', async () => {
    const look = { ...NEVER_CHOSEN, font: 'bookserif', textSize: 'medium' };
    LookService.getCachedLookSync.mockReturnValue(look);
    let tree = await render(entryWith(), { theme: 'white' });
    expect(entryTextStyle(tree).fontFamily).toBe('SourceSerif4');

    isFontAvailable.mockImplementation((id) => id !== 'bookserif');
    tree = await render(entryWith(), { theme: 'white' });
    expect(entryTextStyle(tree).fontFamily).toBeUndefined();
  });

  it('falls back to the Default family when fonts.js says the font has not loaded (T011 integration)', async () => {
    isFontAvailable.mockImplementation((id) => id !== 'handwriting');
    const look = { ...NEVER_CHOSEN, font: 'handwriting', textSize: 'medium' };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render(entryWith(), { theme: 'white' });

    const style = entryTextStyle(tree);
    const defaultStyle = getJournalTextStyle(
      { ...NEVER_CHOSEN, font: 'default', textSize: 'medium' },
      'white',
      palettes.white,
    );

    // Not Handwriting's 1.25x scale -- the unloaded font must not be drawn, named or scaled.
    expect(style.fontFamily).toBe(defaultStyle.fontFamily);
    expect(style.fontSize).toBe(defaultStyle.fontSize);
  });

  it('applies the look to the entry text only, never to the author name', async () => {
    const look = { ...NEVER_CHOSEN, font: 'handwriting', textSize: 'large', textColour: '#ff00ff' };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render(entryWith(), { theme: 'white' });

    const nameStyle = authorNameStyle(tree);
    expect(nameStyle.color).toBe(palettes.white.textStrong);
    expect(nameStyle.fontFamily).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------
// Dark theme lightens a saved colour -- integration with T008, not re-testing its own maths
// ---------------------------------------------------------------------------------------

describe('Dark theme lightens a saved colour (integration with T008)', () => {
  it('calls through to getJournalTextStyle for Dark and draws its answer, not the raw saved value', async () => {
    const look = { ...NEVER_CHOSEN, font: 'default', textSize: 'medium', textColour: '#1a365d' };
    LookService.getCachedLookSync.mockReturnValue(look);
    const tree = await render(entryWith(), { theme: 'dark' });

    const expected = getJournalTextStyle(look, 'dark', palettes.dark, { fontAvailable: isFontAvailable });
    const style = entryTextStyle(tree);

    expect(style.color).toBe(expected.color);
    expect(style.color).not.toBe('#1a365d');
  });
});

// ---------------------------------------------------------------------------------------
// No look yet -- today's appearance, unchanged
// ---------------------------------------------------------------------------------------

describe('no look yet falls back to today’s appearance', () => {
  it('matches today’s size and colour on White when nothing has ever been cached', async () => {
    LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN);
    const tree = await render(entryWith(), { theme: 'white' });

    const style = entryTextStyle(tree);
    expect(style.fontSize).toBe(15);
    expect(style.lineHeight).toBe(22);
    expect(style.color).toBe(palettes.white.textLabel);
    expect(style.fontFamily).toBeUndefined();
  });

  it('matches today’s colour on Dark when nothing has ever been cached', async () => {
    LookService.getCachedLookSync.mockReturnValue(NEVER_CHOSEN);
    const tree = await render(entryWith(), { theme: 'dark' });

    const style = entryTextStyle(tree);
    expect(style.color).toBe(palettes.dark.textLabel);
  });
});

// ---------------------------------------------------------------------------------------
// 073 T014 regression: an EXISTING account -- journalType/backgroundId were already saved
// through routes that predate this feature (FR-016, SC-004), so font/textSize/textColour have
// never been set and are `null` -- distinct from `NEVER_CHOSEN` above, where journalType and
// backgroundId are ALSO null (an account that has never opened the Journal at all). This is the
// shape of every real account today, and nothing about journalType/backgroundId being present
// may change the entry text: `getJournalTextStyle` does not take either field as an argument, so
// this pins that fact at the integration level, not just in `journalLook.test.js`'s own units.
// ---------------------------------------------------------------------------------------

describe('an existing account with a saved type/background but no look ever chosen (FR-016)', () => {
  const PRE_FEATURE_ACCOUNT = Object.freeze({
    journalType: 'classic',
    backgroundId: 'classic-7',
    font: null,
    textSize: null,
    textColour: null,
  });

  it('renders the entry text exactly as the never-chosen-anything baseline, on White', async () => {
    LookService.getCachedLookSync.mockReturnValue(PRE_FEATURE_ACCOUNT);
    const tree = await render(entryWith(), { theme: 'white' });

    const style = entryTextStyle(tree);
    expect(style.fontSize).toBe(15);
    expect(style.lineHeight).toBe(22);
    expect(style.color).toBe(palettes.white.textLabel);
    expect(style.fontFamily).toBeUndefined();
  });

  it('renders the entry text exactly as the never-chosen-anything baseline, on Dark', async () => {
    LookService.getCachedLookSync.mockReturnValue(PRE_FEATURE_ACCOUNT);
    const tree = await render(entryWith(), { theme: 'dark' });

    const style = entryTextStyle(tree);
    expect(style.color).toBe(palettes.dark.textLabel);
    expect(style.fontFamily).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------
// The card's own container -- background, border, layout -- stays exactly as it is today
// (FR-012). A regression test: this must still pass with the loudest possible look applied.
// ---------------------------------------------------------------------------------------

describe("the card's own container is unchanged by any look (FR-012)", () => {
  it('draws the card exactly as today on White, whatever the saved look', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      ...NEVER_CHOSEN, font: 'handwriting', textSize: 'large', textColour: '#ff00ff',
    });
    const tree = await render(entryWith(), { theme: 'white' });

    expect(cardStyle(tree)).toEqual({
      backgroundColor: palettes.white.surface,
      marginHorizontal: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palettes.white.lineGrey,
    });
  });

  it('draws the card exactly as today on Dark, whatever the saved look', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      ...NEVER_CHOSEN, font: 'elegant', textSize: 'small', textColour: '#1a365d',
    });
    const tree = await render(entryWith(), { theme: 'dark' });

    expect(cardStyle(tree)).toEqual({
      backgroundColor: palettes.dark.surface,
      marginHorizontal: 0,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: palettes.dark.lineGrey,
    });
  });
});

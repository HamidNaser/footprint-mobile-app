/**
 * 073 T013 -- the "Journal look" screen (FR-009, FR-010, FR-013, FR-014; US3 scenarios 2-7).
 *
 * One full screen (never a popup) with a live preview, Journal type, Background, Font, Text size
 * and Text colour, and Cancel and Save at the bottom. What this file holds to:
 *
 *  - it opens showing the account's saved choices, ticked, with a preview drawn in them;
 *  - changing a choice changes the preview at once and saves nothing (US3 s3);
 *  - Save sends all five fields through `LookService.saveLook`, and a custom colour from the web
 *    that the phone's six swatches do not offer goes back unchanged when only the font was
 *    changed (FR-014, US3 s4);
 *  - Cancel and the back arrow save nothing (US3 s5);
 *  - on Dark the screen says the colour is lightened and that Black means automatic (US3 s6);
 *  - with no connection Save says so and no call is made at all (FR-013, US3 s7);
 *  - a 400 from the server is shown, not crashed on, and nothing is changed.
 *
 * Mocking follows `JournalScreen.background.test.js`: a small working `LookService` fake with
 * real `addListener`/notify semantics, the two background list routes stubbed so no case touches
 * a real token, and `theme/fonts` stubbed (as `JournalEntryCard.look.test.js` does) so a test
 * never depends on `expo-font` having loaded a file.
 */

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn().mockResolvedValue(null),
    setItem: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../services/LookService', () => {
  let listeners = [];
  const LookService = {
    getCachedLookSync: jest.fn(),
    // `hasLook()` is "a real answer has landed", which is exactly `_memoryCache !== null` in the
    // real service. Defaults to true here (a warmed cache); the cold-start cases below drive it
    // deliberately, and the fake keeps it consistent with `getCachedLookSync` on purpose.
    hasLook: jest.fn(() => true),
    getLook: jest.fn(async () => LookService.getCachedLookSync()),
    // Final review, I1: the read the screen actually makes, which says whether the answer came
    // from the server on this call. The default here keeps the pre-existing cases below working
    // unchanged -- they drive `hasLook()`, and for them "a real answer landed" and "the server
    // answered" are the same thing. The two cases where they come apart (a failed GET falling
    // back on a stale cache) drive this mock directly.
    getLookWithSource: jest.fn(async () => ({
      look: await LookService.getLook(),
      fromServer: LookService.hasLook(),
    })),
    saveLook: jest.fn(async (look) => look),
    addListener: jest.fn((callback) => {
      listeners.push(callback);
      return () => { listeners = listeners.filter((l) => l !== callback); };
    }),
    __resetListeners: () => { listeners = []; },
  };
  return { __esModule: true, LookService, default: LookService };
});

jest.mock('../../api/JournalBackgroundsApi', () => ({
  listUploadedBackgrounds: jest.fn(async () => []),
  listKeptJournalDesigns: jest.fn(async () => []),
}));

jest.mock('../../sync/NetworkMonitor', () => ({
  NetworkMonitor: { isOffline: jest.fn(() => false), isOnline: jest.fn(() => true) },
}));

jest.mock('../../context/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({ user: { id: 'user-1', displayName: 'Mira Sample' }, isAuthenticated: true }),
}));

// Elegant is deliberately "not loaded yet", so the Font picker's own Elegant option has to draw
// in the Default family rather than in a family the platform does not have (FR-011, US4 s3).
jest.mock('../../theme/fonts', () => {
  const { JOURNAL_FONT_FAMILIES } = jest.requireActual('../../theme/journalLook');
  return {
    __esModule: true,
    isFontAvailable: jest.fn((id) => id !== 'elegant'
      && Object.prototype.hasOwnProperty.call(JOURNAL_FONT_FAMILIES, id)),
    fontFamilyFor: jest.fn((id) => (id === 'elegant' || !Object.prototype.hasOwnProperty.call(JOURNAL_FONT_FAMILIES, id)
      ? JOURNAL_FONT_FAMILIES.default
      : JOURNAL_FONT_FAMILIES[id])),
    // Final review, I2: the screen re-renders when a font finishes loading. Inert here -- the
    // load state in this file is fixed on purpose (Elegant never arrives), and a font landing
    // late is covered against the real module in `JournalEntryCard.lateFont.test.js`.
    useFontsReady: () => 0,
  };
});

import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';

import JournalLookScreen from '../JournalLookScreen';
import { LookService } from '../../services/LookService';
import { NetworkMonitor } from '../../sync/NetworkMonitor';
import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../api/JournalBackgroundsApi';
import { LookProvider } from '../../theme/LookProvider';
import { palettes } from '../../theme/palettes';
import { JOURNAL_FONT_FAMILIES, TEXT_COLOUR_SWATCHES, lightenForContrast } from '../../theme/journalLook';

const SAVED = Object.freeze({
  journalType: 'classic',
  backgroundId: 'classic-2',
  font: 'handwriting',
  textSize: 'large',
  textColour: null,
});

/** A colour from the web's own free picker: none of the six swatches is this (FR-014). */
const CUSTOM = '#7b2d8e';

let navigation;
let mounted = [];

async function render({ look = 'white' } = {}) {
  navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
  let tree;
  await act(async () => {
    tree = create(
      <LookProvider initialLook={look}>
        <JournalLookScreen navigation={navigation} />
      </LookProvider>,
    );
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  mounted.push(tree);
  return tree;
}

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const byId = (tree, id) => tree.root.findAllByProps({ testID: id })[0];
const allIds = (tree) => tree.root
  .findAll((n) => typeof n.props?.testID === 'string')
  .map((n) => n.props.testID);
const press = async (tree, id) => {
  await act(async () => {
    byId(tree, id).props.onPress();
  });
  await flush();
};
const allText = (node) => node
  .findAllByType(Text)
  .flatMap((t) => (Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children]))
  .filter((v) => typeof v === 'string')
  .join(' ');
/** The flattened style actually applied to the preview's entry text. */
const previewTextStyle = (tree) => {
  const style = byId(tree, 'journal-look-preview-text').props.style;
  return Object.assign({}, ...[].concat(style).filter(Boolean));
};
const selected = (tree, id) => !!byId(tree, id).props.accessibilityState?.selected;

beforeEach(() => {
  LookService.getCachedLookSync.mockReturnValue(SAVED);
  LookService.hasLook.mockReturnValue(true);
  LookService.getLook.mockImplementation(async () => LookService.getCachedLookSync());
  LookService.getLookWithSource.mockImplementation(async () => ({
    look: await LookService.getLook(),
    fromServer: LookService.hasLook(),
  }));
  LookService.saveLook.mockImplementation(async (look) => look);
  NetworkMonitor.isOffline.mockReturnValue(false);
  listUploadedBackgrounds.mockResolvedValue([]);
  listKeptJournalDesigns.mockResolvedValue([]);
});

afterEach(() => {
  while (mounted.length) {
    const tree = mounted.pop();
    try {
      act(() => { tree.unmount(); });
    } catch { /* already gone */ }
  }
  LookService.__resetListeners();
  jest.clearAllMocks();
});

describe('it opens showing the saved choices, ticked, with a preview (US3 scenario 2)', () => {
  it('ticks the saved type, background, font, size and colour', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: TEXT_COLOUR_SWATCHES[1].colour });
    const tree = await render();

    expect(selected(tree, 'journal-look-type-classic')).toBe(true);
    expect(selected(tree, 'journal-look-type-events')).toBe(false);
    expect(selected(tree, 'journal-look-background-classic-2')).toBe(true);
    expect(selected(tree, 'journal-look-font-handwriting')).toBe(true);
    expect(selected(tree, 'journal-look-size-large')).toBe(true);
    expect(selected(tree, 'journal-look-colour-navy')).toBe(true);
    expect(selected(tree, 'journal-look-colour-black')).toBe(false);
  });

  it('offers every section the design names: all five fonts and all three sizes and six colours', async () => {
    const tree = await render();
    const ids = allIds(tree);

    ['default', 'serif', 'monospace', 'handwriting', 'elegant']
      .forEach((font) => expect(ids).toContain(`journal-look-font-${font}`));
    ['small', 'medium', 'large']
      .forEach((size) => expect(ids).toContain(`journal-look-size-${size}`));
    TEXT_COLOUR_SWATCHES
      .forEach((s) => expect(ids).toContain(`journal-look-colour-${s.id}`));
    expect(TEXT_COLOUR_SWATCHES).toHaveLength(6);
    expect(ids).toContain('journal-look-type-events');
    expect(ids).toContain('journal-look-type-classic');
  });

  it('108: lists six fonts in order, Book serif last and labelled "Book serif"', async () => {
    const tree = await render();
    const fontIds = [...new Set(allIds(tree).filter((id) => id.startsWith('journal-look-font-')))];
    expect(fontIds).toEqual(
      ['default', 'serif', 'monospace', 'handwriting', 'elegant', 'bookserif']
        .map((font) => `journal-look-font-${font}`),
    );
    expect(allText(byId(tree, 'journal-look-font-bookserif'))).toContain('Book serif');
  });

  it('108: choosing Book serif saves font: bookserif', async () => {
    const tree = await render();
    await press(tree, 'journal-look-font-bookserif');
    await press(tree, 'journal-look-save');
    expect(LookService.saveLook).toHaveBeenCalledWith(
      expect.objectContaining({ font: 'bookserif' }),
    );
  });

  it('draws the preview in the saved choices, exactly as an entry would be drawn', async () => {
    const tree = await render();

    const style = previewTextStyle(tree);
    expect(style.fontFamily).toBe(JOURNAL_FONT_FAMILIES.handwriting);
    // Large (1.25) x Handwriting (1.25) of the entry card's own 15.
    expect(style.fontSize).toBeCloseTo(15 * 1.25 * 1.25, 5);
    // `null` colour is automatic: the phone's own entry-text colour on White.
    expect(style.color).toBe(palettes.white.textLabel);
    // The saved background's picture, resolved the same way the Journal screen resolves it.
    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toContain('/Fantasy-r4.png');
  });

  it('shows a custom colour from the web with none of the six ticked (FR-014, edge case)', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: CUSTOM });
    const tree = await render();

    TEXT_COLOUR_SWATCHES.forEach((s) => {
      expect(selected(tree, `journal-look-colour-${s.id}`)).toBe(false);
    });
    // And it really is the colour the preview is drawn in -- kept, not quietly dropped.
    expect(previewTextStyle(tree).color).toBe(CUSTOM);
  });

  it('falls back to a sensible choice when the account has never chosen anything', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
    });
    const tree = await render();

    expect(selected(tree, 'journal-look-type-events')).toBe(true);
    expect(selected(tree, 'journal-look-background-events-1')).toBe(true);
    expect(selected(tree, 'journal-look-font-default')).toBe(true);
    expect(selected(tree, 'journal-look-size-medium')).toBe(true);
    expect(selected(tree, 'journal-look-colour-black')).toBe(true);
  });

  it('reads a mismatched type/background pair exactly as the website reads it', async () => {
    // An `events` journal holding a `classic-` background. The web's own `resolveBackground`
    // (`JournalContext.jsx`, `origin/release/1.0`) honours the retired alias only when the
    // prefix matches the type and otherwise falls through to `builtIns[0].id` -- so the website
    // is already drawing events-1 (Blue Leaves) for this pair, NOT classic-2's picture. The
    // phone must show the same thing, and writing it back must change what neither client
    // draws. Keeping the position here (events-2, Fantasy) would have changed the website.
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, journalType: 'events' });
    const tree = await render();

    expect(selected(tree, 'journal-look-type-events')).toBe(true);
    expect(selected(tree, 'journal-look-background-events-1')).toBe(true);
    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toContain('/BlueLeaves-r3.png');
  });

  it('reads a dropped journal type the way the website does: its default type, first background', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, journalType: 'modern', backgroundId: 'modern-5' });
    const tree = await render();

    expect(selected(tree, 'journal-look-type-events')).toBe(true);
    expect(selected(tree, 'journal-look-background-events-1')).toBe(true);
  });

  it('keeps a retired position of its own type as the picture that replaced it', async () => {
    // classic-21 was dropped and the web aliases it to position 6 -- so the picker can tick it.
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, backgroundId: 'classic-21' });
    const tree = await render();

    expect(selected(tree, 'journal-look-background-classic-6')).toBe(true);
    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toContain('/Bee-r4.png');
  });

  it('leaves an upload alone when the saved type is one it does not offer', async () => {
    listUploadedBackgrounds.mockResolvedValue([{ id: 'bg-77', name: 'Our hallway', url: 'https://cdn/hallway.jpg' }]);
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, journalType: 'modern', backgroundId: 'bg-77' });
    const tree = await render();

    expect(selected(tree, 'journal-look-background-bg-77')).toBe(true);
  });

  it('adopts a look that only arrives once the fetch resolves', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
    });
    LookService.getLook.mockResolvedValue(SAVED);

    const tree = await render();

    expect(selected(tree, 'journal-look-font-handwriting')).toBe(true);
    expect(selected(tree, 'journal-look-size-large')).toBe(true);
  });
});

describe('changing a choice (US3 scenario 3)', () => {
  it('changes the preview at once and saves nothing', async () => {
    const tree = await render();
    expect(previewTextStyle(tree).fontFamily).toBe(JOURNAL_FONT_FAMILIES.handwriting);

    await press(tree, 'journal-look-font-serif');

    expect(previewTextStyle(tree).fontFamily).toBe(JOURNAL_FONT_FAMILIES.serif);
    expect(selected(tree, 'journal-look-font-serif')).toBe(true);
    expect(selected(tree, 'journal-look-font-handwriting')).toBe(false);
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('changes the size in the preview, and still saves nothing', async () => {
    const tree = await render();

    await press(tree, 'journal-look-size-small');

    // Small (0.875) x Handwriting (1.25).
    expect(previewTextStyle(tree).fontSize).toBeCloseTo(15 * 0.875 * 1.25, 5);
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('changes the colour in the preview, and still saves nothing', async () => {
    const tree = await render();

    await press(tree, 'journal-look-colour-maroon');

    expect(previewTextStyle(tree).color).toBe(TEXT_COLOUR_SWATCHES[3].colour);
    expect(selected(tree, 'journal-look-colour-maroon')).toBe(true);
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('changes the background picture in the preview, and still saves nothing', async () => {
    const tree = await render();

    await press(tree, 'journal-look-background-classic-5');

    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toContain('/Space-r3.png');
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('keeps the same picture when the journal type is switched, under the new type', async () => {
    const tree = await render();

    await press(tree, 'journal-look-type-events');

    expect(selected(tree, 'journal-look-background-events-2')).toBe(true);
    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toContain('/Fantasy-r4.png');
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });
});

describe('Save (US3 scenario 4, FR-010)', () => {
  it('sends all five fields, and goes back', async () => {
    const tree = await render();

    await press(tree, 'journal-look-font-monospace');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledTimes(1);
    expect(LookService.saveLook).toHaveBeenCalledWith({
      journalType: 'classic',
      backgroundId: 'classic-2',
      font: 'monospace',
      textSize: 'large',
      textColour: null,
    });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('sends a custom colour back unchanged when only the font was changed (FR-014)', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: CUSTOM });
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith(expect.objectContaining({
      font: 'serif',
      textColour: CUSTOM,
    }));
  });

  it('sends a colour the save route would refuse in the one spelling it accepts (fix round 1, I3)', async () => {
    // `#a3f` is a colour this module reads and draws perfectly well, and one the Hub refuses
    // (`^#[0-9A-Fa-f]{6}$`). Passed through, EVERY save from this screen -- font-only ones
    // included -- would 400 until the person picked a swatch and destroyed their colour.
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: '#a3f' });
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith(expect.objectContaining({
      textColour: '#aa33ff',
    }));
  });

  it('sends the Black swatch as null -- "automatic", the same as the web stores it', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: CUSTOM });
    const tree = await render();

    await press(tree, 'journal-look-colour-black');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith(expect.objectContaining({ textColour: null }));
  });

  // 073 T014 regression (FR-016, SC-004): an EXISTING account -- journalType/backgroundId were
  // already saved through routes that predate this feature, so font/textSize/textColour are
  // `null`, never a fresh account's `null`/`null` type/background (that is the "falls back to a
  // sensible choice" and "genuinely has nothing saved" cases above). Opening and saving without
  // touching anything must send the account's real type and background back exactly as they
  // were -- never the screen's own events/events-1 fallback -- while the three never-chosen
  // fields are resolved to the screen's ordinary defaults, same as any fresh account.
  it('round-trips an existing account\'s type/background unchanged when nothing is touched', async () => {
    LookService.getCachedLookSync.mockReturnValue({
      journalType: 'classic', backgroundId: 'classic-7', font: null, textSize: null, textColour: null,
    });
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith({
      journalType: 'classic',
      backgroundId: 'classic-7',
      font: 'default',
      textSize: 'medium',
      textColour: null,
    });
  });
});

// 073 T013 fix round 1, C1. This screen is the only place in the app that WRITES the look, and
// the route replaces all five fields -- so it must never save from a screen showing defaults it
// is not sure about. Two ways it could, both reachable:
//
//  - cold start. Nothing warms `LookService`'s cache except `JournalScreen`'s own fetch, and the
//    first tab is Home, mounted lazily -- so Home -> Settings -> Journal look opens this screen
//    on `DEFAULT_LOOK`, with its own GET still in flight.
//  - a failed read. `getLook()` never rejects; a server error resolves with `DEFAULT_LOOK` too,
//    which looks exactly like "never chosen".
//
// Every case below starts genuinely cold: `getCachedLookSync` is the default look and
// `hasLook()` is false, as the real service would have them.
describe('a cold start, with the fetch still in flight (fix round 1, C1)', () => {
  const NOTHING_CACHED = {
    journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
  };
  /** What Mira actually set on the web: a custom colour among four other real choices. */
  const ON_THE_ACCOUNT = {
    journalType: 'classic',
    backgroundId: 'classic-15',
    font: 'serif',
    textSize: 'medium',
    textColour: CUSTOM,
  };

  let resolveFetch;

  beforeEach(() => {
    LookService.getCachedLookSync.mockReturnValue(NOTHING_CACHED);
    LookService.hasLook.mockReturnValue(false);
    LookService.getLook.mockImplementation(() => new Promise((resolve) => { resolveFetch = resolve; }));
  });

  /** Mount without letting the in-flight fetch settle -- the window the bug lives in. */
  async function renderCold() {
    navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook="white">
          <JournalLookScreen navigation={navigation} />
        </LookProvider>,
      );
    });
    mounted.push(tree);
    return tree;
  }

  /** The account's look lands, as the real service would: cache warmed, then resolved. */
  async function landFetch(look = ON_THE_ACCOUNT) {
    LookService.hasLook.mockReturnValue(true);
    LookService.getCachedLookSync.mockReturnValue(look);
    await act(async () => { resolveFetch(look); });
    await flush();
  }

  it('a pick made before the fetch lands does not throw the rest of the look away', async () => {
    const tree = await renderCold();

    // Mira taps Large while the GET is still in the air.
    await press(tree, 'journal-look-size-large');
    await landFetch();
    await press(tree, 'journal-look-save');

    // Her pick stands, and every field she did NOT touch is the account's, not a default.
    expect(LookService.saveLook).toHaveBeenCalledWith({
      journalType: 'classic',
      backgroundId: 'classic-15',
      font: 'serif',
      textSize: 'large',
      textColour: CUSTOM,
    });
  });

  it('the pick is still the one showing after the fetch lands, not snapped back', async () => {
    const tree = await renderCold();

    await press(tree, 'journal-look-size-large');
    await landFetch();

    expect(selected(tree, 'journal-look-size-large')).toBe(true);
    expect(selected(tree, 'journal-look-size-medium')).toBe(false);
    // ...while the untouched font did take the account's value.
    expect(selected(tree, 'journal-look-font-serif')).toBe(true);
  });

  it('a chosen picture keeps its position under the journal type the fetch brings', async () => {
    const tree = await renderCold();

    // Picked under the default type (events) while cold; the account says classic.
    await press(tree, 'journal-look-background-events-3');
    await landFetch();

    expect(selected(tree, 'journal-look-type-classic')).toBe(true);
    expect(selected(tree, 'journal-look-background-classic-3')).toBe(true);
  });

  it('switching the journal type keeps both halves, so neither is overwritten by the fetch', async () => {
    const tree = await renderCold();

    await press(tree, 'journal-look-type-classic');
    await landFetch({ ...ON_THE_ACCOUNT, journalType: 'events', backgroundId: 'events-9' });

    expect(selected(tree, 'journal-look-type-classic')).toBe(true);
    expect(selected(tree, 'journal-look-background-classic-1')).toBe(true);
  });

  it('holds Save while the look is still being read, and makes no call', async () => {
    const tree = await renderCold();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('still reading');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});

describe('the look could not be read at all (fix round 1, C1)', () => {
  const NOTHING_CACHED = {
    journalType: null, backgroundId: null, font: null, textSize: null, textColour: null,
  };

  beforeEach(() => {
    // What `LookService` really does on a server error: resolve with DEFAULT_LOOK, cache empty.
    LookService.getCachedLookSync.mockReturnValue(NOTHING_CACHED);
    LookService.hasLook.mockReturnValue(false);
    LookService.getLook.mockResolvedValue(NOTHING_CACHED);
  });

  it('refuses to save over a look it never read, and says why', async () => {
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('could not read');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('refuses even after a pick -- a pick is not evidence of what the account holds', async () => {
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('tapping Save reads again, and once that works the next Save goes through', async () => {
    const tree = await render();

    await press(tree, 'journal-look-save');
    expect(LookService.saveLook).not.toHaveBeenCalled();

    // The retry succeeds.
    LookService.hasLook.mockReturnValue(true);
    LookService.getLook.mockResolvedValue(SAVED);
    await press(tree, 'journal-look-save');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith(expect.objectContaining({
      journalType: 'classic',
      backgroundId: 'classic-2',
      font: 'handwriting',
      textSize: 'large',
    }));
  });

  it('an account that genuinely has nothing saved is NOT treated as unreadable', async () => {
    // Same empty answer, but `hasLook()` says a real answer landed -- the whole point of the
    // flag. Saving the defaults over nothing loses nothing.
    LookService.hasLook.mockReturnValue(true);
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith({
      journalType: 'events',
      backgroundId: 'events-1',
      font: 'default',
      textSize: 'medium',
      textColour: null,
    });
  });
});

// Final review, I1. The same data loss as C1, reachable on a SINGLE account and with no second
// person involved at all. `hasLook()` answers "we hold *a* look", and a failed GET makes it true
// all by itself: `getLook()` falls back on `getCachedLook()`, and a hit there warms the cache. So
// a read FAILING was enough to make the screen certain -- and certainty is what releases Save,
// which replaces all five fields.
//
// Mira's morning: she sets navy on the web. Her phone's GET to /settings/appearance 500s while
// the phone is perfectly online. She opens Journal look, changes only her font, and taps Save.
// Before this, the navy went -- replaced by whatever happened to be cached last week.
describe('a read that only *looked* like an answer (fix: final review, I1)', () => {
  /** Last week's cached look -- real, persisted, and no longer what the account holds. */
  const STALE = Object.freeze({
    journalType: 'events',
    backgroundId: 'events-4',
    font: 'default',
    textSize: 'small',
    textColour: '#111111',
  });

  beforeEach(() => {
    // Exactly the state the real service is left in by a failed GET over a warm cache: the look
    // is there, `hasLook()` is true -- and none of it came from the server.
    LookService.getCachedLookSync.mockReturnValue(STALE);
    LookService.hasLook.mockReturnValue(true);
    LookService.getLook.mockResolvedValue(STALE);
    LookService.getLookWithSource.mockResolvedValue({ look: STALE, fromServer: false });
  });

  it('holds Save when the GET failed and a stale cache was used instead, however warm that cache is', async () => {
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('could not read');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('holds it after a pick, too -- changing only the font must not write the stale rest', async () => {
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('once a read really does come back from the server, Save goes through', async () => {
    const tree = await render();
    await press(tree, 'journal-look-save');
    expect(LookService.saveLook).not.toHaveBeenCalled();

    LookService.getLookWithSource.mockResolvedValue({ look: SAVED, fromServer: true });
    await press(tree, 'journal-look-save'); // the retry
    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).toHaveBeenCalledWith(expect.objectContaining({
      journalType: 'classic',
      backgroundId: 'classic-2',
      font: 'handwriting',
      textSize: 'large',
    }));
  });

  it('does not seed itself certain from a cache it did not read: Save is held until this mount\'s read lands', async () => {
    // A warm cache (`hasLook()` true, a full look to show) and a read still in flight. The
    // screen used to open in `readState: 'known'` on exactly this, so a Save in the first
    // moments wrote the cached look back without ever having asked the account.
    LookService.getCachedLookSync.mockReturnValue(SAVED);
    LookService.getLookWithSource.mockImplementation(() => new Promise(() => {}));

    navigation = { navigate: jest.fn(), goBack: jest.fn(), setParams: jest.fn() };
    let tree;
    await act(async () => {
      tree = create(
        <LookProvider initialLook="white">
          <JournalLookScreen navigation={navigation} />
        </LookProvider>,
      );
    });
    mounted.push(tree);

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('still reading');
  });
});

describe('Cancel and back (US3 scenario 5)', () => {
  it('Cancel saves nothing and goes back', async () => {
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-cancel');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('the back arrow saves nothing and goes back', async () => {
    const tree = await render();

    await press(tree, 'journal-look-size-small');
    await press(tree, 'journal-look-back');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(navigation.goBack).toHaveBeenCalled();
  });
});

describe('Dark (US3 scenario 6)', () => {
  it('says the colour is lightened so the text stays easy to read, and that Black means automatic', async () => {
    const tree = await render({ look: 'dark' });

    const note = allText(byId(tree, 'journal-look-dark-note'));
    expect(note).toContain('lightened so the text stays easy to read');
    expect(note.toLowerCase()).toContain('black');
    expect(note.toLowerCase()).toContain('automatic');
  });

  it('does not say it on White', async () => {
    const tree = await render({ look: 'white' });
    expect(byId(tree, 'journal-look-dark-note')).toBeUndefined();
  });

  it('draws the preview in the lightened colour on Dark, as an entry would be', async () => {
    LookService.getCachedLookSync.mockReturnValue({ ...SAVED, textColour: TEXT_COLOUR_SWATCHES[1].colour });
    const tree = await render({ look: 'dark' });

    expect(previewTextStyle(tree).color)
      .toBe(lightenForContrast(TEXT_COLOUR_SWATCHES[1].colour, palettes.dark.surface));
  });
});

describe('no connection (FR-013, US3 scenario 7)', () => {
  it('says Save needs a connection and makes no call at all', async () => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(LookService.saveLook).not.toHaveBeenCalled();
    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('connection');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('keeps the choices on screen, so nothing is lost by the refusal', async () => {
    NetworkMonitor.isOffline.mockReturnValue(true);
    const tree = await render();

    await press(tree, 'journal-look-font-serif');
    await press(tree, 'journal-look-save');

    expect(selected(tree, 'journal-look-font-serif')).toBe(true);
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('says the same when the connection drops between the check and the write', async () => {
    const offline = Object.assign(new Error('No internet connection'), { code: 'OFFLINE' });
    LookService.saveLook.mockRejectedValue(offline);
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(allText(byId(tree, 'journal-look-message')).toLowerCase()).toContain('connection');
    expect(navigation.goBack).not.toHaveBeenCalled();
  });
});

describe('a value the server refuses (400 invalid_value)', () => {
  it('shows the server\'s own message, stays on the screen, and does not crash', async () => {
    const refused = Object.assign(new Error('textColour must be #RRGGBB or null.'), {
      status: 400,
      code: 'API_ERROR',
      data: { reason: 'invalid_value', message: 'textColour must be #RRGGBB or null.' },
    });
    LookService.saveLook.mockRejectedValue(refused);
    const tree = await render();

    await press(tree, 'journal-look-save');

    expect(allText(byId(tree, 'journal-look-message'))).toContain('textColour must be #RRGGBB or null.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    // The choices are still there to try again with.
    expect(selected(tree, 'journal-look-font-handwriting')).toBe(true);
  });
});

describe('the person\'s own backgrounds', () => {
  it('lists uploads and made journals beside the built-in pictures, and can pick one', async () => {
    listUploadedBackgrounds.mockResolvedValue([{ id: 'bg-77', name: 'Our hallway', url: 'https://cdn/hallway.jpg' }]);
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-3', name: 'Summer 26', backgroundStatus: 'ready', backgroundUrl: 'https://cdn/summer.jpg' },
    ]);
    const tree = await render();

    await press(tree, 'journal-look-background-bg-77');

    expect(byId(tree, 'journal-look-preview-image').props.source.uri).toBe('https://cdn/hallway.jpg');
    expect(allIds(tree)).toContain('journal-look-background-made-3');
    expect(LookService.saveLook).not.toHaveBeenCalled();
  });

  it('still shows the built-in pictures when both list calls fail', async () => {
    listUploadedBackgrounds.mockRejectedValue(new Error('No internet connection'));
    listKeptJournalDesigns.mockRejectedValue(new Error('No internet connection'));
    const tree = await render();

    expect(allIds(tree)).toContain('journal-look-background-classic-1');
    expect(byId(tree, 'journal-look-preview-image')).toBeDefined();
  });
});

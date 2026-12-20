/**
 * JournalBackground (073 T010, FR-008, FR-012, US2 scenarios 3-5).
 *
 * The account's saved background picture, drawn around (never on top of or inside) the entry
 * cards it wraps, with a small "Type · Background" label built from the saved ids alone -- so
 * the label still shows even when the picture itself could not be resolved or downloaded
 * (unknown id, a failed list call, a failed image download, offline). Cards passed as
 * `children` are rendered completely unchanged: this component never touches `JournalEntryCard`.
 *
 * RED: `JournalBackground.js` does not exist yet.
 *
 * Fix round 1 additions: I1 (the label must not intercept a tap meant for the card below it) and
 * I2 (the two retired built-in ids, and the dropped `modern`/`home` journal-type prefixes, a real
 * account can still hold -- `foot-print-web`'s own `resolveBackground` handles exactly these).
 */
import React from 'react';
import { Image, Text, View } from 'react-native';
import { act, create } from 'react-test-renderer';

jest.mock('../../../api/JournalBackgroundsApi', () => ({
  listUploadedBackgrounds: jest.fn(),
  listKeptJournalDesigns: jest.fn(),
}));

import { listUploadedBackgrounds, listKeptJournalDesigns } from '../../../api/JournalBackgroundsApi';
import JournalBackground from '../JournalBackground';

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const render = async (props) => {
  let tree;
  await act(async () => {
    tree = create(
      <JournalBackground {...props}>
        <View testID="fake-card"><Text>a card</Text></View>
      </JournalBackground>,
    );
  });
  await flush();
  return tree;
};

const images = (tree) => tree.root.findAllByType(Image);
const labelTexts = (tree) =>
  tree.root.findAllByType(Text).map((t) => t.props.children).flat(3).filter((v) => typeof v === 'string');

beforeEach(() => {
  jest.clearAllMocks();
  listUploadedBackgrounds.mockResolvedValue([]);
  listKeptJournalDesigns.mockResolvedValue([]);
});

describe('a built-in background (US2 scenario 3)', () => {
  it('draws the picture from the web site\'s own static address and the "Type · Background" label', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-2' });

    // classic-2 is Fantasy (JOURNALS index 1, foot-print-web JournalCustomizationSidebar.jsx).
    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/Fantasy-r4.png'))).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Classic');
    expect(labelTexts(tree).join(' ')).toContain('Fantasy');
    // Never called for a built-in id: no Hub round trip, no token needed.
    expect(listUploadedBackgrounds).not.toHaveBeenCalled();
    expect(listKeptJournalDesigns).not.toHaveBeenCalled();
  });

  it('renders the card unchanged, around (not inside) the picture', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-2' });
    const card = tree.root.findByProps({ testID: 'fake-card' });
    expect(card).toBeDefined();
    // The card is not a descendant of the background Image, and vice versa -- siblings.
    const image = images(tree)[0];
    expect(image.findAllByProps({ testID: 'fake-card' }).length).toBe(0);
  });
});

describe('an uploaded or made-journal background (not the built-in <type>-<n> shape)', () => {
  it('resolves the picture and name through the uploaded-backgrounds list', async () => {
    listUploadedBackgrounds.mockResolvedValue([
      { id: 'bg-77', name: 'Our cabin', category: 'classic', url: 'https://cdn.example/bg-77.jpg' },
    ]);

    const tree = await render({ journalType: 'classic', backgroundId: 'bg-77' });

    expect(images(tree).some((img) => img.props.source?.uri === 'https://cdn.example/bg-77.jpg')).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Our cabin');
  });

  it('resolves a ready made-journal picture through the kept-designs list', async () => {
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-9', name: 'Our story', isMade: true, backgroundStatus: 'ready', backgroundUrl: 'https://cdn.example/made-9.jpg' },
    ]);

    const tree = await render({ journalType: 'classic', backgroundId: 'made-9' });

    expect(images(tree).some((img) => img.props.source?.uri === 'https://cdn.example/made-9.jpg')).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Our story');
  });

  it('shows the label from the made-journal name even while its picture is still being made (no url yet)', async () => {
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-10', name: 'Still cooking', isMade: true, backgroundStatus: 'making', backgroundUrl: null },
    ]);

    const tree = await render({ journalType: 'classic', backgroundId: 'made-10' });

    expect(images(tree).length).toBe(0);
    expect(labelTexts(tree).join(' ')).toContain('Still cooking');
  });
});

describe('an id the phone cannot resolve (US2 scenario 4 shape, FR-008)', () => {
  it('an id not found in either list falls back to plain, label still shown with the raw id', async () => {
    listUploadedBackgrounds.mockResolvedValue([{ id: 'other-1', name: 'Not this one', category: 'classic', url: 'https://cdn/x.jpg' }]);
    listKeptJournalDesigns.mockResolvedValue([]);

    const tree = await render({ journalType: 'events', backgroundId: 'unknown-id-123' });

    expect(images(tree).length).toBe(0);
    expect(labelTexts(tree).join(' ')).toContain('Events');
    expect(labelTexts(tree).join(' ')).toContain('unknown-id-123');
  });
});

describe('the picture cannot be downloaded (US2 scenario 4)', () => {
  it('falls back to plain on the Image onError, without throwing, label still shown', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-2' });
    expect(images(tree).length).toBe(1);

    await act(async () => {
      images(tree)[0].props.onError();
    });

    expect(images(tree).length).toBe(0);
    expect(labelTexts(tree).join(' ')).toContain('Fantasy');
    const card = tree.root.findByProps({ testID: 'fake-card' });
    expect(card).toBeDefined();
  });
});

describe('offline, or any failure fetching the uploaded/made-journal lists (US2 scenario 4)', () => {
  it('falls back to plain silently when both list calls reject', async () => {
    listUploadedBackgrounds.mockRejectedValue(new Error('No internet connection'));
    listKeptJournalDesigns.mockRejectedValue(new Error('No internet connection'));

    const tree = await render({ journalType: 'classic', backgroundId: 'bg-77' });

    expect(images(tree).length).toBe(0);
    // The label still reflects the saved ids even though neither list could be read.
    expect(labelTexts(tree).join(' ')).toContain('Classic');
    expect(labelTexts(tree).join(' ')).toContain('bg-77');
  });

  it('still resolves from whichever list succeeds when the other one rejects', async () => {
    listUploadedBackgrounds.mockRejectedValue(new Error('offline'));
    listKeptJournalDesigns.mockResolvedValue([
      { id: 'made-9', name: 'Our story', isMade: true, backgroundStatus: 'ready', backgroundUrl: 'https://cdn.example/made-9.jpg' },
    ]);

    const tree = await render({ journalType: 'classic', backgroundId: 'made-9' });

    expect(images(tree).some((img) => img.props.source?.uri === 'https://cdn.example/made-9.jpg')).toBe(true);
  });
});

describe('nothing saved yet', () => {
  it('shows neither a picture nor a label, and still renders the children plainly', async () => {
    const tree = await render({ journalType: null, backgroundId: null });

    expect(images(tree).length).toBe(0);
    expect(tree.root.findByProps({ testID: 'fake-card' })).toBeDefined();
    expect(listUploadedBackgrounds).not.toHaveBeenCalled();
    expect(listKeptJournalDesigns).not.toHaveBeenCalled();
  });
});

// Fix round 1, I1: the label sits over the top of the first card below it (per the prototype),
// and must never steal a tap meant for that card -- its own Edit/pencil button sits in the same
// corner.
describe('the label never intercepts a touch meant for the card below it (I1)', () => {
  it('has pointerEvents="none"', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-2' });

    const label = tree.root.findByProps({ testID: 'journal-background-label' });
    expect(label.props.pointerEvents).toBe('none');
  });
});

// Fix round 1, I2: a real account can still hold one of the two retired built-in ids, or an id
// from a journal type (`modern`/`home`) the web dropped entirely before this feature existed --
// both still need handling that matches `foot-print-web`'s own `resolveBackground`
// (`JournalContext.jsx`, `origin/release/1.0`).
describe('retired built-in ids and dropped journal-type prefixes (I2)', () => {
  it('classic-21 (retired) resolves to Bee, the background RETIRED_BACKGROUNDS kept in its place', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-21' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/Bee-r4.png'))).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Bee');
    expect(listUploadedBackgrounds).not.toHaveBeenCalled();
    expect(listKeptJournalDesigns).not.toHaveBeenCalled();
  });

  it('events-22 (retired) resolves to Cupids, the background RETIRED_BACKGROUNDS kept in its place', async () => {
    const tree = await render({ journalType: 'events', backgroundId: 'events-22' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/Cupids.png'))).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Cupids');
  });

  it('a modern-N/home-N id is recognised as built-in-shaped and never reaches the Hub', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'modern-3' });

    // The whole point: no authenticated round trip wasted on an id that can never be an upload.
    expect(listUploadedBackgrounds).not.toHaveBeenCalled();
    expect(listKeptJournalDesigns).not.toHaveBeenCalled();
  });

  it('home-1 is likewise recognised as built-in-shaped, not sent to the Hub', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'home-1' });

    expect(listUploadedBackgrounds).not.toHaveBeenCalled();
    expect(listKeptJournalDesigns).not.toHaveBeenCalled();
  });
});

// Final review, M1. This component resolved the raw `backgroundId` on its own, while the Journal
// look screen resolved the saved **pair** through `resolveBackgroundForType` -- the rule
// `foot-print-web`'s `resolveBackground` applies, mirrored for exactly this reason. For a saved
// pair whose halves do not go together (easy to arrive at: the type is changed on one client and
// the background on another, and older accounts hold ids from journal types the web has dropped)
// the Journal tab and the look screen's preview therefore showed DIFFERENT pictures -- and
// pressing Save on the look screen, having changed nothing, changed what the Journal tab drew.
// One resolution, in one place, is the fix: whatever the Journal draws is what the preview
// promised, and both are what the website already shows for the same saved pair.
describe('a mismatched type/background pair resolves exactly as the look screen and the web do (M1)', () => {
  it('an events journal holding a classic id draws the events picture, not the classic one', async () => {
    // The web's `resolveBackground` sends another type's id to this type's FIRST background --
    // not to the same position. `events-1` is Blue Leaves; `classic-2` would be Fantasy.
    const tree = await render({ journalType: 'events', backgroundId: 'classic-2' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/BlueLeaves-r3.png'))).toBe(true);
    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/Fantasy-r4.png'))).toBe(false);
    expect(labelTexts(tree).join(' ')).toContain('Events');
    expect(labelTexts(tree).join(' ')).toContain('Blue Leaves');
  });

  it('a position past the end of the catalogue draws the type\'s first background, as the web does', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-9999' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/BlueLeaves-r3.png'))).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Classic');
  });

  it('an id from a dropped journal type (modern/home) draws the type\'s first background too', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'modern-3' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/BlueLeaves-r3.png'))).toBe(true);
  });

  it('an upload or a made journal belongs to no type and is never rewritten', async () => {
    listUploadedBackgrounds.mockResolvedValue([
      { id: 'bg-77', name: 'Our cabin', category: 'classic', url: 'https://cdn.example/bg-77.jpg' },
    ]);

    const tree = await render({ journalType: 'events', backgroundId: 'bg-77' });

    expect(images(tree).some((img) => img.props.source?.uri === 'https://cdn.example/bg-77.jpg')).toBe(true);
    expect(labelTexts(tree).join(' ')).toContain('Our cabin');
  });

  it('a matching pair is left exactly alone, retired alias included', async () => {
    const tree = await render({ journalType: 'classic', backgroundId: 'classic-21' });

    expect(images(tree).some((img) => String(img.props.source?.uri || '').endsWith('/Bee-r4.png'))).toBe(true);
  });
});

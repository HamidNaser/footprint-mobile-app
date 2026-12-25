/**
 * The Choose photos page (feature 080, T017, T018, T020): Library by year and month, Albums,
 * Select all on every year, month and album, single ticks, the permission states and the
 * videos line.
 *
 * The media library is the boundary and is replaced, as in `ImportScreen.test.js`, but by a small
 * in-memory library that answers `getAssetsAsync` the way the real one does (media type, the
 * exclusive created-after / created-before bounds, album, newest first, `first` / `after` paging,
 * `totalCount`). `libraryIndex`, `importSelection` and the shared store all run for real, so the
 * counts and ticks on screen are the ones the import would use.
 *
 * What still needs a device: the real permission dialog, the iPhone "limited" picker and real
 * thumbnails.
 */
jest.setTimeout(30000);

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(),
  presentPermissionsPickerAsync: jest.fn(),
  getAssetsAsync: jest.fn(),
  getAlbumsAsync: jest.fn(),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));

import React from 'react';
import { Platform } from 'react-native';
import { act, create } from 'react-test-renderer';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as selectionStore from '../../utils/importSelectionStore';
import { chosenCount, chosenIds } from '../../utils/importSelection';
import ChoosePhotosScreen from '../ChoosePhotosScreen';

// ---- the in-memory library ----------------------------------------------------------------

const at = (year, month, day) => new Date(year, month, day, 12, 0, 0).getTime();
const photo = (id, creationTime, albums = []) => ({ id, mediaType: 'photo', uri: `ph://${id}`, creationTime, albums });
const video = (id, creationTime, albums = []) => ({ id, mediaType: 'video', uri: `ph://${id}`, creationTime, albums });

let library;
let albums;

function defaultLibrary() {
  return [
    photo('jan26-1', at(2026, 0, 3)), photo('jan26-2', at(2026, 0, 4)), photo('jan26-3', at(2026, 0, 5)),
    photo('mar25-1', at(2025, 2, 1), ['lisbon']), photo('mar25-2', at(2025, 2, 2), ['lisbon']),
    photo('mar25-3', at(2025, 2, 3)), photo('mar25-4', at(2025, 2, 4)), photo('mar25-5', at(2025, 2, 5)),
    photo('feb25-1', at(2025, 1, 10)), photo('feb25-2', at(2025, 1, 11)),
    photo('may23-1', at(2023, 4, 20), ['lisbon']),
    video('vid-1', at(2025, 2, 6), ['clips']), video('vid-2', at(2023, 4, 21), ['clips']),
  ];
}

const DEFAULT_ALBUMS = [
  { id: 'lisbon', title: 'Lisbon trip' },
  { id: 'clips', title: 'Clips' }, // videos only: nothing to choose, so not offered
];

async function getAssetsAsync({ mediaType, first = 20, after, createdAfter, createdBefore, album } = {}) {
  let list = library.filter((a) => a.mediaType === mediaType);
  if (album) list = list.filter((a) => a.albums.includes(album));
  if (createdAfter != null) list = list.filter((a) => a.creationTime > createdAfter);
  if (createdBefore != null) list = list.filter((a) => a.creationTime < createdBefore);
  list = [...list].sort((a, b) => b.creationTime - a.creationTime);
  const start = after ? list.findIndex((a) => a.id === after) + 1 : 0;
  const page = list.slice(start, start + first);
  return {
    assets: page,
    totalCount: list.length,
    hasNextPage: start + first < list.length,
    endCursor: page.length ? page[page.length - 1].id : undefined,
  };
}

// ---- reading the tree ------------------------------------------------------------------------

const textOf = (node) => {
  const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
  return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
};
const texts = (tree) => tree.root.findAllByType('Text').map(textOf);
const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));
const indexOfText = (tree, exact) => texts(tree).indexOf(exact);

function pressable(tree, matcher) {
  const matches = tree.root.findAll((node) => {
    if (typeof node.props?.onPress !== 'function') return false;
    return node.findAllByType('Text').some((t) => matcher.test(textOf(t)));
  });
  if (matches.length === 0) throw new Error(`No pressable matching ${matcher}. Showing: ${JSON.stringify(texts(tree))}`);
  // The innermost one: a Select all button sits inside its row, and both carry onPress.
  return matches[matches.length - 1];
}

const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

const press = async (tree, matcher) => {
  await act(async () => { await pressable(tree, matcher).props.onPress(); });
  await settle();
  await settle();
};

const tile = (tree, id) => tree.root.findAll((n) => n.props?.testID === `photo-${id}` && typeof n.props.onPress === 'function')[0];
const tileIds = (tree) => [...new Set(
  tree.root.findAll((n) => typeof n.props?.testID === 'string' && n.props.testID.startsWith('photo-'))
    .map((n) => n.props.testID.slice('photo-'.length)),
)];
const tapTile = async (tree, id) => {
  const t = tile(tree, id);
  if (!t) throw new Error(`No tile for ${id}. Tiles: ${JSON.stringify(tileIds(tree))}`);
  await act(async () => { t.props.onPress(); });
};
const ticked = (tree, id) => tile(tree, id).props.accessibilityState?.checked === true;

const chosen = () => chosenCount(selectionStore.getSelection());

// ---- mounting --------------------------------------------------------------------------------

let navigation;
let beforeRemove;
const mounted = [];

async function mount() {
  let tree;
  await act(async () => {
    tree = create(<ChoosePhotosScreen navigation={navigation} />);
    mounted.push(tree);
  });
  await settle();
  await settle();
  return tree;
}

const realOS = Platform.OS;

beforeEach(() => {
  jest.clearAllMocks();
  selectionStore.clear();
  library = defaultLibrary();
  albums = DEFAULT_ALBUMS;
  beforeRemove = null;
  navigation = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    addListener: jest.fn((event, fn) => {
      if (event === 'beforeRemove') beforeRemove = fn;
      return () => {};
    }),
  };
  MediaLibrary.requestPermissionsAsync.mockResolvedValue({ status: 'granted', granted: true, accessPrivileges: 'all' });
  MediaLibrary.presentPermissionsPickerAsync.mockResolvedValue(undefined);
  MediaLibrary.getAssetsAsync.mockImplementation(getAssetsAsync);
  MediaLibrary.getAlbumsAsync.mockImplementation(async () => albums);
});

afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
  selectionStore.clear();
  Platform.OS = realOS;
});

// ---- T017 --------------------------------------------------------------------------------------

describe('Choose photos: Library and Albums (T017)', () => {
  it('lists the years that have photographs, newest first, each with its count', async () => {
    const tree = await mount();

    const y2026 = indexOfText(tree, '2026');
    const y2025 = indexOfText(tree, '2025');
    const y2023 = indexOfText(tree, '2023');
    expect(y2026).toBeGreaterThanOrEqual(0);
    expect(y2026).toBeLessThan(y2025);
    expect(y2025).toBeLessThan(y2023);
    expect(indexOfText(tree, '2024')).toBe(-1);
    expect(shows(tree, /^3 photographs$/)).toBe(true);
    expect(shows(tree, /^7 photographs$/)).toBe(true); // 2025: photographs only, the video is not counted
    expect(shows(tree, /^1 photograph$/)).toBe(true);
  });

  it('asks for photograph access only, and only once the page is open', async () => {
    await mount();
    expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(false, ['photo']);
  });

  it('opening a year lists its months with counts, and their photographs below them', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);

    const march = indexOfText(tree, 'March 2025');
    const feb = indexOfText(tree, 'February 2025');
    expect(march).toBeGreaterThanOrEqual(0);
    expect(march).toBeLessThan(feb);
    expect(shows(tree, /5 photographs/)).toBe(true);
    expect(shows(tree, /2 photographs/)).toBe(true);
    expect(tileIds(tree).sort()).toEqual(
      ['feb25-1', 'feb25-2', 'mar25-1', 'mar25-2', 'mar25-3', 'mar25-4', 'mar25-5'],
    );
  });

  it('back from a year returns to the years, and from the years leaves the page', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);
    expect(shows(tree, /^March 2025$/)).toBe(true);

    // The header back, and the system back (gesture / Android button) through beforeRemove.
    await act(async () => { tree.root.findByProps({ testID: 'choose-photos-back' }).props.onPress(); });
    expect(shows(tree, /^March 2025$/)).toBe(false);
    expect(shows(tree, /^2026$/)).toBe(true);
    expect(navigation.goBack).not.toHaveBeenCalled();

    await press(tree, /^2025$/);
    const event = { preventDefault: jest.fn() };
    await act(async () => { beforeRemove(event); });
    expect(event.preventDefault).toHaveBeenCalled();
    expect(shows(tree, /^2026$/)).toBe(true);

    const leaving = { preventDefault: jest.fn() };
    await act(async () => { beforeRemove(leaving); });
    expect(leaving.preventDefault).not.toHaveBeenCalled();

    await act(async () => { tree.root.findByProps({ testID: 'choose-photos-back' }).props.onPress(); });
    expect(navigation.goBack).toHaveBeenCalled();
  });

  it('a month has Select all N, which chooses all of it and becomes Unselect all N; singles can still be unticked', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);

    await press(tree, /^Select all 5$/);
    expect(chosen()).toBe(5);
    expect(shows(tree, /^Unselect all 5$/)).toBe(true);
    expect(shows(tree, /^Select all 2$/)).toBe(true); // February untouched
    expect(ticked(tree, 'mar25-3')).toBe(true);
    expect(ticked(tree, 'feb25-1')).toBe(false);

    await tapTile(tree, 'mar25-3');
    expect(chosen()).toBe(4);
    expect(ticked(tree, 'mar25-3')).toBe(false);

    await press(tree, /^Unselect all 5$/);
    expect(chosen()).toBe(0);
    expect(shows(tree, /^Select all 5$/)).toBe(true);
  });

  it('Select all on a month re-ticks a photograph unticked after the year was selected (US1 scenario 3)', async () => {
    const tree = await mount();
    await press(tree, /^Select all 7$/);
    await press(tree, /^2025$/);
    await tapTile(tree, 'mar25-3');
    expect(ticked(tree, 'mar25-3')).toBe(false);

    await press(tree, /^Select all 5$/);
    expect(ticked(tree, 'mar25-3')).toBe(true);
    expect(shows(tree, /^Unselect all 5$/)).toBe(true);
    expect(chosen()).toBe(7);
  });

  it('a year row has Select all, usable without opening the year', async () => {
    const tree = await mount();

    await press(tree, /^Select all 7$/);

    expect(chosen()).toBe(7);
    expect(shows(tree, /^Unselect all 7$/)).toBe(true);
    expect(shows(tree, /^March 2025$/)).toBe(false); // not opened
    expect(chosenIds(selectionStore.getSelection())).not.toContain('vid-1');

    await press(tree, /^Unselect all 7$/);
    expect(chosen()).toBe(0);
  });

  it('tapping one photograph ticks only it; tapping it again unticks it', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);

    await tapTile(tree, 'feb25-2');
    expect(chosen()).toBe(1);
    expect(chosenIds(selectionStore.getSelection())).toEqual(['feb25-2']);
    expect(ticked(tree, 'feb25-2')).toBe(true);
    expect(ticked(tree, 'feb25-1')).toBe(false);

    await tapTile(tree, 'feb25-2');
    expect(chosen()).toBe(0);
    expect(ticked(tree, 'feb25-2')).toBe(false);
  });

  it('never shows a video (FR-007)', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);
    expect(tileIds(tree)).not.toContain('vid-1');

    await press(tree, /^Albums$/);
    expect(shows(tree, /^Clips$/)).toBe(false);
  });

  it('Albums lists the albums with their photograph counts and a Select all on each', async () => {
    const tree = await mount();
    await press(tree, /^Albums$/);

    expect(shows(tree, /^Lisbon trip$/)).toBe(true);
    expect(shows(tree, /^3 photographs$/)).toBe(true);
    expect(shows(tree, /^2026$/)).toBe(false);

    await press(tree, /^Select all 3$/);
    expect(chosen()).toBe(3);
    expect(shows(tree, /^Unselect all 3$/)).toBe(true);
  });

  it('keeps the choice while moving between Library, a year and Albums (FR-006)', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);
    await tapTile(tree, 'feb25-1');

    await press(tree, /^Albums$/);
    await press(tree, /^Select all 3$/); // mar25-1, mar25-2, may23-1
    expect(chosen()).toBe(4);

    await press(tree, /^Library$/);
    expect(shows(tree, /^2026$/)).toBe(true);
    await press(tree, /^2025$/);
    expect(ticked(tree, 'feb25-1')).toBe(true);
    expect(ticked(tree, 'mar25-1')).toBe(true);
    expect(ticked(tree, 'mar25-3')).toBe(false);

    await press(tree, /^Albums$/);
    expect(shows(tree, /^Unselect all 3$/)).toBe(true);
    expect(chosen()).toBe(4);
  });

  it('a choice made before the page was opened is shown ticked (Change choice keeps the ticks)', async () => {
    selectionStore.update((s) => ({ ...s, singles: new Set(['mar25-4']) }));
    const tree = await mount();
    await press(tree, /^2025$/);
    expect(ticked(tree, 'mar25-4')).toBe(true);
  });

  it('a long month brings its photographs in as the person scrolls, not all at once (FR-008)', async () => {
    library = Array.from({ length: 600 }, (_, i) => photo(`big-${i}`, at(2024, 6, 1) + i * 1000));
    const tree = await mount();
    await press(tree, /^2024$/);

    expect(shows(tree, /^July 2024$/)).toBe(true);
    const monthReads = MediaLibrary.getAssetsAsync.mock.calls
      .map(([q]) => q)
      .filter((q) => q.mediaType === 'photo' && q.first > 1);
    expect(monthReads.length).toBeGreaterThan(0);
    expect(monthReads.every((q) => q.first < 600)).toBe(true);
    expect(tileIds(tree).length).toBeLessThan(600);
  });
});

// ---- T018 --------------------------------------------------------------------------------------

describe('Choose photos: permission and empty states (T018)', () => {
  it('permission denied keeps today\'s message and offers no photographs', async () => {
    MediaLibrary.requestPermissionsAsync.mockResolvedValue({ status: 'denied', granted: false, accessPrivileges: 'none' });
    const tree = await mount();

    expect(shows(tree, /^FootPrint needs access to your photos to import them\. You can grant it in Settings\.$/)).toBe(true);
    expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
    expect(shows(tree, /Select all/)).toBe(false);
    expect(tileIds(tree)).toEqual([]);
    expect(chosen()).toBe(0);
  });

  it('iPhone limited access shows only the allowed photographs, with a Manage hint', async () => {
    // The library answers only what the person allowed; the page shows that and says so.
    library = [photo('only-1', at(2025, 2, 1)), photo('only-2', at(2025, 2, 2))];
    MediaLibrary.requestPermissionsAsync.mockResolvedValue({ status: 'granted', granted: true, accessPrivileges: 'limited' });
    const tree = await mount();

    expect(shows(tree, /^2 photographs$/)).toBe(true);
    expect(shows(tree, /only the photographs you allowed/i)).toBe(true);

    library = [...library, photo('only-3', at(2025, 2, 3))];
    await press(tree, /^Manage$/);

    expect(MediaLibrary.presentPermissionsPickerAsync).toHaveBeenCalledWith(['photo']);
    expect(shows(tree, /^3 photographs$/)).toBe(true); // counted again after the picker closes
  });

  it('full access shows no Manage hint', async () => {
    const tree = await mount();
    expect(shows(tree, /only the photographs you allowed/i)).toBe(false);
    expect(shows(tree, /^Manage$/)).toBe(false);
  });

  it('a library with no photographs says so', async () => {
    library = [video('v', at(2025, 1, 1))];
    albums = [];
    const tree = await mount();

    expect(shows(tree, /no photographs/i)).toBe(true);
    expect(shows(tree, /Select all/)).toBe(false);
  });

  it('in the browser build of the app it says the chooser needs the phone, and asks for nothing', async () => {
    Platform.OS = 'web';
    const tree = await mount();

    expect(shows(tree, /on your phone/i)).toBe(true);
    expect(MediaLibrary.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
  });
});

// ---- T020 --------------------------------------------------------------------------------------

describe('Choose photos: the videos line (T020, FR-007)', () => {
  it('says how many videos will not be imported, with thousands separators', async () => {
    library = [
      ...defaultLibrary().filter((a) => a.mediaType === 'photo'),
      ...Array.from({ length: 1924 }, (_, i) => video(`v${i}`, at(2025, 0, 1) + i)),
    ];
    const tree = await mount();

    expect(shows(tree, /^1,924 videos will not be imported\.$/)).toBe(true);
    expect(shows(tree, /^7 photographs$/)).toBe(true); // the videos are not counted as photographs
  });

  it('says "1 video" for one', async () => {
    library = [...defaultLibrary().filter((a) => a.mediaType === 'photo'), video('v1', at(2025, 0, 1))];
    const tree = await mount();
    expect(shows(tree, /^1 video will not be imported\.$/)).toBe(true);
  });

  it('says nothing when there are no videos', async () => {
    library = defaultLibrary().filter((a) => a.mediaType === 'photo');
    const tree = await mount();
    expect(shows(tree, /will not be imported/)).toBe(false);
  });

  it('a video is never chosen, whatever is selected', async () => {
    const tree = await mount();
    await press(tree, /^Select all 7$/);
    await press(tree, /^Select all 1$/);
    await press(tree, /^Albums$/);
    await press(tree, /^Select all 3$/);

    const ids = chosenIds(selectionStore.getSelection());
    expect(ids).not.toContain('vid-1');
    expect(ids).not.toContain('vid-2');
    expect(ids).toHaveLength(8); // 2025's 7 and 2023's 1; the album's 3 are among them
  });
});

// ---- T031 --------------------------------------------------------------------------------------

const barText = (tree) => texts(tree).find((t) => /chosen · Review$/.test(t));
const reviewButton = (tree) => tree.root.findAll((n) => n.props?.testID === 'chooser-review' && 'onPress' in n.props)[0];
const pressReview = async (tree) => {
  await act(async () => { reviewButton(tree).props.onPress?.(); });
  await settle();
};
const chooseIds = (ids) => selectionStore.update((s) => ({ ...s, singles: new Set(ids) }));

describe('Choose photos: the bottom bar on every level (T031, FR-009)', () => {
  it('the years show "N chosen · Review" once something is chosen', async () => {
    const tree = await mount();
    await press(tree, /^Select all 7$/);
    expect(barText(tree)).toBe('7 chosen · Review');
  });

  it('a year with its months, and its photographs, shows the bar', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);
    await tapTile(tree, 'feb25-1');
    expect(shows(tree, /^February 2025$/)).toBe(true);
    expect(barText(tree)).toBe('1 chosen · Review');
    await press(tree, /^Select all 5$/);
    expect(barText(tree)).toBe('6 chosen · Review');
  });

  it('Albums shows the bar', async () => {
    const tree = await mount();
    await press(tree, /^Albums$/);
    await press(tree, /^Select all 3$/);
    expect(shows(tree, /^Lisbon trip$/)).toBe(true);
    expect(barText(tree)).toBe('3 chosen · Review');
  });

  it('with nothing chosen Review is inert on every level', async () => {
    const tree = await mount();
    const inert = async () => {
      const button = reviewButton(tree);
      if (!button) return; // absent is allowed too
      expect(button.props.disabled).toBe(true);
      await pressReview(tree);
      expect(navigation.goBack).not.toHaveBeenCalled();
      expect(navigation.navigate).not.toHaveBeenCalled();
    };
    await inert();
    await press(tree, /^2025$/);
    await inert();
    await press(tree, /^Albums$/);
    await inert();
  });

  it('tapping Review from the years returns to Import', async () => {
    const tree = await mount();
    await press(tree, /^Select all 1$/);
    await pressReview(tree);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('tapping Review from inside a year returns to Import, not to the years', async () => {
    const tree = await mount();
    await press(tree, /^2025$/);
    await tapTile(tree, 'mar25-2');
    await pressReview(tree);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    // The navigator then removes the page; the year must not hold it back.
    const leaving = { preventDefault: jest.fn() };
    await act(async () => { beforeRemove(leaving); });
    expect(leaving.preventDefault).not.toHaveBeenCalled();
  });

  it('tapping Review from Albums returns to Import', async () => {
    const tree = await mount();
    await press(tree, /^Albums$/);
    await press(tree, /^Select all 3$/);
    await pressReview(tree);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

// ---- T032 --------------------------------------------------------------------------------------

describe('Choose photos: the big-import line (T032, FR-012)', () => {
  const bigLine = (tree) => texts(tree).find((t) => /big import/.test(t));
  const ids = (count) => Array.from({ length: count }, (_, i) => `many-${i}`);

  it('at 999 chosen there is no big-import line', async () => {
    chooseIds(ids(999));
    const tree = await mount();
    expect(barText(tree)).toBe('999 chosen · Review');
    expect(bigLine(tree)).toBeUndefined();
  });

  it('at 1,000 the line shows on every level, as text on the page and not a popup', async () => {
    const { Alert, Modal } = require('react-native');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    chooseIds(ids(1000));
    const tree = await mount();
    const check = () => {
      const line = bigLine(tree);
      expect(line).toMatch(/big import/);
      expect(line).toMatch(/may take a long time/);
      expect(line).toMatch(/Keep FootPrint open and your phone charged/);
      expect(line).toMatch(/stop any time or continue later/);
      expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    };
    check();
    await press(tree, /^2025$/);
    check();
    await press(tree, /^Albums$/);
    check();
    expect(alert).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('has no upper limit: 8,886 chosen still enables Review', async () => {
    chooseIds(ids(8886));
    const tree = await mount();
    expect(barText(tree)).toBe('8,886 chosen · Review');
    expect(reviewButton(tree).props.disabled).toBe(false);
    await pressReview(tree);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

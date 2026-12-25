/**
 * Importing the camera roll, on a phone (User Story 3, FR-001, FR-009).
 *
 * <p>
 * This screen shipped with the note "no test can load it", because `expo-media-library` and
 * `ApiClient` throw the moment they load under jest. That is true unmocked — and mocking them is
 * exactly what a test of this file should do anyway, since they are the boundary.
 * </p>
 *
 * <p>
 * <b>`runPhotoImport` is deliberately NOT mocked.</b> It is the thing this screen exists to wire
 * up, so letting it run for real against substituted boundaries is what actually tests the
 * wiring — whether only the chosen ids are read, whether `uploadImage` is handed the right fields,
 * whether the local metadata row is written before the upload. Stubbing it would test nothing but
 * that a function was called.
 * </p>
 *
 * <p>
 * What still needs a device, and is not claimed here: the real permission dialog, real EXIF coming
 * back from `getAssetInfoAsync`, real thumbnails, and the on-screen keyboard.
 * </p>
 */
/*
 * The first mount in this file pays the cost of transforming the screen and everything React
 * Native pulls in behind it, which on a CI runner exceeded jest's 5s default while taking about a
 * second here. Raised for the suite rather than for one test: whichever test happens to run first
 * pays it, so pinning the timeout to a particular one would move the failure rather than fix it.
 */
jest.setTimeout(30000);

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: jest.fn(),
  getAssetsAsync: jest.fn(),
  getAssetInfoAsync: jest.fn(),
  MediaType: { photo: 'photo', video: 'video' },
  SortBy: { creationTime: 'creationTime' },
}));
jest.mock('../../api/MediaApi', () => ({ __esModule: true, default: { uploadMedia: jest.fn() } }));
jest.mock('../../api/ImportApi', () => ({
  __esModule: true,
  default: {
    createBatch: jest.fn(), registerPhotos: jest.fn(), finalizeBatch: jest.fn(),
    listBatches: jest.fn(), listBatchPhotos: jest.fn(),
  },
}));
jest.mock('../../api/JournalApi', () => ({ __esModule: true, default: { listJournals: jest.fn() } }));
jest.mock('../../services/DatabaseService', () => ({
  __esModule: true,
  default: { savePhotoMetadata: jest.fn(), confirmPhotoMetadata: jest.fn() },
}));
jest.mock('../../utils/resolveImportJournal', () => ({ resolveImportJournal: jest.fn() }));
jest.mock('../../utils/contentHash', () => ({ contentHash: jest.fn() }));
jest.mock('../../api/PeopleApi', () => {
  const getPeopleSettings = jest.fn();
  const setPeopleEnabled = jest.fn();
  return {
    __esModule: true,
    getPeopleSettings,
    setPeopleEnabled,
    default: { getPeopleSettings, setPeopleEnabled },
  };
});
// 076: the web wording lives in the browser-ability module; native answers empty, so stand in for the web one.
jest.mock('../../web/abilities', () => ({
  importUnavailableMessage: () => "Your browser can't import a whole library. You can choose a photo instead.",
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
// 080 T023: the shared chosen set is real here; the tests seed it the way the chooser would.

import React from 'react';
import { act, create } from 'react-test-renderer';
import * as MediaLibrary from 'expo-media-library/legacy';
import MediaApi from '../../api/MediaApi';
import ImportApi from '../../api/ImportApi';
import JournalApi from '../../api/JournalApi';
import DatabaseService from '../../services/DatabaseService';
import { resolveImportJournal } from '../../utils/resolveImportJournal';
import { contentHash } from '../../utils/contentHash';
import { getPeopleSettings, setPeopleEnabled } from '../../api/PeopleApi';
import { useAuth } from '../../context/AuthContext';
import * as selectionStore from '../../utils/importSelectionStore';
import {
  tick, selectGroup, addGroupIds, finishGroup, chosenIds,
} from '../../utils/importSelection';
import ImportScreen from '../ImportScreen';

function texts(tree) {
  return tree.root.findAllByType('Text').map((node) => {
    const children = Array.isArray(node.props.children) ? node.props.children.flat(3) : [node.props.children];
    return children.filter((c) => typeof c === 'string' || typeof c === 'number').join('');
  });
}

const shows = (tree, pattern) => texts(tree).some((t) => pattern.test(t));

/** `findAll` and take the first: a TouchableOpacity appears twice and both carry `onPress`. */
function pressable(tree, matcher) {
  const matches = tree.root.findAll((node) => {
    if (typeof node.props?.onPress !== 'function') return false;
    return node.findAllByType('Text').some((t) => {
      const children = Array.isArray(t.props.children) ? t.props.children.flat(3) : [t.props.children];
      return matcher.test(children.filter((c) => typeof c === 'string').join(''));
    });
  });

  if (matches.length === 0) {
    throw new Error(`No pressable matching ${matcher}. Showing: ${JSON.stringify(texts(tree))}`);
  }

  return matches[0];
}

// 080 T038: Import is Review's button, and it states the number it will import.
const IMPORT = /^Import [\d,]+ photographs?$/;

const press = async (tree, matcher) => {
  await act(async () => { pressable(tree, matcher).props.onPress(); });
};

let navigation;

async function mount() {
  let tree;
  await act(async () => { tree = createTracked(<ImportScreen navigation={navigation} />); });
  await act(async () => {});
  return tree;
}

/** What the chooser leaves behind (080): the person ticked these photographs. */
const choose = (...ids) => {
  act(() => { selectionStore.update((sel) => ids.reduce((s, id) => tick(s, id), sel)); });
};

const asset = (id) => ({ id, filename: `${id}.HEIC`, mediaType: 'photo', width: 4032, height: 3024 });

// Every tree is unmounted after its test. A tree left mounted keeps working after the file ends:
// the icon font finishes loading and re-renders it once the test environment is gone, and the
// error that throws lands in whichever file this worker runs next ("window.dispatchEvent is not
// a function"), failing an unrelated suite at random in a full run.
const mounted = [];
const createTracked = (...args) => {
  const tree = create(...args);
  mounted.push(tree);
  return tree;
};
afterEach(() => {
  mounted.splice(0).forEach((tree) => act(() => tree.unmount()));
  selectionStore.clear();
});

beforeEach(() => {
  jest.clearAllMocks();
  selectionStore.clear();
  navigation = { goBack: jest.fn(), navigate: jest.fn(), addListener: jest.fn(() => () => {}) };

  JournalApi.listJournals.mockResolvedValue([{ id: 'j1', name: 'Family' }]);
  resolveImportJournal.mockResolvedValue({ id: 'j1', name: 'Family', created: false });
  MediaLibrary.requestPermissionsAsync.mockResolvedValue({ status: 'granted' });

  // 080: the import never lists the library; the chooser did that. Answering here only so a
  // listing would be noticed by the tests that assert there is none.
  MediaLibrary.getAssetsAsync.mockImplementation(async ({ mediaType }) => (
    mediaType === 'video'
      ? { assets: [], totalCount: 37, hasNextPage: false, endCursor: null }
      : { assets: [asset('a'), asset('b')], totalCount: 2, hasNextPage: false, endCursor: null }
  ));
  // By id, the way the runner asks (080): the library's own asset, with EXIF and a readable uri.
  MediaLibrary.getAssetInfoAsync.mockImplementation(async (id) => ({
    ...asset(id), localUri: `file:///${id}`, exif: { DateTimeOriginal: '2018:07:04 15:22:00', Make: 'Apple' },
  }));

  contentHash.mockImplementation(async (uri) => `hash-${uri}`);
  // Faithful to the real `DatabaseService`, which is async. A bare `jest.fn()` returns
  // undefined, and the first version of these tests failed because of it — which is how the
  // `.catch()` fragility in `runPhotoImport` was found.
  DatabaseService.savePhotoMetadata.mockResolvedValue(undefined);
  DatabaseService.confirmPhotoMetadata.mockResolvedValue(undefined);
  MediaApi.uploadMedia.mockImplementation(async (info) => ({ mediaId: `media-${info.filename}` }));
  ImportApi.createBatch.mockResolvedValue({ batchId: 'b1' });
  ImportApi.listBatches.mockResolvedValue([]);
  ImportApi.listBatchPhotos.mockResolvedValue({ photos: [] });
  ImportApi.registerPhotos.mockResolvedValue({ registered: 2, duplicates: 0, held: 1 });
  ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 1, photosRemaining: 0, hasMore: false });

  // 052: a person who already chose, so the existing import tests go straight through.
  useAuth.mockReturnValue({ user: { id: 'u1' } });
  getPeopleSettings.mockResolvedValue({ enabled: false, available: true, answered: true });
  setPeopleEnabled.mockResolvedValue({ enabled: true, available: true, requeued: 0 });
});

describe('ImportScreen', () => {
  it('names the journal the entries will go into', async () => {
    expect(shows(await mount(), /Entries will go into Family/)).toBe(true);
  });

  it('does not create a journal merely because the screen was opened', async () => {
    await mount();

    expect(resolveImportJournal).not.toHaveBeenCalled();
  });

  // 080 T019. Replaces "asks for the library only when somebody asks it to": the permission
  // question moved to the chooser (T018); Import home never raises it, even when pressed.
  it('"Choose photos" opens the chooser, and asks for nothing itself', async () => {
    const tree = await mount();

    await press(tree, /Choose photos/);

    expect(navigation.navigate).toHaveBeenCalledWith('ChoosePhotos');
    expect(MediaLibrary.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  // 080 T019. Replaces "says what to do when permission is refused, rather than looking
  // broken": a refusal is the chooser's to explain (T018). Here a refused permission makes no
  // difference, because Import home neither asks nor reads the library.
  it('leaves a refused permission to the chooser: Import home still just opens it', async () => {
    MediaLibrary.requestPermissionsAsync.mockResolvedValue({ status: 'denied' });
    const tree = await mount();

    await press(tree, /Choose photos/);

    expect(navigation.navigate).toHaveBeenCalledWith('ChoosePhotos');
    expect(shows(tree, /needs access to your photos/i)).toBe(false);
  });

  // 080 T019. Replaces "counts the library before asking anybody to commit to it": totals now
  // belong to the chooser, so Import home states none and starts nothing.
  it('states nothing about the library\'s totals and starts nothing', async () => {
    const tree = await mount();
    await press(tree, /Choose photos/);

    expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
    expect(shows(tree, /\d+ photographs?$/)).toBe(false);
    expect(shows(tree, /videos? will not be imported/)).toBe(false);
    expect(shows(tree, IMPORT)).toBe(false);
    expect(resolveImportJournal).not.toHaveBeenCalled();
    expect(ImportApi.createBatch).not.toHaveBeenCalled();
  });

  // 080 T021, then T038. Replaces "says how many videos it will leave alone": the line comes from
  // the library count in the chooser and on Review (T020, T037), which counts them before the
  // press. The run itself counts no videos, and its summary has no video line of its own.
  it('the run does not count videos, and its summary has no video line', async () => {
    const tree = await mount();
    choose('a', 'b');
    await act(async () => {});
    MediaLibrary.getAssetsAsync.mockClear();

    await press(tree, IMPORT);

    expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
    expect(shows(tree, /1 entries created/)).toBe(true);
    expect(shows(tree, /videos? were not imported/)).toBe(false);
  });

  it('uploads nothing until asked', async () => {
    const tree = await mount();
    await press(tree, /Choose photos/);
    choose('a', 'b');
    await act(async () => {});

    expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
    expect(ImportApi.createBatch).not.toHaveBeenCalled();
  });

  describe('running the import', () => {
    // 080 T021: the person chose a and b in the chooser, then pressed Import.
    // 080 T038: Review reads its few thumbnails and the video count when it is shown; that is
    // forgotten here so the assertions below are about what the run reads.
    const run = async (...ids) => {
      const tree = await mount();
      choose(...(ids.length ? ids : ['a', 'b']));
      await act(async () => {});
      MediaLibrary.getAssetInfoAsync.mockClear();
      MediaLibrary.getAssetsAsync.mockClear();
      await press(tree, IMPORT);
      return tree;
    };

    it('reads each photograph and uploads it', async () => {
      await run();

      expect(MediaLibrary.getAssetInfoAsync).toHaveBeenCalledTimes(2);
      expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(2);
    });

    it('hands the upload a readable uri and the asset dimensions', async () => {
      // The adapter between `runPhotoImport` and `MediaApi` — previously unverified, and the
      // kind of mapping that fails silently by sending undefined.
      await run();

      const [info] = MediaApi.uploadMedia.mock.calls[0];
      expect(info.localUri).toBe('file:///a');
      expect(info.type).toBe('image');
      expect(info.filename).toBe('a.HEIC');
      expect(info.width).toBe(4032);
      expect(info.height).toBe(3024);
    });

    it('marks these as an import rather than a capture', async () => {
      await run();

      const [info] = MediaApi.uploadMedia.mock.calls[0];
      expect(info.photoMetadata.captureRoute).toBe('import');
    });

    it('sends the wall clock the file carried, unconverted', async () => {
      // FR-017 end to end through the real `buildPhotoMetadata`: a zone-less string, never a
      // Date that has picked up the phone's zone on the way.
      await run();

      const [info] = MediaApi.uploadMedia.mock.calls[0];
      expect(info.photoMetadata.takenAtLocal).toBe('2018-07-04T15:22:00');
      expect(info.photoMetadata.takenAtSource).toBe('exif.DateTimeOriginal');
    });

    it('writes the metadata to the device before uploading it', async () => {
      // The durable copy. The OS kills the app to reclaim memory and anything held only in
      // memory goes with it.
      const order = [];
      DatabaseService.savePhotoMetadata.mockImplementation(async () => { order.push('save'); });
      MediaApi.uploadMedia.mockImplementation(async (info) => {
        order.push('upload');
        return { mediaId: `media-${info.filename}` };
      });

      await run();

      expect(order.slice(0, 2)).toEqual(['save', 'upload']);
    });

    it('confirms the local row only after the server has registered it', async () => {
      // Confirming earlier is what would let the purge delete the only durable copy.
      const order = [];
      ImportApi.registerPhotos.mockImplementation(async () => {
        order.push('register');
        return { registered: 2, duplicates: 0, held: 1 };
      });
      DatabaseService.confirmPhotoMetadata.mockImplementation(async () => { order.push('confirm'); });

      await run();

      expect(order[0]).toBe('register');
      expect(order).toContain('confirm');
    });

    it('asks what an interrupted run already got through', async () => {
      await run();

      expect(ImportApi.listBatches).toHaveBeenCalledWith('in_progress');
    });

    it('reports what became of them', async () => {
      const tree = await run();

      expect(shows(tree, /1 entries created/)).toBe(true);
      expect(shows(tree, /1 waiting for a date/)).toBe(true);
    });

    it('says why nothing happened when the server refuses', async () => {
      ImportApi.createBatch.mockRejectedValue(new Error('no journal like that'));
      const tree = await run();

      expect(shows(tree, /no journal like that/)).toBe(true);
    });

    // 080 T021. Replaces "walks the library by cursor rather than asking for page one
    // forever": there is no walk. Exactly the chosen ids are read and uploaded (SC-002).
    it('uploads exactly the chosen photographs and nothing else', async () => {
      await run('b', 'd');

      expect(MediaLibrary.getAssetInfoAsync.mock.calls.map(([id]) => id)).toEqual(['b', 'd']);
      expect(MediaApi.uploadMedia.mock.calls.map(([info]) => info.filename)).toEqual(['b.HEIC', 'd.HEIC']);
      expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
    });

    // 080 T021. Replaces "asks the library for photographs only, oldest first": the import asks
    // the library for nothing but the chosen photographs' own details (the chooser lists
    // photographs only, libraryIndex.test.js), uploads each as a photograph, in the order given.
    it('uploads each chosen photograph as a photograph, in the order chosen', async () => {
      await run('c', 'a', 'b');

      expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
      expect(MediaApi.uploadMedia.mock.calls.map(([info]) => info.type)).toEqual(['image', 'image', 'image']);
      expect(MediaApi.uploadMedia.mock.calls.map(([info]) => info.filename)).toEqual(['c.HEIC', 'a.HEIC', 'b.HEIC']);
    });

    it('counts a chosen photograph deleted since it was chosen, and imports the rest', async () => {
      // FR-033: the library answers null for an id it no longer holds.
      MediaLibrary.getAssetInfoAsync.mockImplementation(async (id) => (
        id === 'gone' ? null : { ...asset(id), localUri: `file:///${id}`, exif: {} }
      ));
      const tree = await run('a', 'gone', 'b');

      expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(2);
      expect(shows(tree, /1 could not be read or uploaded/)).toBe(true);
    });
  });

  /*
   * 052, User Story 1: "Find the people in your photos?" before an import (FR-002 to FR-005).
   * The choice is read on every press, before the journal is resolved or anything is uploaded.
   */
  describe('asking about the people in the photos first', () => {
    const NEVER_CHOSE = { enabled: false, available: true, answered: false };

    // 080 T021: how a test reaches Import changes (the person chose a and b); every assertion
    // below is 052's, unchanged.
    const ready = async () => {
      const tree = await mount();
      choose('a', 'b');
      return tree;
    };

    const sheetShown = (tree) => tree.root.findAll((n) => n.props?.testID === 'find-people-sheet').length > 0;
    const byTestId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === 'function')[0];
    const tap = async (tree, id) => { await act(async () => { byTestId(tree, id).props.onPress(); }); };
    const closeSheet = async (tree) => {
      const modal = tree.root.findAll((n) => n.props?.testID === 'find-people-modal')[0];
      await act(async () => { modal.props.onRequestClose(); });
    };
    const imported = () => expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(2);
    const nothingImported = () => {
      expect(resolveImportJournal).not.toHaveBeenCalled();
      expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
      expect(DatabaseService.savePhotoMetadata).not.toHaveBeenCalled();
      expect(ImportApi.createBatch).not.toHaveBeenCalled();
    };

    function deferred() {
      let resolve;
      let reject;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    }

    it('1: shows the page to somebody who never chose, and uploads nothing before the answer', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();

      await press(tree, IMPORT);

      expect(sheetShown(tree)).toBe(true);
      expect(shows(tree, /Find the people in your photos\?/)).toBe(true);
      expect(setPeopleEnabled).not.toHaveBeenCalled();
      nothingImported();
    });

    it('reads the choice before resolving or making the journal', async () => {
      const order = [];
      getPeopleSettings.mockImplementation(async () => { order.push('settings'); return NEVER_CHOSE; });
      resolveImportJournal.mockImplementation(async () => { order.push('journal'); return { id: 'j1', name: 'Family' }; });
      const tree = await ready();

      await press(tree, IMPORT);
      expect(order).toEqual(['settings']);

      await tap(tree, 'find-people-not-now');
      expect(order).toEqual(['settings', 'journal']);
    });

    it('2: "Yes, find them" is saved first, then the import starts', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const order = [];
      setPeopleEnabled.mockImplementation(async (enabled) => { order.push(`save ${enabled}`); return {}; });
      resolveImportJournal.mockImplementation(async () => { order.push('journal'); return { id: 'j1', name: 'Family' }; });
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-yes');

      expect(setPeopleEnabled).toHaveBeenCalledWith(true);
      expect(order).toEqual(['save true', 'journal']);
      expect(sheetShown(tree)).toBe(false);
      imported();
    });

    it('3: "Not now" is saved as off and the import runs', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-not-now');

      expect(setPeopleEnabled).toHaveBeenCalledWith(false);
      expect(sheetShown(tree)).toBe(false);
      imported();
    });

    it('3: "Not now" whose save fails still imports', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      setPeopleEnabled.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-not-now');

      expect(sheetShown(tree)).toBe(false);
      imported();
      expect(shows(tree, /boom/)).toBe(false);
    });

    it.each([
      ['turned on', { enabled: true, available: true, answered: true }],
      ['left off', { enabled: false, available: true, answered: true }],
    ])('4: no page for somebody who already chose (%s)', async (_label, settings) => {
      getPeopleSettings.mockResolvedValue(settings);
      const tree = await ready();

      await press(tree, IMPORT);

      expect(sheetShown(tree)).toBe(false);
      expect(setPeopleEnabled).not.toHaveBeenCalled();
      imported();
    });

    it('reads the choice on every press, nothing cached', async () => {
      const tree = await ready();

      await press(tree, IMPORT);
      await press(tree, IMPORT);

      expect(getPeopleSettings).toHaveBeenCalledTimes(2);
    });

    it('5: closing the page without choosing saves nothing, imports nothing, and the next press asks again', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();

      await press(tree, IMPORT);
      await closeSheet(tree);

      expect(sheetShown(tree)).toBe(false);
      expect(setPeopleEnabled).not.toHaveBeenCalled();
      nothingImported();

      await press(tree, IMPORT);
      expect(getPeopleSettings).toHaveBeenCalledTimes(2);
      expect(sheetShown(tree)).toBe(true);
    });

    it('T014: the open question counts as busy for the 049 refresh, and lets go when closed', async () => {
      const { isBusy, reasons, resetForTests } = require('../../services/busyRegistry');
      resetForTests();
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();
      expect(isBusy()).toBe(false);
      await press(tree, IMPORT);
      expect(sheetShown(tree)).toBe(true);
      expect(reasons()).toContain('asking');
      await closeSheet(tree);
      expect(isBusy()).toBe(false);
      resetForTests();
    });

    it('6: no page when finding people is not available; the import runs', async () => {
      getPeopleSettings.mockResolvedValue({ enabled: false, available: false, answered: false });
      const tree = await ready();

      await press(tree, IMPORT);

      expect(sheetShown(tree)).toBe(false);
      imported();
    });

    it('7: when the choice cannot be read, nothing is imported and the person is told', async () => {
      getPeopleSettings.mockRejectedValue(Object.assign(new Error('internal detail'), { status: 503 }));
      const tree = await ready();

      await press(tree, IMPORT);

      expect(sheetShown(tree)).toBe(false);
      expect(shows(tree, /^We couldn't check just now\. Try again\.$/)).toBe(true);
      expect(shows(tree, /internal detail/)).toBe(false);
      nothingImported();

      // Pressing again tries again.
      getPeopleSettings.mockResolvedValue({ enabled: false, available: true, answered: true });
      await press(tree, IMPORT);
      expect(shows(tree, /We couldn't check just now/)).toBe(false);
      imported();
    });

    it('8: a failed "Yes" keeps the page, says so, offers both buttons, and imports nothing', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      setPeopleEnabled.mockRejectedValue(Object.assign(new Error('internal detail'), { status: 500 }));
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-yes');

      expect(sheetShown(tree)).toBe(true);
      expect(shows(tree, /^We couldn't turn it on\. Try again\.$/)).toBe(true);
      expect(shows(tree, /internal detail/)).toBe(false);
      expect(byTestId(tree, 'find-people-yes').props.disabled).toBe(false);
      expect(byTestId(tree, 'find-people-not-now').props.disabled).toBe(false);
      nothingImported();

      // And trying again works.
      setPeopleEnabled.mockResolvedValue({});
      await tap(tree, 'find-people-yes');
      expect(sheetShown(tree)).toBe(false);
      imported();
    });

    it('a "Yes" refused because finding people is not available (409) closes the page and imports', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      setPeopleEnabled.mockRejectedValue(Object.assign(new Error('conflict'), { status: 409 }));
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-yes');

      expect(sheetShown(tree)).toBe(false);
      expect(shows(tree, /couldn't turn it on/)).toBe(false);
      imported();
    });

    it('the buttons are disabled while the answer is being saved', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const save = deferred();
      setPeopleEnabled.mockReturnValue(save.promise);
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-yes');

      expect(byTestId(tree, 'find-people-yes').props.disabled).toBe(true);
      await tap(tree, 'find-people-not-now');
      expect(setPeopleEnabled).toHaveBeenCalledTimes(1);

      await act(async () => { save.resolve({}); });
      imported();
    });

    it('a second press while the check is running does nothing', async () => {
      const read = deferred();
      getPeopleSettings.mockReturnValue(read.promise);
      const tree = await ready();
      const importButton = pressable(tree, IMPORT);

      await act(async () => { importButton.props.onPress(); });
      await act(async () => { importButton.props.onPress(); });
      expect(getPeopleSettings).toHaveBeenCalledTimes(1);

      await act(async () => { read.resolve({ enabled: false, available: true, answered: true }); });
      await act(async () => {});
      expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(2);
      expect(resolveImportJournal).toHaveBeenCalledTimes(1);
    });

    it('a second press while the page is open does nothing', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();
      const importButton = pressable(tree, IMPORT);

      await act(async () => { importButton.props.onPress(); });
      await act(async () => { importButton.props.onPress(); });

      expect(getPeopleSettings).toHaveBeenCalledTimes(1);
      nothingImported();
    });

    it('imports nothing if the signed-in person changes while the choice is being read', async () => {
      const read = deferred();
      getPeopleSettings.mockReturnValue(read.promise);
      const tree = await ready();

      await press(tree, IMPORT);
      useAuth.mockReturnValue({ user: { id: 'u2' } });
      await act(async () => { tree.update(<ImportScreen navigation={navigation} />); });
      await act(async () => { read.resolve({ enabled: false, available: true, answered: true }); });
      await act(async () => {});

      expect(sheetShown(tree)).toBe(false);
      nothingImported();
    });

    it('imports nothing if the signed-in person changes while the page is open', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const tree = await ready();

      await press(tree, IMPORT);
      expect(sheetShown(tree)).toBe(true);
      useAuth.mockReturnValue({ user: { id: 'u2' } });
      await act(async () => { tree.update(<ImportScreen navigation={navigation} />); });

      expect(sheetShown(tree)).toBe(false);
      nothingImported();
    });

    it('imports nothing if the signed-in person changes while "Yes" is being saved', async () => {
      getPeopleSettings.mockResolvedValue(NEVER_CHOSE);
      const save = deferred();
      setPeopleEnabled.mockReturnValue(save.promise);
      const tree = await ready();

      await press(tree, IMPORT);
      await tap(tree, 'find-people-yes');
      useAuth.mockReturnValue({ user: { id: 'u2' } });
      await act(async () => { tree.update(<ImportScreen navigation={navigation} />); });
      await act(async () => { save.resolve({}); });
      await act(async () => {});

      nothingImported();
    });
  });
});

/*
 * 080 T033, T034: Review on the Import screen (FR-010 to FR-014). The choice is seeded in the real
 * store the way the chooser leaves it: a Select all is a group with its ids, a tap is a single.
 */
describe('Review', () => {
  const { Modal } = require('react-native');

  /** A Select all whose ids have all arrived (or, with `loading`, are still arriving). */
  const chooseGroup = (id, { kind, label, ids, loading = false }) => {
    act(() => {
      selectionStore.update((sel) => {
        let next = selectGroup(sel, id, { kind, label, total: ids.length });
        next = addGroupIds(next, id, ids);
        return loading ? next : finishGroup(next, id);
      });
    });
  };

  const byTestId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id && typeof n.props.onPress === 'function')[0];
  const tap = async (tree, id) => { await act(async () => { byTestId(tree, id).props.onPress(); }); };
  const importButton = (tree) => tree.root.findAll((n) => n.props?.testID === 'review-import' && n.props.accessibilityRole === 'button')[0];
  const nothingWritten = () => {
    expect(resolveImportJournal).not.toHaveBeenCalled();
    expect(ImportApi.createBatch).not.toHaveBeenCalled();
    expect(ImportApi.registerPhotos).not.toHaveBeenCalled();
    expect(ImportApi.finalizeBatch).not.toHaveBeenCalled();
    expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
    expect(DatabaseService.savePhotoMetadata).not.toHaveBeenCalled();
    expect(DatabaseService.confirmPhotoMetadata).not.toHaveBeenCalled();
    expect(setPeopleEnabled).not.toHaveBeenCalled();
  };

  const reviewWithYearAndSingle = async () => {
    const tree = await mount();
    chooseGroup('year:2025', { kind: 'year', label: '2025', ids: ['a', 'b', 'c'] });
    choose('z');
    await act(async () => {});
    return tree;
  };

  it('shows the groups with counts, the total, the journal and "Import N photographs"', async () => {
    const tree = await reviewWithYearAndSingle();

    expect(shows(tree, /^Review$/)).toBe(true);
    expect(shows(tree, /^Year 2025$/)).toBe(true);
    expect(shows(tree, /^3 photographs$/)).toBe(true);
    expect(shows(tree, /^1 single photograph$/)).toBe(true);
    expect(shows(tree, /^4 photographs$/)).toBe(true);
    expect(shows(tree, /will be imported into Family\./)).toBe(true);
    expect(shows(tree, /^Import 4 photographs$/)).toBe(true);
  });

  it('repeats how many videos will not be imported', async () => {
    const tree = await reviewWithYearAndSingle();

    expect(shows(tree, /^37 videos will not be imported\.$/)).toBe(true);
  });

  it('✕ on a group removes it and the total updates (FR-011)', async () => {
    const tree = await reviewWithYearAndSingle();

    await tap(tree, 'review-remove-year:2025');

    expect(shows(tree, /Year 2025/)).toBe(false);
    expect(shows(tree, /^Import 1 photograph$/)).toBe(true);
    expect(chosenIds(selectionStore.getSelection())).toEqual(['z']);
  });

  it('removing everything leaves Review for Import home', async () => {
    const tree = await reviewWithYearAndSingle();

    await tap(tree, 'review-remove-year:2025');
    await tap(tree, 'review-remove-singles');

    expect(shows(tree, /^Review$/)).toBe(false);
    expect(shows(tree, IMPORT)).toBe(false);
    expect(shows(tree, /^Choose photos$/)).toBe(true);
  });

  it('a photograph held by two groups is counted, and imported, once (FR-005)', async () => {
    const tree = await mount();
    chooseGroup('year:2025', { kind: 'year', label: '2025', ids: ['a', 'b'] });
    chooseGroup('album:lisbon', { kind: 'album', label: 'Lisbon trip', ids: ['b', 'c'] });
    await act(async () => {});

    expect(shows(tree, /^Import 3 photographs$/)).toBe(true);

    await press(tree, IMPORT);
    expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(3);
  });

  it('"See all" opens every chosen photograph as a full page, not a popup, and Back returns', async () => {
    const tree = await reviewWithYearAndSingle();

    await tap(tree, 'review-see-all');
    await act(async () => {});

    expect(shows(tree, /^Chosen photos$/)).toBe(true);
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
    ['z', 'a', 'b', 'c'].forEach((id) => {
      expect(tree.root.findAll((n) => n.props?.testID === `photo-${id}`).length).toBeGreaterThan(0);
    });
    expect(shows(tree, IMPORT)).toBe(false);

    await tap(tree, 'chosen-back');
    expect(shows(tree, /^Chosen photos$/)).toBe(false);
    expect(shows(tree, /^Import 4 photographs$/)).toBe(true);
  });

  it('the system back on "See all" returns to Review rather than leaving Import', async () => {
    const tree = await reviewWithYearAndSingle();
    await tap(tree, 'review-see-all');

    const listeners = navigation.addListener.mock.calls.filter(([name]) => name === 'beforeRemove');
    const event = { preventDefault: jest.fn() };
    await act(async () => { listeners[listeners.length - 1][1](event); });

    expect(event.preventDefault).toHaveBeenCalled();
    expect(shows(tree, /^Chosen photos$/)).toBe(false);
    expect(shows(tree, /^Review$/)).toBe(true);
  });

  it('"Change choice" returns to the chooser with the ticks kept (FR-011, FR-006)', async () => {
    const tree = await reviewWithYearAndSingle();
    const before = selectionStore.getSelection();

    await press(tree, /Change choice/);

    expect(navigation.navigate).toHaveBeenCalledWith('ChoosePhotos');
    expect(selectionStore.getSelection()).toBe(before);
    expect(chosenIds(selectionStore.getSelection()).sort()).toEqual(['a', 'b', 'c', 'z']);
  });

  it('opening Review, See all, Change choice and leaving writes nothing (FR-013)', async () => {
    const tree = await reviewWithYearAndSingle();
    await tap(tree, 'review-see-all');
    await act(async () => {});
    await tap(tree, 'chosen-back');
    await press(tree, /Change choice/);
    act(() => tree.unmount());
    mounted.splice(mounted.indexOf(tree), 1);

    nothingWritten();
    expect(getPeopleSettings).not.toHaveBeenCalled();
    // Only reads: the thumbnails, without fetching anything from the network.
    MediaLibrary.getAssetInfoAsync.mock.calls.forEach(([, options]) => {
      expect(options).toEqual({ shouldDownloadFromNetwork: false });
    });
  });

  it('holds Import while a Select all is still gathering, so a partial choice is never imported', async () => {
    const tree = await mount();
    chooseGroup('year:2025', { kind: 'year', label: '2025', ids: ['a', 'b'], loading: true });
    await act(async () => {});

    expect(importButton(tree).props.disabled).toBe(true);
    expect(shows(tree, /Still gathering your photographs/)).toBe(true);
    await act(async () => { importButton(tree).props.onPress?.(); });
    expect(getPeopleSettings).not.toHaveBeenCalled();
    nothingWritten();

    act(() => { selectionStore.update((sel) => finishGroup(sel, 'year:2025')); });
    expect(importButton(tree).props.disabled).toBe(false);
    expect(shows(tree, /Still gathering/)).toBe(false);
  });

  // T034 (FR-014): the 052 question still comes first, now reached from Review's button.
  it('Import on Review asks "Find the people in your photos?" first for somebody who never chose', async () => {
    getPeopleSettings.mockResolvedValue({ enabled: false, available: true, answered: false });
    const tree = await reviewWithYearAndSingle();

    await press(tree, /^Import 4 photographs$/);

    expect(shows(tree, /Find the people in your photos\?/)).toBe(true);
    nothingWritten();

    await tap(tree, 'find-people-not-now');
    expect(setPeopleEnabled).toHaveBeenCalledWith(false);
    expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(4);
  });
});

describe('ImportScreen in a phone browser (076 T027)', () => {
  it('says the library cannot be scanned and to pick a photo instead, without asking for it', async () => {
    const { Platform } = require('react-native');
    const restore = jest.replaceProperty(Platform, 'OS', 'web');
    try {
      const tree = await mount();
      await press(tree, /Choose photos/);
      expect(shows(tree, /choose a photo instead/i)).toBe(true);
      expect(MediaLibrary.requestPermissionsAsync).not.toHaveBeenCalled();
      // 080: the chooser needs the phone's library, so a browser is not sent to it.
      expect(navigation.navigate).not.toHaveBeenCalled();
    } finally {
      restore.restore();
    }
  });
});

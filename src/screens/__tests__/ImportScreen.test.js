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
  default: {
    savePhotoMetadata: jest.fn(),
    confirmPhotoMetadata: jest.fn(),
    // 080 US4: the unfinished import, remembered per person (a fake store in beforeEach).
    saveImportContinue: jest.fn(),
    readImportContinue: jest.fn(),
    dropImportContinued: jest.fn(),
    clearImportContinue: jest.fn(),
  },
}));
// 080 US4: the continue offer is pull-only. The app has no notifications dependency; this stands
// in so a reminder scheduled by the import would be seen.
jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: jest.fn(), presentNotificationAsync: jest.fn(),
}), { virtual: true });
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
import { ImportRunProvider } from '../../context/ImportRunContext';
import { stoppedMessage, continueLabel, FINISH_IMPORT_LABEL } from '../../utils/importWording';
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

// 080 T045: the run lives in ImportRunContext, above the screen, as App.js mounts it.
const screen = () => <ImportRunProvider><ImportScreen navigation={navigation} /></ImportRunProvider>;

async function mount() {
  let tree;
  await act(async () => { tree = createTracked(screen()); });
  await act(async () => {});
  return tree;
}

/** What the chooser leaves behind (080): the person ticked these photographs. */
const choose = (...ids) => {
  act(() => { selectionStore.update((sel) => ids.reduce((s, id) => tick(s, id), sel)); });
};

const asset = (id) => ({ id, filename: `${id}.HEIC`, mediaType: 'photo', width: 4032, height: 3024 });

/*
 * The device's unfinished-import store (080 US4), standing in for DatabaseService's four calls
 * with the same rules as ImportRunContext.test.js: per person, a save replaces, `left` is the
 * number of ids still held, a drop removes only the ids given, a clear removes the record.
 */
let continueStore;
const remember = (userId, ids, total, journalId) => {
  continueStore.set(userId, { ids: new Set(ids), total, journalId });
};
function fakeContinueStore() {
  continueStore = new Map();
  DatabaseService.saveImportContinue.mockImplementation(async (userId, ids, total, journalId) => {
    remember(userId, ids, total, journalId);
  });
  DatabaseService.readImportContinue.mockImplementation(async (userId) => {
    const r = continueStore.get(userId);
    return r ? { left: r.ids.size, total: r.total, journalId: r.journalId, ids: [...r.ids] } : null;
  });
  DatabaseService.dropImportContinued.mockImplementation(async (userId, ids) => {
    const r = continueStore.get(userId);
    if (r) ids.forEach((id) => r.ids.delete(id));
  });
  DatabaseService.clearImportContinue.mockImplementation(async (userId) => { continueStore.delete(userId); });
}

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
  fakeContinueStore();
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

    // 080 T045: a finished run clears the choice, so the second press is on a second choice.
    it('reads the choice on every press, nothing cached', async () => {
      const tree = await ready();

      await press(tree, IMPORT);
      choose('a', 'b');
      await act(async () => {});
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
      await act(async () => { tree.update(screen()); });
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
      await act(async () => { tree.update(screen()); });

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
      await act(async () => { tree.update(screen()); });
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

/*
 * 080 T041, T045: the run read from ImportRunContext (FR-015 to FR-019, US3). Uploads are held
 * here until a test lets each one finish, so the screen can be looked at part-way.
 */
describe('Importing and Stopped', () => {
  let uploads;

  function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  }

  // The run is a chain of awaits; a few empty acts let it get as far as it can.
  const settle = async () => {
    for (let i = 0; i < 8; i += 1) await act(async () => {});
  };
  const finishUpload = async (index) => {
    await act(async () => { uploads[index](); });
    await settle();
  };
  const byTestId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id);
  const stopButton = (tree) => byTestId(tree, 'import-stop').find((n) => typeof n.props.onPress === 'function');
  const chosenNow = () => chosenIds(selectionStore.getSelection());

  const startImport = async (...ids) => {
    const tree = await mount();
    choose(...ids);
    await act(async () => {});
    await press(tree, IMPORT);
    await settle();
    return tree;
  };

  beforeEach(() => {
    uploads = [];
    MediaApi.uploadMedia.mockImplementation((info) => new Promise((resolve) => {
      uploads.push(() => resolve({ mediaId: `media-${info.filename}` }));
    }));
  });

  it('while uploading shows "Uploading N of M", a bar, the keep-open line and Stop (FR-015, US3.1)', async () => {
    const tree = await startImport('a', 'b', 'c');

    // FR-015: the number uploaded, so it starts at none.
    expect(shows(tree, /^Uploading 0 of 3$/)).toBe(true);
    expect(byTestId(tree, 'import-progress-bar').length).toBeGreaterThan(0);
    expect(shows(tree, /Keep FootPrint open/)).toBe(true);
    expect(stopButton(tree)).toBeTruthy();
    expect(shows(tree, /^Stop$/)).toBe(true);
    // The run is on screen in Review's place.
    expect(shows(tree, IMPORT)).toBe(false);

    await finishUpload(0);
    expect(shows(tree, /^Uploading 1 of 3$/)).toBe(true);
  });

  it('the line and the bar count photographs uploaded, not started: neither is full while the last one uploads', async () => {
    const tree = await startImport('a', 'b');
    await finishUpload(0);

    expect(shows(tree, /^Uploading 1 of 2$/)).toBe(true);
    const [fill] = byTestId(tree, 'import-progress-fill');
    expect(StyleSheetFlatten(fill.props.style).width).toBe('50%');
    expect(stopButton(tree)).toBeTruthy();
  });

  it('during grouping shows "Grouping — N entries so far" and no Stop (Question 14)', async () => {
    const page = deferred();
    ImportApi.finalizeBatch
      .mockResolvedValueOnce({ entriesCreated: 2, photosRemaining: 5, hasMore: true })
      .mockReturnValueOnce(page.promise);
    const tree = await startImport('a', 'b');
    await finishUpload(0);
    await finishUpload(1);

    expect(shows(tree, /^Grouping — 2 entries so far$/)).toBe(true);
    expect(stopButton(tree)).toBeUndefined();
    expect(shows(tree, /^Stop$/)).toBe(false);

    await act(async () => { page.resolve({ entriesCreated: 1, photosRemaining: 0, hasMore: false }); });
    await settle();
    expect(shows(tree, /^3 entries created$/)).toBe(true);
  });

  it('after a stop says "Stopped." with the counts and offers "Choose photos again" (FR-017, US3.3)', async () => {
    ImportApi.registerPhotos.mockResolvedValue({ registered: 1, duplicates: 0, held: 0 });
    const tree = await startImport('a', 'b', 'c');

    await act(async () => { stopButton(tree).props.onPress(); });
    await finishUpload(0);

    // The photograph in flight finished; no other started; what arrived was grouped.
    expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(1);
    expect(ImportApi.registerPhotos).toHaveBeenCalledTimes(1);
    expect(ImportApi.finalizeBatch).toHaveBeenCalled();
    const message = stoppedMessage({ imported: 1, total: 3, entries: 1 });
    expect(message.startsWith('Stopped.')).toBe(true);
    expect(shows(tree, new RegExp(`^${message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`))).toBe(true);
    expect(shows(tree, /entries created$/)).toBe(false);

    await press(tree, /^Choose photos again$/);
    expect(navigation.navigate).toHaveBeenCalledWith('ChoosePhotos');
  });

  it('"Stopped." comes from the run\'s result: a stop during the last photograph finishes normally', async () => {
    const tree = await startImport('a');

    await act(async () => { stopButton(tree).props.onPress(); });
    await finishUpload(0);

    expect(shows(tree, /^Stopped\./)).toBe(false);
    expect(shows(tree, /^Done$/)).toBe(true);
    expect(shows(tree, /^1 entries created$/)).toBe(true);
  });

  it('a normal finish shows today\'s summary lines (US3.7)', async () => {
    MediaLibrary.getAssetInfoAsync.mockImplementation(async (id) => (
      id === 'gone' ? null : { ...asset(id), localUri: `file:///${id}`, exif: {} }
    ));
    ImportApi.registerPhotos.mockResolvedValue({ registered: 2, duplicates: 1, held: 1 });
    const tree = await startImport('a', 'gone', 'b');
    await finishUpload(0);
    await finishUpload(1);

    expect(shows(tree, /^Done$/)).toBe(true);
    expect(shows(tree, /^1 entries created$/)).toBe(true);
    expect(shows(tree, /^1 already in your library$/)).toBe(true);
    expect(shows(tree, /^1 waiting for a date$/)).toBe(true);
    expect(shows(tree, /^1 could not be read or uploaded$/)).toBe(true);
    expect(shows(tree, /^Stopped\./)).toBe(false);
  });

  it('a second press of Stop does nothing extra (FR-018, US3.4)', async () => {
    const tree = await startImport('a', 'b', 'c');
    const stop = stopButton(tree);

    await act(async () => { stop.props.onPress(); stop.props.onPress(); });
    expect(stopButton(tree).props.disabled).toBe(true);
    expect(shows(tree, /^Stopping…$/)).toBe(true);
    await act(async () => { stopButton(tree).props.onPress(); });
    await finishUpload(0);

    expect(MediaApi.uploadMedia).toHaveBeenCalledTimes(1);
    expect(shows(tree, /^Stopped\. 1 of 3 photographs/)).toBe(true);
  });

  it('a second press of Import does nothing extra, also while the journal is being settled (FR-018, US3.4)', async () => {
    const journal = deferred();
    resolveImportJournal.mockReturnValue(journal.promise);
    const tree = await mount();
    choose('a', 'b');
    await act(async () => {});
    const onImport = pressable(tree, IMPORT).props.onPress;

    await act(async () => { onImport(); onImport(); });
    // Held while the journal is settled; a press reaching it then is refused all the same.
    expect(shows(tree, IMPORT)).toBe(false);
    await act(async () => { onImport(); });
    await act(async () => { journal.resolve({ id: 'j1', name: 'Family' }); });
    await settle();

    expect(resolveImportJournal).toHaveBeenCalledTimes(1);
    expect(ImportApi.createBatch).toHaveBeenCalledTimes(1);
    expect(shows(tree, /^Uploading 0 of 2$/)).toBe(true);
  });

  it('leaving Import does not stop the run, and coming back shows its progress (FR-019, US3.5)', async () => {
    const tree = await startImport('a', 'b', 'c');
    const listener = navigation.addListener.mock.calls.filter(([name]) => name === 'beforeRemove').pop()[1];
    const event = { preventDefault: jest.fn() };
    act(() => listener(event));
    expect(event.preventDefault).not.toHaveBeenCalled();

    await act(async () => { tree.update(<ImportRunProvider>{null}</ImportRunProvider>); });
    await finishUpload(0);
    expect(chosenNow()).toEqual(['a', 'b', 'c']); // a run is going: the choice is not dropped

    await act(async () => { tree.update(screen()); });
    expect(shows(tree, /^Uploading 1 of 3$/)).toBe(true);
    expect(stopButton(tree)).toBeTruthy();
  });

  it('a run that ends while the person is away has its choice cleared on return', async () => {
    const tree = await startImport('a', 'b');
    await act(async () => { tree.update(<ImportRunProvider>{null}</ImportRunProvider>); });
    await finishUpload(0);
    await finishUpload(1);

    await act(async () => { tree.update(screen()); });
    await settle();

    expect(chosenNow()).toEqual([]);
    expect(shows(tree, /^1 entries created$/)).toBe(true);
  });

  it('clears the choice when a run finishes', async () => {
    const tree = await startImport('a', 'b');
    await finishUpload(0);
    await finishUpload(1);

    expect(chosenNow()).toEqual([]);
    expect(shows(tree, /^Choose photos$/)).toBe(true);
  });

  it("a previous run's 'Done' summary does not show under a new choice's Review", async () => {
    const tree = await startImport('a', 'b');
    await finishUpload(0);
    await finishUpload(1);
    expect(shows(tree, /^Done$/)).toBe(true);

    choose('c');
    await act(async () => {});

    expect(shows(tree, /^Review$/)).toBe(true);
    expect(shows(tree, /^Import 1 photograph$/)).toBe(true);
    expect(shows(tree, /^Done$/)).toBe(false);
    expect(shows(tree, /entries created$/)).toBe(false);
  });

  it("a previous stop's message does not show under a new choice's Review", async () => {
    const tree = await startImport('a', 'b', 'c');
    await act(async () => { stopButton(tree).props.onPress(); });
    await finishUpload(0);
    expect(shows(tree, /^Stopped\./)).toBe(true);

    choose('d');
    await act(async () => {});

    expect(shows(tree, /^Review$/)).toBe(true);
    expect(shows(tree, /^Stopped\./)).toBe(false);
  });

  it('clears the choice when a run is stopped', async () => {
    const tree = await startImport('a', 'b', 'c');
    await act(async () => { stopButton(tree).props.onPress(); });
    await finishUpload(0);

    expect(chosenNow()).toEqual([]);
  });

  it('clears the choice when the person leaves Import with nothing started (the route is removed)', async () => {
    await mount();
    choose('a', 'b');
    await act(async () => {});
    const listener = navigation.addListener.mock.calls.filter(([name]) => name === 'beforeRemove').pop()[1];
    const event = { preventDefault: jest.fn() };

    act(() => listener(event));

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(chosenNow()).toEqual([]);
  });

  it('clears the choice when the person goes back from Import with nothing started', async () => {
    // Import home's own back: a Select all whose photographs have not arrived yet counts nothing,
    // so Import home shows; leaving drops it, and stops its gathering.
    const cancel = jest.fn();
    const tree = await mount();
    act(() => {
      selectionStore.update((sel) => selectGroup(sel, 'year:2025', { kind: 'year', label: '2025', total: 3 }));
      selectionStore.setGroupCancel('year:2025', cancel);
    });
    await act(async () => {});
    expect(shows(tree, /^Choose photos$/)).toBe(true);

    const back = byTestId(tree, 'import-back').find((n) => typeof n.props.onPress === 'function');
    await act(async () => { back.props.onPress(); });

    expect(navigation.goBack).toHaveBeenCalled();
    expect(selectionStore.getSelection().groups.size).toBe(0);
    expect(cancel).toHaveBeenCalled();
  });

  it('keeps the choice when Import opens the chooser and comes back (FR-006)', async () => {
    const tree = await mount();
    choose('a', 'b');
    await act(async () => {});

    await press(tree, /Change choice/);
    await act(async () => {});

    expect(navigation.navigate).toHaveBeenCalledWith('ChoosePhotos');
    expect(chosenNow()).toEqual(['a', 'b']);
  });

  it('keeps the choice when the system back closes "See all"', async () => {
    const tree = await mount();
    choose('a', 'b');
    await act(async () => {});
    await act(async () => { byTestId(tree, 'review-see-all').find((n) => typeof n.props.onPress === 'function').props.onPress(); });
    const listener = navigation.addListener.mock.calls.filter(([name]) => name === 'beforeRemove').pop()[1];
    const event = { preventDefault: jest.fn() };

    await act(async () => { listener(event); });

    expect(event.preventDefault).toHaveBeenCalled();
    expect(chosenNow()).toEqual(['a', 'b']);
  });

  it('says plainly when an unfinished import has to be finished first, and keeps the choice', async () => {
    ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
    ImportApi.finalizeBatch.mockRejectedValue(new Error('server down'));
    const tree = await startImport('a', 'b');

    expect(shows(tree, /^The unfinished import has to be finished before a new one can start\.$/)).toBe(true);
    expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
    expect(chosenNow()).toEqual(['a', 'b']);
    expect(shows(tree, IMPORT)).toBe(true);
  });
});

/*
 * 080 T050, T051 (the screen's half), T055: the continue offer and "Finish your import"
 * (FR-022 to FR-024, FR-036, US4). The remembered import is the fake store above; the run is the
 * real ImportRunProvider and runner. Uploads are held until a test lets each one finish.
 */
describe('Continue and Finish', () => {
  let uploads;

  const settle = async () => {
    for (let i = 0; i < 8; i += 1) await act(async () => {});
  };
  const finishUpload = async (index) => {
    await act(async () => { uploads[index](); });
    await settle();
  };
  const byTestId = (tree, id) => tree.root.findAll((n) => n.props?.testID === id);
  const stopButton = (tree) => byTestId(tree, 'import-stop').find((n) => typeof n.props.onPress === 'function');
  const chosenNow = () => chosenIds(selectionStore.getSelection());
  const exactly = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  const CONTINUE = /^Continue your import — /;
  const uploadedNames = () => MediaApi.uploadMedia.mock.calls.map(([info]) => info.filename);

  const mountAndRead = async () => {
    const tree = await mount();
    await settle();
    return tree;
  };

  beforeEach(() => {
    uploads = [];
    MediaApi.uploadMedia.mockImplementation((info) => new Promise((resolve) => {
      uploads.push(() => resolve({ mediaId: `media-${info.filename}` }));
    }));
  });

  describe('Continue (T050)', () => {
    it('with an unfinished import Import home offers "Continue your import — N left" beside "Choose photos" (FR-022, US4.1)', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      const tree = await mountAndRead();

      expect(shows(tree, exactly(continueLabel(2)))).toBe(true);
      expect(shows(tree, /^You have an import to finish$/)).toBe(true);
      expect(shows(tree, /^2 of 3 photographs are left\. The ones already uploaded will not be sent again\.$/)).toBe(true);
      expect(shows(tree, /^Choose photos$/)).toBe(true);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
    });

    it('Continue starts the run with the remembered photographs only, into the remembered journal (US4.2)', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      const tree = await mountAndRead();

      await press(tree, CONTINUE);
      await settle();

      expect(shows(tree, /^Uploading 0 of 2$/)).toBe(true);
      expect(resolveImportJournal).not.toHaveBeenCalled();
      expect(ImportApi.createBatch).toHaveBeenCalledWith('j9');
      await finishUpload(0);
      await finishUpload(1);
      expect(uploadedNames().sort()).toEqual(['b.HEIC', 'c.HEIC']);
      // Complete: the record is forgotten and the offer is gone.
      expect(continueStore.has('u1')).toBe(false);
      expect(shows(tree, CONTINUE)).toBe(false);
      expect(shows(tree, /^Done$/)).toBe(true);
    });

    it('with no unfinished import there is no offer (US4.4)', async () => {
      const tree = await mountAndRead();

      expect(shows(tree, CONTINUE)).toBe(false);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
      expect(shows(tree, /You have an import to finish/)).toBe(false);
      expect(shows(tree, /^Choose photos$/)).toBe(true);
    });

    it('after an import finishes, no offer is shown (US4.4)', async () => {
      const tree = await mountAndRead();
      choose('a', 'b');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();
      await finishUpload(0);
      await finishUpload(1);

      expect(shows(tree, CONTINUE)).toBe(false);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
    });

    it('after a stop the Stopped view offers "Continue your import — K left" above "Choose photos again"', async () => {
      ImportApi.registerPhotos.mockResolvedValue({ registered: 1, duplicates: 0, held: 0 });
      const tree = await mountAndRead();
      choose('a', 'b', 'c');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();
      await act(async () => { stopButton(tree).props.onPress(); });
      await finishUpload(0);

      expect(shows(tree, /^Import stopped$/)).toBe(true);
      expect(shows(tree, exactly(stoppedMessage({ imported: 1, total: 3, entries: 1 })))).toBe(true);
      const all = texts(tree);
      const offer = all.findIndex((t) => t === continueLabel(2));
      expect(offer).toBeGreaterThan(-1);
      expect(all.indexOf('Choose photos again')).toBeGreaterThan(offer);
    });

    it('the Stopped message after a continue counts the whole choice: N of M, M the remembered total', async () => {
      ImportApi.registerPhotos.mockResolvedValue({ registered: 1, duplicates: 0, held: 0 });
      remember('u1', ['b', 'c', 'd'], 5, 'j9');
      const tree = await mountAndRead();
      await press(tree, CONTINUE);
      await settle();
      await act(async () => { stopButton(tree).props.onPress(); });
      await finishUpload(0);

      // 2 of 5 were uploaded before this run, 1 during it: 3 of 5, 2 left.
      expect(shows(tree, exactly(stoppedMessage({ imported: 3, total: 5, entries: 1 })))).toBe(true);
      expect(shows(tree, exactly(continueLabel(2)))).toBe(true);
    });

    it('the offer is pull-only: nothing is scheduled to remind the person', async () => {
      const Notifications = require('expo-notifications');
      remember('u1', ['b', 'c'], 3, 'j9');
      const tree = await mountAndRead();
      await press(tree, CONTINUE);
      await settle();
      await act(async () => { stopButton(tree).props.onPress(); });
      await finishUpload(0);
      act(() => tree.unmount());
      mounted.splice(mounted.indexOf(tree), 1);

      expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
      expect(Notifications.presentNotificationAsync).not.toHaveBeenCalled();
    });

    it('a different signed-in person is not offered it (FR-024, US4.5)', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      useAuth.mockReturnValue({ user: { id: 'u2' } });
      const tree = await mountAndRead();

      expect(shows(tree, CONTINUE)).toBe(false);
      expect(shows(tree, /You have an import to finish/)).toBe(false);
    });

    it('the offer goes when another person signs in on the same phone (FR-024)', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      const tree = await mountAndRead();
      expect(shows(tree, exactly(continueLabel(2)))).toBe(true);

      useAuth.mockReturnValue({ user: { id: 'u2' } });
      await act(async () => { tree.update(screen()); });
      await settle();

      expect(shows(tree, CONTINUE)).toBe(false);
    });

    it('choosing again replaces the remembered list, and photographs already uploaded are still skipped (FR-023, US4.3)', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      // The earlier import's batch is still open and holds "a".
      ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
      ImportApi.listBatchPhotos.mockResolvedValue({ photos: [{ contentHash: 'hash-file:///a' }] });
      const tree = await mountAndRead();
      expect(shows(tree, exactly(continueLabel(2)))).toBe(true);

      choose('a', 'd');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();

      expect(DatabaseService.saveImportContinue).toHaveBeenCalledWith('u1', ['a', 'd'], 2, 'j1');
      await finishUpload(0);
      expect(uploadedNames()).toEqual(['d.HEIC']);
      expect(chosenNow()).toEqual([]);
      expect(shows(tree, CONTINUE)).toBe(false);
    });
  });

  describe('Finish your import (T051, the screen\'s half)', () => {
    it('when every photograph is uploaded but grouping is not complete, Import home offers "Finish your import" in the place of Continue (FR-036, US4.6)', async () => {
      remember('u1', [], 3, 'j1');
      const tree = await mountAndRead();

      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(true);
      expect(shows(tree, CONTINUE)).toBe(false);
      expect(shows(tree, /^You have an import to finish$/)).toBe(true);
      expect(shows(tree, /^All 3 photographs are uploaded\. The last step, making the entries, did not finish\. Nothing will be uploaded again\.$/)).toBe(true);
      expect(shows(tree, /^Choose photos$/)).toBe(true);
    });

    it('one tap runs only the grouping step and uploads nothing; afterwards the offer is gone, and the summary has no "undefined"', async () => {
      remember('u1', [], 3, 'j1');
      ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
      ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 2, photosRemaining: 0, hasMore: false });
      const tree = await mountAndRead();

      await press(tree, exactly(FINISH_IMPORT_LABEL));
      await settle();

      expect(ImportApi.finalizeBatch).toHaveBeenCalledWith('old');
      expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
      expect(ImportApi.createBatch).not.toHaveBeenCalled();
      expect(ImportApi.registerPhotos).not.toHaveBeenCalled();
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
      expect(continueStore.has('u1')).toBe(false);
      expect(shows(tree, /^Done$/)).toBe(true);
      expect(shows(tree, /^2 entries created$/)).toBe(true);
      expect(texts(tree).some((t) => /undefined|NaN/.test(t))).toBe(false);
    });

    it('a run whose grouping did not complete (incomplete) offers "Finish your import" afterwards', async () => {
      ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 0, photosRemaining: 1, hasMore: true });
      const tree = await mountAndRead();
      choose('a');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();
      await finishUpload(0);

      expect(shows(tree, /Some photographs are still ungrouped/)).toBe(true);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(true);
      expect(shows(tree, CONTINUE)).toBe(false);
      // The warning points at the button offered for exactly this, not at importing again.
      expect(shows(tree, /Press Finish your import to finish them/)).toBe(true);
      expect(shows(tree, /Import again/)).toBe(false);
    });

    it('with no Finish offer (the choice could not be remembered), the ungrouped warning still says to import again', async () => {
      DatabaseService.saveImportContinue.mockRejectedValueOnce(new Error('disk full'));
      ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 0, photosRemaining: 1, hasMore: true });
      const tree = await mountAndRead();
      choose('a');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();
      await finishUpload(0);

      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
      expect(shows(tree, /Import again to finish them/)).toBe(true);
    });

    it('a later import groups the open batch first, before anything is uploaded (FR-036)', async () => {
      remember('u1', [], 3, 'j1');
      ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
      const tree = await mountAndRead();
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(true);

      choose('a');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();
      await finishUpload(0);

      const firstFinalize = ImportApi.finalizeBatch.mock.invocationCallOrder[0];
      expect(ImportApi.finalizeBatch.mock.calls[0]).toEqual(['old']);
      expect(firstFinalize).toBeLessThan(MediaApi.uploadMedia.mock.invocationCallOrder[0]);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
    });

    it('a different signed-in person is not offered it (FR-024)', async () => {
      remember('u1', [], 3, 'j1');
      useAuth.mockReturnValue({ user: { id: 'u2' } });
      const tree = await mountAndRead();

      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
    });

    it('when the unfinished import has to be finished first, Review offers "Finish your import", which groups it and keeps the choice (FR-036)', async () => {
      ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
      ImportApi.finalizeBatch.mockRejectedValueOnce(new Error('server down'));
      const tree = await mountAndRead();
      choose('a', 'b');
      await act(async () => {});
      await press(tree, IMPORT);
      await settle();

      expect(shows(tree, /^The unfinished import has to be finished before a new one can start\.$/)).toBe(true);
      expect(shows(tree, IMPORT)).toBe(true);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(true);

      ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 1, photosRemaining: 0, hasMore: false });
      await press(tree, exactly(FINISH_IMPORT_LABEL));
      await settle();

      expect(ImportApi.finalizeBatch).toHaveBeenLastCalledWith('old');
      expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
      expect(chosenNow()).toEqual(['a', 'b']);
      expect(shows(tree, /^The unfinished import has to be finished/)).toBe(false);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(false);
      expect(shows(tree, IMPORT)).toBe(true);
    });

    it('when a continue finds the unfinished import has to be finished first, Import home offers "Finish your import" in its place', async () => {
      remember('u1', ['b', 'c'], 3, 'j9');
      ImportApi.listBatches.mockResolvedValue([{ batchId: 'old', status: 'in_progress' }]);
      ImportApi.finalizeBatch.mockRejectedValueOnce(new Error('server down'));
      const tree = await mountAndRead();

      await press(tree, CONTINUE);
      await settle();

      expect(shows(tree, /^The unfinished import has to be finished before a new one can start\.$/)).toBe(true);
      expect(shows(tree, exactly(FINISH_IMPORT_LABEL))).toBe(true);
      expect(shows(tree, CONTINUE)).toBe(false);

      ImportApi.finalizeBatch.mockResolvedValue({ entriesCreated: 1, photosRemaining: 0, hasMore: false });
      await press(tree, exactly(FINISH_IMPORT_LABEL));
      await settle();

      // The open batch is grouped; the two still waiting are offered again.
      expect(MediaApi.uploadMedia).not.toHaveBeenCalled();
      expect(shows(tree, exactly(continueLabel(2)))).toBe(true);
    });
  });
});

function StyleSheetFlatten(style) {
  return require('react-native').StyleSheet.flatten(style);
}

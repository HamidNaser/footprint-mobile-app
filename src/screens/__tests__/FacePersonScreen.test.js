/**
 * 052 T013 -- the phone's person screen: one person's name, their faces and their photos.
 * User Story 3 acceptance 4 (more load as she asks; tapping one opens it large) and the edge case
 * "the person is gone": told so, back to the list. Plus failed loads, rename, signed-in user change
 * and second presses.
 */
jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('../../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../api/PeopleApi', () => ({
  getPerson: jest.fn(),
  updatePerson: jest.fn(),
  getPersonPhotos: jest.fn(),
  getMediaFaces: jest.fn(),
  updateFace: jest.fn(),
  splitPerson: jest.fn(),
  getPeople: jest.fn(),
  mergePerson: jest.fn(),
  forgetPerson: jest.fn(),
}));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(), getItem: jest.fn(), removeItem: jest.fn(), multiSet: jest.fn(),
}));
jest.mock('../../components/journal/FullScreenMediaViewer', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const Viewer = (props) => ReactLib.createElement(View, { testID: 'viewer', ...props });
  return { FullScreenMediaViewer: Viewer, default: Viewer };
});
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  const focused = new Map();
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => {
        focused.set(effect, effect());
        return () => {
          const cleanup = focused.get(effect);
          focused.delete(effect);
          if (typeof cleanup === 'function') cleanup();
        };
      }, [effect]);
    },
    __refocus: () => {
      focused.forEach((cleanup, effect) => {
        if (typeof cleanup === 'function') cleanup();
        focused.set(effect, effect());
      });
    },
  };
});

import React from 'react';
import { Text, TextInput, Alert, Modal } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { __refocus } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import FacePersonScreen, {
  PERSON_GONE_TEXT,
  PERSON_LOAD_FAILED_TEXT,
  FACES_LOAD_FAILED_TEXT,
  PHOTOS_LOAD_FAILED_TEXT,
  SOME_FACES_MISSING_TEXT,
  NO_FACES_TEXT,
  NO_PHOTOS_TEXT,
  SHOW_MORE_FACES,
  SHOW_MORE_PHOTOS,
  PAGE_LIMIT,
} from '../FacePersonScreen';
import FaceTile from '../../components/people/FaceTile';
import {
  NAME_NOT_SAVED_TEXT, NO_NAME_TEXT, renamedText,
} from '../../components/people/PeopleList';
import {
  getPerson, updatePerson, getPersonPhotos, getMediaFaces, updateFace, splitPerson, getPeople,
  mergePerson, forgetPerson,
} from '../../api/PeopleApi';
import {
  confirmedText, rejectedText, movedText, countedText, FACE_CHANGE_FAILED_TEXT, SPLIT_FAILED_TEXT,
  joinedText, JOIN_FAILED_TEXT, otherGoneText, forgottenText, FORGET_PERSON_FAILED_TEXT,
  STOP_TICKING_TEXT, splitText,
} from '../../components/people/PersonCorrections';
import { reasons, resetForTests as resetBusy } from '../../services/busyRegistry';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const allText = (root) => root.findAllByType(Text).map(textOf).join('\n');
const byId = (root, id) => root.findByProps({ testID: id });
const queryId = (root, id) => root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  }
};
const apiError = (status) => Object.assign(new Error(`raw server words ${status}`), { status });
const deferred = () => {
  let resolve; let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

const SARA = { id: 'p1', name: 'Sara', status: 'named', isMe: false, faceCount: 3, photoCount: 3 };
const photo = (mediaId, takenAtLocal = '2021-08-02T15:02:11') => ({ mediaId, takenAtLocal, assignment: 'auto' });
const face = (id, personId, assignment = 'auto') => ({
  id, personId, assignment, boundingBox: { x: 0.1, y: 0.2, w: 0.3, h: 0.3 },
});

// Each photo's faces: Sara's own, plus someone else's and one rejected from Sara (both left out).
const FACES_BY_MEDIA = {
  m1: { processing: 'done', faces: [face('f1', 'p1'), face('fx', 'p2')] },
  m2: { processing: 'done', faces: [face('f2', 'p1', 'confirmed'), face('fr', 'p1', 'rejected')] },
  m3: { processing: 'done', faces: [face('f3', 'p1')] },
};

let navigation;
let root;

const mount = async (props = {}) => {
  await act(async () => {
    root = renderer.create(<FacePersonScreen navigation={navigation} route={{ params: { personId: 'p1' } }} {...props} />);
  });
  await flush();
  return root.root;
};

const facesShown = (tree) => tree.findAllByType(FaceTile).map((t) => t.props.testID);

beforeEach(() => {
  jest.clearAllMocks();
  navigation = { goBack: jest.fn(), navigate: jest.fn(), replace: jest.fn(), canGoBack: () => true };
  useAuth.mockReturnValue({ user: { id: 'u1' } });
  getPerson.mockResolvedValue(SARA);
  getPersonPhotos.mockImplementation((id, paging = {}) => Promise.resolve(
    paging.cursor ? { photos: [photo('m3')], nextCursor: null } : { photos: [photo('m1'), photo('m2')], nextCursor: 'c1' },
  ));
  getMediaFaces.mockImplementation((mediaId) => Promise.resolve(FACES_BY_MEDIA[mediaId]));
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(async () => {
  if (root) await act(async () => { root.unmount(); });
  root = null;
  Alert.alert.mockRestore?.();
});

describe('loading the person', () => {
  it('shows the name, only this person\'s faces, and the photos', async () => {
    const tree = await mount();
    expect(getPerson).toHaveBeenCalledWith('p1');
    expect(allText(tree)).toContain('Sara');
    // Faces: the website's way -- a page of the person's photos, then each photo's faces, kept to
    // this person's auto/confirmed faces.
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { limit: PAGE_LIMIT });
    expect(getMediaFaces).toHaveBeenCalledWith('m1');
    expect(getMediaFaces).toHaveBeenCalledWith('m2');
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2']);
    const f1 = tree.findAllByType(FaceTile)[0];
    expect(f1.props.mediaId).toBe('m1');
    expect(f1.props.box).toEqual(FACES_BY_MEDIA.m1.faces[0].boundingBox);
    // Photos.
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(1);
    expect(queryId(tree, 'person-photo-m2')).toHaveLength(1);
    expect(queryId(tree, 'person-photo-m3')).toHaveLength(0);
  });

  it('a person with no name is shown as having none yet', async () => {
    getPerson.mockResolvedValue({ ...SARA, name: null, status: 'unnamed' });
    const tree = await mount();
    expect(allText(tree)).toContain(NO_NAME_TEXT);
  });

  it('asks for no photos or faces of a person who did not load', async () => {
    getPerson.mockRejectedValue(apiError(500));
    const tree = await mount();
    expect(getPersonPhotos).not.toHaveBeenCalled();
    expect(getMediaFaces).not.toHaveBeenCalled();
    expect(allText(tree)).toContain(PERSON_LOAD_FAILED_TEXT);
    expect(allText(tree)).not.toContain('raw server words');
    expect(navigation.goBack).not.toHaveBeenCalled();
    // Try again reads the person again.
    getPerson.mockResolvedValue(SARA);
    await act(async () => { byId(tree, 'person-retry').props.onPress(); });
    await flush();
    expect(allText(tree)).toContain('Sara');
  });

  it('an unexpected person body is a failed load, never an empty person', async () => {
    getPerson.mockResolvedValue({ nonsense: true });
    const tree = await mount();
    expect(allText(tree)).toContain(PERSON_LOAD_FAILED_TEXT);
    expect(getPersonPhotos).not.toHaveBeenCalled();
  });
});

describe('the person is gone', () => {
  it('a 404 says so plainly and goes back to the list', async () => {
    getPerson.mockRejectedValue(apiError(404));
    await mount();
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a 404 while paging their photos goes back too', async () => {
    getPersonPhotos.mockRejectedValue(apiError(404));
    await mount();
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    // Both the faces and the photos read failed with 404: told once, back once.
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('Show more', () => {
  it('photos: the next page is asked for with the server\'s cursor and added on', async () => {
    const tree = await mount();
    expect(allText(tree)).toContain(SHOW_MORE_PHOTOS);
    await act(async () => { byId(tree, 'person-photos-more').props.onPress(); });
    await flush();
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { cursor: 'c1', limit: PAGE_LIMIT });
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(1);
    expect(queryId(tree, 'person-photo-m3')).toHaveLength(1);
    // No cursor came back: nothing more to show.
    expect(queryId(tree, 'person-photos-more')).toHaveLength(0);
    expect(allText(tree)).not.toContain(SHOW_MORE_PHOTOS);
  });

  it('faces: the next page of photos is looked through for more of their faces', async () => {
    const tree = await mount();
    expect(allText(tree)).toContain(SHOW_MORE_FACES);
    await act(async () => { byId(tree, 'person-faces-more').props.onPress(); });
    await flush();
    expect(getMediaFaces).toHaveBeenCalledWith('m3');
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2', 'person-face-f3']);
    expect(queryId(tree, 'person-faces-more')).toHaveLength(0);
    // The photos were not paged by the faces' Show more.
    expect(queryId(tree, 'person-photo-m3')).toHaveLength(0);
  });

  it('a second press while the next page is coming asks only once', async () => {
    const tree = await mount();
    const next = deferred();
    getPersonPhotos.mockImplementation(() => next.promise);
    await act(async () => {
      byId(tree, 'person-photos-more').props.onPress();
      byId(tree, 'person-photos-more').props.onPress();
    });
    expect(getPersonPhotos.mock.calls.filter((c) => c[1]?.cursor === 'c1')).toHaveLength(1);
    await act(async () => { next.resolve({ photos: [photo('m3')], nextCursor: null }); });
    await flush();
    expect(queryId(tree, 'person-photo-m3')).toHaveLength(1);
  });

  it('a cursor the same as the one sent ends the paging rather than repeating the page', async () => {
    getPersonPhotos.mockImplementation((id, paging = {}) => Promise.resolve(
      paging.cursor ? { photos: [photo('m3')], nextCursor: 'c1' } : { photos: [photo('m1')], nextCursor: 'c1' },
    ));
    const tree = await mount();
    await act(async () => { byId(tree, 'person-photos-more').props.onPress(); });
    await flush();
    expect(queryId(tree, 'person-photos-more')).toHaveLength(0);
  });
});

describe('failed loads are never "none"', () => {
  it('photos that could not load say so, with Try again, and never "no photos"', async () => {
    getPersonPhotos.mockRejectedValue(apiError(500));
    const tree = await mount();
    const text = allText(tree);
    expect(text).toContain(PHOTOS_LOAD_FAILED_TEXT);
    expect(text).toContain(FACES_LOAD_FAILED_TEXT);
    expect(text).not.toContain(NO_PHOTOS_TEXT);
    expect(text).not.toContain(NO_FACES_TEXT);
    expect(text).not.toContain('raw server words');
    // Try again reads the first page again.
    getPersonPhotos.mockResolvedValue({ photos: [photo('m1')], nextCursor: null });
    await act(async () => { byId(tree, 'person-photos-retry').props.onPress(); });
    await flush();
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(1);
    await act(async () => { byId(tree, 'person-faces-retry').props.onPress(); });
    await flush();
    expect(facesShown(tree)).toEqual(['person-face-f1']);
  });

  it('an unexpected photos body is a failed load', async () => {
    getPersonPhotos.mockResolvedValue({ photos: 'nope' });
    const tree = await mount();
    expect(allText(tree)).toContain(PHOTOS_LOAD_FAILED_TEXT);
    expect(allText(tree)).not.toContain(NO_PHOTOS_TEXT);
  });

  it('a failed next page keeps what was shown, and Try again resumes from the same cursor', async () => {
    const tree = await mount();
    getPersonPhotos.mockRejectedValueOnce(apiError(503));
    await act(async () => { byId(tree, 'person-photos-more').props.onPress(); });
    await flush();
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(1);
    expect(allText(tree)).toContain(PHOTOS_LOAD_FAILED_TEXT);
    await act(async () => { byId(tree, 'person-photos-retry').props.onPress(); });
    await flush();
    expect(getPersonPhotos.mock.calls.filter((c) => c[1]?.cursor === 'c1')).toHaveLength(2);
    expect(queryId(tree, 'person-photo-m3')).toHaveLength(1);
  });

  it('one photo\'s faces failing keeps the others and says some faces could not be loaded', async () => {
    getMediaFaces.mockImplementation((mediaId) => (mediaId === 'm2'
      ? Promise.reject(apiError(500)) : Promise.resolve(FACES_BY_MEDIA[mediaId])));
    const tree = await mount();
    expect(facesShown(tree)).toEqual(['person-face-f1']);
    expect(allText(tree)).toContain(SOME_FACES_MISSING_TEXT);
    // Try again looks through the faces again from the first page.
    getMediaFaces.mockImplementation((mediaId) => Promise.resolve(FACES_BY_MEDIA[mediaId]));
    await act(async () => { byId(tree, 'person-faces-missing-retry').props.onPress(); });
    await flush();
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2']);
    expect(allText(tree)).not.toContain(SOME_FACES_MISSING_TEXT);
  });

  it('"no faces" and "no photos" are said only after an empty read with nothing more to come', async () => {
    getPersonPhotos.mockResolvedValue({ photos: [], nextCursor: null });
    const tree = await mount();
    expect(allText(tree)).toContain(NO_PHOTOS_TEXT);
    expect(allText(tree)).toContain(NO_FACES_TEXT);
  });
});

describe('opening a photo large', () => {
  it('tapping a photo opens the viewer at that photo', async () => {
    const tree = await mount();
    expect(byId(tree, 'viewer').props.visible).toBe(false);
    await act(async () => { byId(tree, 'person-photo-open-m2').props.onPress(); });
    const viewer = byId(tree, 'viewer');
    expect(viewer.props.visible).toBe(true);
    expect(viewer.props.initialIndex).toBe(1);
    expect(viewer.props.media.map((m) => m.id)).toEqual(['m1', 'm2']);
    await act(async () => { viewer.props.onClose(); });
    expect(byId(tree, 'viewer').props.visible).toBe(false);
  });
});

describe('rename', () => {
  const startEditing = async (tree) => {
    await act(async () => { byId(tree, 'person-edit-name').props.onPress(); });
  };
  const type = async (tree, value) => {
    await act(async () => { tree.findByType(TextInput).props.onChangeText(value); });
  };

  it('saves the trimmed name, says so, and shows the new name', async () => {
    updatePerson.mockResolvedValue({ ...SARA, name: 'Sara Jane' });
    const onWritingChange = jest.fn();
    const tree = await mount({ onWritingChange });
    await startEditing(tree);
    await type(tree, '  Sara Jane ');
    expect(onWritingChange).toHaveBeenLastCalledWith(true);
    await act(async () => { byId(tree, 'person-name-save').props.onPress(); });
    await flush();
    expect(updatePerson).toHaveBeenCalledWith('p1', { name: 'Sara Jane' });
    expect(allText(tree)).toContain(renamedText('Sara Jane'));
    expect(tree.findAllByType(TextInput)).toHaveLength(0);
    expect(onWritingChange).toHaveBeenLastCalledWith(false);
  });

  it('T014: a half-typed name holds the 049 refresh busy until saved', async () => {
    const { isBusy, reasons, resetForTests } = require('../../services/busyRegistry');
    resetForTests();
    updatePerson.mockResolvedValue({ ...SARA, name: 'Sara Jane' });
    const tree = await mount();
    expect(isBusy()).toBe(false);
    await startEditing(tree);
    await type(tree, 'Sara Jane');
    expect(reasons()).toContain('typing');
    await act(async () => { byId(tree, 'person-name-save').props.onPress(); });
    await flush();
    expect(isBusy()).toBe(false);
    resetForTests();
  });

  it('a name that could not be saved keeps what was typed and says so', async () => {
    updatePerson.mockRejectedValue(apiError(500));
    const tree = await mount();
    await startEditing(tree);
    await type(tree, 'Sally');
    await act(async () => { byId(tree, 'person-name-save').props.onPress(); });
    await flush();
    expect(tree.findByType(TextInput).props.value).toBe('Sally');
    expect(allText(tree)).toContain(NAME_NOT_SAVED_TEXT);
    expect(allText(tree)).not.toContain('raw server words');
  });

  it('a second Save while the first is running sends once', async () => {
    const save = deferred();
    updatePerson.mockImplementation(() => save.promise);
    const tree = await mount();
    await startEditing(tree);
    await type(tree, 'Sally');
    await act(async () => {
      byId(tree, 'person-name-save').props.onPress();
      byId(tree, 'person-name-save').props.onPress();
    });
    expect(updatePerson).toHaveBeenCalledTimes(1);
    await act(async () => { save.resolve({ ...SARA, name: 'Sally' }); });
    await flush();
  });

  it('an empty or unchanged name is not sent', async () => {
    const tree = await mount();
    await startEditing(tree);
    await type(tree, '   ');
    await act(async () => { byId(tree, 'person-name-save').props.onPress(); });
    expect(updatePerson).not.toHaveBeenCalled();
  });

  it('the person gone while renaming: told so and back', async () => {
    updatePerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await startEditing(tree);
    await type(tree, 'Sally');
    await act(async () => { byId(tree, 'person-name-save').props.onPress(); });
    await flush();
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });
});

describe('coming back and changing who is signed in', () => {
  it('everything is read again on coming back to the screen', async () => {
    await mount();
    expect(getPerson).toHaveBeenCalledTimes(1);
    await act(async () => { __refocus(); });
    await flush();
    expect(getPerson).toHaveBeenCalledTimes(2);
  });

  it('a different signed-in person: the earlier faces and photos are let go at once, then read again', async () => {
    const tree = await mount();
    expect(facesShown(tree).length).toBeGreaterThan(0);
    const again = deferred();
    getPerson.mockImplementation(() => again.promise);
    useAuth.mockReturnValue({ user: { id: 'u2' } });
    await act(async () => {
      root.update(<FacePersonScreen navigation={navigation} route={{ params: { personId: 'p1' } }} />);
    });
    expect(facesShown(tree)).toHaveLength(0);
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(0);
    expect(allText(tree)).not.toContain('Sara');
    await act(async () => { again.resolve({ ...SARA, name: 'Other' }); });
    await flush();
    expect(allText(tree)).toContain('Other');
  });

  it('an answer for the earlier load arriving late is not shown', async () => {
    const first = deferred();
    getPerson.mockImplementationOnce(() => first.promise);
    const tree = await mount();
    getPerson.mockResolvedValue({ ...SARA, name: 'Fresh' });
    await act(async () => { __refocus(); });
    await flush();
    await act(async () => { first.resolve({ ...SARA, name: 'Stale' }); });
    await flush();
    expect(allText(tree)).toContain('Fresh');
    expect(allText(tree)).not.toContain('Stale');
  });
});

// ---- 052 T013 review items ------------------------------------------------------------------------

describe('paging repairs (T013 review)', () => {
  it('faces are never shown twice when a later page repeats a photo', async () => {
    getPersonPhotos.mockImplementation((id, paging = {}) => Promise.resolve(
      paging.cursor ? { photos: [photo('m1'), photo('m3')], nextCursor: null } : { photos: [photo('m1'), photo('m2')], nextCursor: 'c1' },
    ));
    const tree = await mount();
    await act(async () => { byId(tree, 'person-faces-more').props.onPress(); });
    await flush();
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2', 'person-face-f3']);
  });

  it('a 400 on a later faces page: Try again starts again from the first page, without repeats', async () => {
    const tree = await mount();
    getPersonPhotos.mockRejectedValueOnce(apiError(400));
    await act(async () => { byId(tree, 'person-faces-more').props.onPress(); });
    await flush();
    expect(allText(tree)).toContain(FACES_LOAD_FAILED_TEXT);
    getPersonPhotos.mockClear();
    await act(async () => { byId(tree, 'person-faces-retry').props.onPress(); });
    await flush();
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { limit: PAGE_LIMIT });
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2']);
  });

  it('a 400 on a later photos page: Try again starts again from the first page, without repeats', async () => {
    const tree = await mount();
    getPersonPhotos.mockRejectedValueOnce(apiError(400));
    await act(async () => { byId(tree, 'person-photos-more').props.onPress(); });
    await flush();
    expect(allText(tree)).toContain(PHOTOS_LOAD_FAILED_TEXT);
    getPersonPhotos.mockClear();
    await act(async () => { byId(tree, 'person-photos-retry').props.onPress(); });
    await flush();
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { limit: PAGE_LIMIT });
    expect(queryId(tree, 'person-photo-m1')).toHaveLength(1);
    expect(queryId(tree, 'person-photo-m2')).toHaveLength(1);
  });
});

// ---- 052 T015: putting mistakes right ---------------------------------------------------------------

const pressable = (tree, id) => tree.find((n) => n.props.testID === id && typeof n.props.onPress === 'function');
const press = async (tree, id) => {
  await act(async () => { pressable(tree, id).props.onPress(); });
  await flush();
};
/** iOS (jest's platform) says the face sheet has finished sliding away (the move picker then opens). */
const faceSheetGone = async (tree) => {
  const closing = tree.findAll((n) => n.type === Modal && n.props.testID === 'face-actions-modal' && n.props.visible === false);
  expect(closing).toHaveLength(1);
  await act(async () => { closing[0].props.onDismiss(); });
  await flush();
};
const isTicked = (tree, faceId) => !!pressable(tree, `person-face-press-${faceId}`).props.accessibilityState?.checked;

describe('one face at a time (US4 acceptance 1)', () => {
  it('confirm: this is them -- sent, said, and the person and faces read again', async () => {
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p1', assignment: 'confirmed' });
    const tree = await mount();
    getPerson.mockClear(); getPersonPhotos.mockClear();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-confirm');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'confirm' });
    expect(allText(tree)).toContain(confirmedText('Sara'));
    expect(getPerson).toHaveBeenCalledWith('p1');
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { limit: PAGE_LIMIT });
  });

  it('not this person: sent, said, and the face is gone after the faces are read again', async () => {
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p1', assignment: 'rejected' });
    const tree = await mount();
    getMediaFaces.mockImplementation((mediaId) => Promise.resolve(mediaId === 'm1'
      ? { processing: 'done', faces: [face('f1', 'p1', 'rejected')] } : FACES_BY_MEDIA[mediaId]));
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-reject');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reject' });
    expect(allText(tree)).toContain(rejectedText(1, 'Sara'));
    expect(facesShown(tree)).toEqual(['person-face-f2']);
  });

  it('move: the other people are offered (not this one), and picking one moves the face there', async () => {
    getPeople.mockResolvedValue({ people: [SARA, { id: 'p2', name: 'Omar' }, { id: 'p3', name: null }] });
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p2', assignment: 'confirmed' });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-move');
    await faceSheetGone(tree);
    expect(getPeople).toHaveBeenCalled();
    expect(tree.findAll((n) => n.props.testID === 'people-picker-p1')).toHaveLength(0);
    await press(tree, 'people-picker-p2');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reassign', personId: 'p2' });
    expect(allText(tree)).toContain(movedText('Omar'));
  });

  it('a face that could not be changed says so plainly, never the server\'s words', async () => {
    updateFace.mockRejectedValue(apiError(500));
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-confirm');
    expect(allText(tree)).toContain(FACE_CHANGE_FAILED_TEXT);
    expect(allText(tree)).not.toMatch(/raw server words/);
  });

  it('a second press while a change is running does nothing', async () => {
    const pending = deferred();
    updateFace.mockReturnValue(pending.promise);
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    const confirm = pressable(tree, 'face-confirm');
    await act(async () => { confirm.props.onPress(); confirm.props.onPress(); });
    // Another face, while the first is still running: nothing opens, nothing is sent.
    await act(async () => { pressable(tree, 'person-face-press-f2').props.onPress(); });
    expect(tree.findAll((n) => n.props.testID === 'face-confirm')).toHaveLength(0);
    expect(updateFace).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve({ id: 'f1', personId: 'p1', assignment: 'confirmed' }); });
    await flush();
  });
});

describe('ticked faces (US4 acceptance 2 and 5)', () => {
  const tickBoth = async (tree) => {
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f1');
    await press(tree, 'person-face-press-f2');
    expect(isTicked(tree, 'f1')).toBe(true);
    expect(isTicked(tree, 'f2')).toBe(true);
  };

  it('ticking a face again unticks it', async () => {
    const tree = await mount();
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f1');
    await press(tree, 'person-face-press-f1');
    expect(isTicked(tree, 'f1')).toBe(false);
  });

  it('split: the ticked faces become a new person, and she is taken there to name them', async () => {
    splitPerson.mockResolvedValue({ id: 'pNew', name: null, status: 'unnamed' });
    const tree = await mount();
    await tickBoth(tree);
    await press(tree, 'ticked-split');
    expect(splitPerson).toHaveBeenCalledWith('p1', ['f1', 'f2']);
    expect(navigation.replace).toHaveBeenCalledWith('FacePerson', { personId: 'pNew' });
  });

  it('a split that failed says so plainly and keeps the faces ticked', async () => {
    splitPerson.mockRejectedValue(apiError(500));
    const tree = await mount();
    await tickBoth(tree);
    await press(tree, 'ticked-split');
    expect(allText(tree)).toContain(SPLIT_FAILED_TEXT);
    expect(allText(tree)).not.toMatch(/raw server words/);
    expect(isTicked(tree, 'f1')).toBe(true);
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('a split when the person is gone: told so and back', async () => {
    splitPerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await tickBoth(tree);
    await press(tree, 'ticked-split');
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a second press on Split while it runs splits once', async () => {
    const pending = deferred();
    splitPerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await tickBoth(tree);
    const split = pressable(tree, 'ticked-split');
    await act(async () => { split.props.onPress(); split.props.onPress(); });
    await act(async () => { pressable(tree, 'ticked-reject').props.onPress(); });
    expect(splitPerson).toHaveBeenCalledTimes(1);
    expect(updateFace).not.toHaveBeenCalled();
    await act(async () => { pending.resolve({ id: 'pNew' }); });
    await flush();
  });

  it('"Not this person" for all ticked faces: each sent, said, and the ticks let go', async () => {
    updateFace.mockImplementation((id) => Promise.resolve({ id, personId: 'p1', assignment: 'rejected' }));
    const tree = await mount();
    await tickBoth(tree);
    getPersonPhotos.mockClear();
    await press(tree, 'ticked-reject');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reject' });
    expect(updateFace).toHaveBeenCalledWith('f2', { action: 'reject' });
    expect(allText(tree)).toContain(rejectedText(2, 'Sara'));
    expect(getPersonPhotos).toHaveBeenCalled();
  });

  it('some could not be changed: counted, and the ones that could not stay ticked', async () => {
    updateFace.mockImplementation((id) => (id === 'f2'
      ? Promise.reject(apiError(500))
      : Promise.resolve({ id, personId: 'p1', assignment: 'rejected' })));
    const tree = await mount();
    await tickBoth(tree);
    await press(tree, 'ticked-reject');
    expect(allText(tree)).toContain(countedText(1, 1));
    // The faces are read again (the mock still lists both): f2 is still ticked, f1 is not.
    expect(isTicked(tree, 'f2')).toBe(true);
    expect(isTicked(tree, 'f1')).toBe(false);
  });
});

// ---- 052 T016: join someone in, forget this person -------------------------------------------------

const OMAR = { id: 'p2', name: 'Omar' };
/** The buttons of the last confirmation asked. */
const lastConfirm = () => {
  const calls = Alert.alert.mock.calls.filter((c) => Array.isArray(c[2]));
  const [title, text, buttons] = calls[calls.length - 1];
  return { title, text, buttons, all: `${title} ${text}` };
};
const choose = async (buttons, style) => {
  await act(async () => { buttons.find((b) => b.style === style).onPress?.(); });
  await flush();
};
const backDisabled = (tree) => !!byId(tree, 'person-back').props.disabled;
/** The confirmations asked so far (an Alert with buttons). */
const confirmsAsked = () => Alert.alert.mock.calls.filter((c) => Array.isArray(c[2])).length;
/** iOS (jest's platform) says the join picker's sheet has finished sliding away. */
const pickerGone = async (tree) => {
  const closing = tree.findAll((n) => n.type === Modal && n.props.visible === false);
  expect(closing).toHaveLength(1);
  await act(async () => { closing[0].props.onDismiss(); });
  await flush();
};

describe('join someone in (US4 acceptance 3, FR-009)', () => {
  beforeEach(() => {
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
  });
  const pickOmar = async (tree) => {
    await press(tree, 'person-join');
    expect(tree.findAll((n) => n.props.testID === 'people-picker-p1')).toHaveLength(0);
    await press(tree, 'people-picker-p2');
    await pickerGone(tree);
  };

  it('asks only once the picker has finished closing -- never while it is still sliding away -- and once', async () => {
    const tree = await mount();
    await press(tree, 'person-join');
    await press(tree, 'people-picker-p2');
    // The picker is closed (nothing of it shown), but iOS has not yet said it has gone: no question yet.
    expect(queryId(tree, 'people-picker-p2')).toHaveLength(0);
    expect(confirmsAsked()).toBe(0);
    await pickerGone(tree);
    expect(confirmsAsked()).toBe(1);
    expect(lastConfirm().all).toMatch(/Omar and Sara become one person/);
    expect(mergePerson).not.toHaveBeenCalled();
  });

  it('closing the picker without picking asks nothing', async () => {
    const tree = await mount();
    await press(tree, 'person-join');
    await press(tree, 'people-picker-cancel');
    await pickerGone(tree);
    expect(confirmsAsked()).toBe(0);
  });

  it('the move picker still moves at once, with no question (unchanged)', async () => {
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p2', assignment: 'confirmed' });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-move');
    await faceSheetGone(tree);
    await press(tree, 'people-picker-p2');
    expect(updateFace).toHaveBeenCalled();
    expect(confirmsAsked()).toBe(0);
    expect(tree.findAll((n) => n.type === Modal && n.props.visible === false)).toHaveLength(0);
  });

  it('asks first, naming both, saying they become one and it cannot be undone; then one is left', async () => {
    mergePerson.mockResolvedValue({ ...SARA, faceCount: 5 });
    const tree = await mount();
    await pickOmar(tree);
    expect(mergePerson).not.toHaveBeenCalled();
    const ask = lastConfirm();
    expect(ask.all).toMatch(/Omar and Sara become one person/);
    expect(ask.all).toMatch(/cannot be undone/);
    getPerson.mockClear(); getPersonPhotos.mockClear();
    await choose(ask.buttons, 'destructive');
    // This person is the one left: Omar is joined INTO Sara (the website's direction).
    expect(mergePerson).toHaveBeenCalledWith('p1', 'p2');
    expect(allText(tree)).toContain(joinedText('Omar', 'Sara'));
    // Reload what changed: the person, their faces and photos.
    expect(getPerson).toHaveBeenCalledWith('p1');
    expect(getPersonPhotos).toHaveBeenCalledWith('p1', { limit: PAGE_LIMIT });
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('cancel does nothing', async () => {
    const tree = await mount();
    await pickOmar(tree);
    await choose(lastConfirm().buttons, 'cancel');
    expect(mergePerson).not.toHaveBeenCalled();
    expect(backDisabled(tree)).toBe(false);
  });

  it.each([502, 503, 500])('a %s says try again in plain words, never the server\'s', async (status) => {
    mergePerson.mockRejectedValue(apiError(status));
    const tree = await mount();
    await pickOmar(tree);
    await choose(lastConfirm().buttons, 'destructive');
    expect(allText(tree)).toContain(JOIN_FAILED_TEXT);
    expect(allText(tree)).not.toMatch(/raw server words/);
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it('a 404 because this person is gone: told so and back to the list', async () => {
    mergePerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await pickOmar(tree);
    getPerson.mockRejectedValue(apiError(404));
    await choose(lastConfirm().buttons, 'destructive');
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(allText(tree)).not.toContain(otherGoneText('Omar'));
  });

  it('a 404 because the other person is gone: said plainly, this person read again, and the picker asks afresh', async () => {
    mergePerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await pickOmar(tree);
    getPeople.mockClear(); getPersonPhotos.mockClear();
    await choose(lastConfirm().buttons, 'destructive');
    // Named when known: Omar went, so nothing was joined.
    expect(allText(tree)).toContain('Omar is no longer here, so nothing was joined.');
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(getPersonPhotos).toHaveBeenCalled();
    getPeople.mockResolvedValue({ people: [SARA] });
    await press(tree, 'person-join');
    expect(getPeople).toHaveBeenCalledTimes(1);
    expect(tree.findAll((n) => n.props.testID === 'people-picker-p2')).toHaveLength(0);
  });

  it('a 404, and reading this person again fails too: the join did not finish, never "no longer here"', async () => {
    mergePerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await pickOmar(tree);
    getPerson.mockRejectedValueOnce(apiError(500));
    getPersonPhotos.mockClear();
    await choose(lastConfirm().buttons, 'destructive');
    expect(allText(tree)).toContain(JOIN_FAILED_TEXT);
    expect(allText(tree)).not.toMatch(/no longer here/);
    expect(allText(tree)).not.toMatch(/raw server words/);
    expect(navigation.goBack).not.toHaveBeenCalled();
    // Read again, to show what is really there.
    expect(getPersonPhotos).toHaveBeenCalled();
  });

  it('the iOS swipe back is turned off while it runs, and on again afterwards', async () => {
    navigation.setOptions = jest.fn();
    const pending = deferred();
    mergePerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await pickOmar(tree);
    // Nothing changed before a change runs.
    expect(navigation.setOptions).not.toHaveBeenCalledWith(expect.objectContaining({ gestureEnabled: false }));
    await act(async () => { lastConfirm().buttons.find((b) => b.style === 'destructive').onPress(); });
    expect(navigation.setOptions).toHaveBeenLastCalledWith(expect.objectContaining({ gestureEnabled: false }));
    await act(async () => { pending.resolve(SARA); });
    await flush();
    expect(navigation.setOptions).toHaveBeenLastCalledWith(expect.objectContaining({ gestureEnabled: true }));
    expect(tree).toBeTruthy();
  });

  it('a second press joins once, and Back cannot leave while it runs', async () => {
    const { isBusy } = require('../../services/busyRegistry');
    resetBusy();
    const pending = deferred();
    mergePerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await pickOmar(tree);
    const { buttons } = lastConfirm();
    await act(async () => {
      buttons.find((b) => b.style === 'destructive').onPress();
      buttons.find((b) => b.style === 'destructive').onPress();
    });
    expect(mergePerson).toHaveBeenCalledTimes(1);
    expect(backDisabled(tree)).toBe(true);
    await act(async () => { byId(tree, 'person-back').props.onPress(); });
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(reasons()).toContain('saving');
    expect(byId(tree, 'person-join').props.disabled).toBe(true);
    expect(byId(tree, 'person-forget').props.disabled).toBe(true);
    await act(async () => { pending.resolve(SARA); });
    await flush();
    expect(backDisabled(tree)).toBe(false);
    expect(isBusy()).toBe(false);
    resetBusy();
  });
});

describe('forget this person (US4 acceptance 4, FR-009)', () => {
  it('asks first: what was learned is erased, photos stay, cannot be undone; then the server\'s count, and back', async () => {
    forgetPerson.mockResolvedValue({ forgottenFaces: 4, recognitionEnabled: true });
    const tree = await mount();
    await press(tree, 'person-forget');
    expect(forgetPerson).not.toHaveBeenCalled();
    const ask = lastConfirm();
    expect(ask.title).toBe('Forget Sara?');
    expect(ask.all).toMatch(/erases what was learned/);
    expect(ask.all).toMatch(/photos stay/);
    expect(ask.all).toMatch(/cannot be undone/);
    getPersonPhotos.mockClear();
    await choose(ask.buttons, 'destructive');
    expect(forgetPerson).toHaveBeenCalledWith('p1');
    expect(forgetPerson).toHaveBeenCalledTimes(1);
    // Only the one request: nothing is done to any photo.
    expect(updateFace).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledWith(forgottenText(4));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(Alert.alert).not.toHaveBeenCalledWith(PERSON_GONE_TEXT);
  });

  it('no count in the answer: no number is made up', async () => {
    forgetPerson.mockResolvedValue({});
    const tree = await mount();
    await press(tree, 'person-forget');
    await choose(lastConfirm().buttons, 'destructive');
    expect(Alert.alert).toHaveBeenCalledWith(forgottenText(null));
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('cancel does nothing', async () => {
    const tree = await mount();
    await press(tree, 'person-forget');
    await choose(lastConfirm().buttons, 'cancel');
    expect(forgetPerson).not.toHaveBeenCalled();
    expect(navigation.goBack).not.toHaveBeenCalled();
  });

  it.each([502, 503, 500])('a %s says try again in plain words and stays', async (status) => {
    forgetPerson.mockRejectedValue(apiError(status));
    const tree = await mount();
    await press(tree, 'person-forget');
    await choose(lastConfirm().buttons, 'destructive');
    expect(allText(tree)).toContain(FORGET_PERSON_FAILED_TEXT);
    expect(allText(tree)).not.toMatch(/raw server words/);
    expect(navigation.goBack).not.toHaveBeenCalled();
    expect(backDisabled(tree)).toBe(false);
  });

  it('a 404: already gone -- told so and back', async () => {
    forgetPerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await press(tree, 'person-forget');
    await choose(lastConfirm().buttons, 'destructive');
    expect(Alert.alert).toHaveBeenCalledWith(PERSON_GONE_TEXT);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('a second press forgets once, and Back cannot leave while it runs', async () => {
    resetBusy();
    const pending = deferred();
    forgetPerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await press(tree, 'person-forget');
    const { buttons } = lastConfirm();
    await act(async () => {
      buttons.find((b) => b.style === 'destructive').onPress();
      buttons.find((b) => b.style === 'destructive').onPress();
    });
    // Forget pressed again while running asks nothing more.
    Alert.alert.mockClear();
    await act(async () => { byId(tree, 'person-forget').props.onPress(); });
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(forgetPerson).toHaveBeenCalledTimes(1);
    expect(backDisabled(tree)).toBe(true);
    expect(reasons()).toContain('saving');
    await act(async () => { pending.resolve({ forgottenFaces: 2 }); });
    await flush();
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    resetBusy();
  });

  it('the hardware Back (beforeRemove) is held while it runs, but leaving afterwards is not', async () => {
    const listeners = {};
    navigation.addListener = jest.fn((name, fn) => { listeners[name] = fn; return () => {}; });
    const pending = deferred();
    forgetPerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await press(tree, 'person-forget');
    await act(async () => { lastConfirm().buttons.find((b) => b.style === 'destructive').onPress(); });
    const during = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
    listeners.beforeRemove(during);
    expect(during.preventDefault).toHaveBeenCalled();
    await act(async () => { pending.resolve({ forgottenFaces: 2 }); });
    await flush();
    const after = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
    listeners.beforeRemove(after);
    expect(after.preventDefault).not.toHaveBeenCalled();
    expect(tree).toBeTruthy();
  });
});

describe('carried from the T015 review', () => {
  it('split: Back is disabled while it runs and the 049 refresh is held', async () => {
    resetBusy();
    const listeners = {};
    navigation.addListener = jest.fn((name, fn) => { listeners[name] = fn; return () => {}; });
    const pending = deferred();
    splitPerson.mockReturnValue(pending.promise);
    const tree = await mount();
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f1');
    await act(async () => { pressable(tree, 'ticked-split').props.onPress(); });
    expect(backDisabled(tree)).toBe(true);
    expect(reasons()).toContain('saving');
    const back = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
    listeners.beforeRemove(back);
    expect(back.preventDefault).toHaveBeenCalled();
    // The split's own move to the new person is never held.
    const replace = { preventDefault: jest.fn(), data: { action: { type: 'REPLACE' } } };
    listeners.beforeRemove(replace);
    expect(replace.preventDefault).not.toHaveBeenCalled();
    // Nor is a sign-out (a reset of the whole app).
    const reset = { preventDefault: jest.fn(), data: { action: { type: 'RESET' } } };
    listeners.beforeRemove(reset);
    expect(reset.preventDefault).not.toHaveBeenCalled();
    const pop = { preventDefault: jest.fn(), data: { action: { type: 'POP' } } };
    listeners.beforeRemove(pop);
    expect(pop.preventDefault).toHaveBeenCalled();
    await act(async () => { pending.resolve({ id: 'pNew' }); });
    await flush();
    expect(navigation.replace).toHaveBeenCalledWith('FacePerson', { personId: 'pNew' });
    resetBusy();
  });

  it('a 404 while joining still lets the screen go back to the list', async () => {
    const listeners = {};
    navigation.addListener = jest.fn((name, fn) => { listeners[name] = fn; return () => {}; });
    navigation.goBack = jest.fn(() => {
      const e = { preventDefault: jest.fn(), data: { action: { type: 'GO_BACK' } } };
      listeners.beforeRemove(e);
      navigation.goBack.prevented = e.preventDefault.mock.calls.length > 0;
    });
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
    mergePerson.mockRejectedValue(apiError(404));
    const tree = await mount();
    await press(tree, 'person-join');
    await press(tree, 'people-picker-p2');
    await pickerGone(tree);
    getPerson.mockRejectedValue(apiError(404));
    await choose(lastConfirm().buttons, 'destructive');
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.goBack.prevented).toBe(false);
  });

  it('tick mode never gets stuck: with every face gone while ticking, Stop ticking is still offered', async () => {
    updateFace.mockImplementation((id) => Promise.resolve({ id, personId: 'p1', assignment: 'rejected' }));
    const tree = await mount();
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f1');
    await press(tree, 'person-face-press-f2');
    getPersonPhotos.mockResolvedValue({ photos: [], nextCursor: null });
    await press(tree, 'ticked-reject');
    expect(facesShown(tree)).toEqual([]);
    const toggle = queryId(tree, 'person-tick-toggle');
    expect(toggle).toHaveLength(1);
    expect(allText(tree)).toContain(STOP_TICKING_TEXT);
    await press(tree, 'person-tick-toggle');
    expect(queryId(tree, 'person-tick-toggle')).toHaveLength(0);
    expect(queryId(tree, 'ticked-split')).toHaveLength(0);
  });

  it('an unnamed person: plain words in the sheet and after not this person', async () => {
    getPerson.mockResolvedValue({ ...SARA, name: null });
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p1', assignment: 'rejected' });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    expect(allText(tree)).toContain('Yes, this is them');
    expect(allText(tree)).not.toContain('This is this person');
    await press(tree, 'face-reject');
    expect(allText(tree)).toContain('That face was taken off this person.');
  });
});

// ---- 052 final whole-branch review ------------------------------------------------------------------

describe('final review: the join picker reopened before it finished closing', () => {
  it('pick Omar, open the picker again before it has gone, then cancel: nothing is asked', async () => {
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
    const tree = await mount();
    await press(tree, 'person-join');
    await press(tree, 'people-picker-p2');
    // Still sliding away (iOS has not said it has gone) -- opened again at once.
    await press(tree, 'person-join');
    await press(tree, 'people-picker-cancel');
    await pickerGone(tree);
    expect(confirmsAsked()).toBe(0);
    expect(mergePerson).not.toHaveBeenCalled();
  });
});

describe('final review: the move picker opens only once the face sheet has finished closing', () => {
  const { Platform } = require('react-native');
  const originalOS = Platform.OS;
  afterEach(() => { Platform.OS = originalOS; jest.useRealTimers(); });

  const faceSheet = (tree) => tree.findAll((n) => n.type === Modal && n.props.testID === 'face-actions-modal');
  const movePickerOpen = (tree) => tree.findAll((n) => n.type === Modal && n.props.testID === 'people-picker-modal'
    && n.props.visible === true).length > 0;

  it('iOS: not while the face sheet is still sliding away; once it has gone (its onDismiss), and once only', async () => {
    Platform.OS = 'ios';
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-move');
    expect(movePickerOpen(tree)).toBe(false);
    expect(getPeople).not.toHaveBeenCalled();
    const sheet = faceSheet(tree);
    expect(sheet).toHaveLength(1);
    expect(sheet[0].props.visible).toBe(false);
    await act(async () => { sheet[0].props.onDismiss(); });
    await flush();
    expect(movePickerOpen(tree)).toBe(true);
    expect(getPeople).toHaveBeenCalledTimes(1);
    expect(faceSheet(tree)).toHaveLength(0);
    // The moved face is the one tapped.
    updateFace.mockResolvedValue({ id: 'f1', personId: 'p2', assignment: 'confirmed' });
    await press(tree, 'people-picker-p2');
    expect(updateFace).toHaveBeenCalledWith('f1', { action: 'reassign', personId: 'p2' });
    expect(updateFace).toHaveBeenCalledTimes(1);
  });

  it('iOS: if the face sheet never says it has gone, the picker still opens once, a little later', async () => {
    Platform.OS = 'ios';
    jest.useFakeTimers();
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-move');
    expect(movePickerOpen(tree)).toBe(false);
    await act(async () => { jest.runAllTimers(); });
    await flush();
    expect(movePickerOpen(tree)).toBe(true);
    await act(async () => { jest.runAllTimers(); });
    expect(getPeople).toHaveBeenCalledTimes(1);
  });

  it('Android: after the face sheet has been taken away, not in the same moment', async () => {
    Platform.OS = 'android';
    jest.useFakeTimers();
    getPeople.mockResolvedValue({ people: [SARA, OMAR] });
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await act(async () => { pressable(tree, 'face-move').props.onPress(); });
    expect(faceSheet(tree)).toHaveLength(0);
    expect(movePickerOpen(tree)).toBe(false);
    await act(async () => { jest.runAllTimers(); });
    await flush();
    expect(movePickerOpen(tree)).toBe(true);
    expect(getPeople).toHaveBeenCalledTimes(1);
  });

  it('a face sheet opened again before the first finished closing, then cancelled: no picker', async () => {
    Platform.OS = 'ios';
    const tree = await mount();
    await press(tree, 'person-face-press-f1');
    await press(tree, 'face-move');
    await press(tree, 'person-face-press-f2');
    await press(tree, 'face-actions-cancel');
    const sheet = faceSheet(tree);
    expect(sheet).toHaveLength(1);
    await act(async () => { sheet[0].props.onDismiss(); });
    await flush();
    expect(movePickerOpen(tree)).toBe(false);
    expect(getPeople).not.toHaveBeenCalled();
  });
});

describe('final review: ticks for faces no longer shown after a correction are let go', () => {
  it('a ticked face on a later page that could not be changed is not kept ticked, unseen, after the reload', async () => {
    const tree = await mount();
    await act(async () => { byId(tree, 'person-faces-more').props.onPress(); });
    await flush();
    expect(facesShown(tree)).toEqual(['person-face-f1', 'person-face-f2', 'person-face-f3']);
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f2');
    await press(tree, 'person-face-press-f3');
    updateFace.mockImplementation((id) => (id === 'f3'
      ? Promise.reject(apiError(500))
      : Promise.resolve({ id, personId: 'p1', assignment: 'rejected' })));
    getMediaFaces.mockImplementation((mediaId) => Promise.resolve(mediaId === 'm2'
      ? { processing: 'done', faces: [face('f2', 'p1', 'rejected')] } : FACES_BY_MEDIA[mediaId]));
    await press(tree, 'ticked-reject');
    // Read again from the first page: only f1 is shown, so f3 (on the second page) is not counted.
    expect(facesShown(tree)).toEqual(['person-face-f1']);
    expect(allText(tree)).toContain(splitText(0));
    expect(allText(tree)).not.toContain(splitText(1));
    // Shown faces that stayed ticked stay ticked (as before).
  });

  it('a ticked face still shown after the reload stays ticked', async () => {
    updateFace.mockImplementation((id) => (id === 'f2'
      ? Promise.reject(apiError(500))
      : Promise.resolve({ id, personId: 'p1', assignment: 'rejected' })));
    const tree = await mount();
    await press(tree, 'person-tick-toggle');
    await press(tree, 'person-face-press-f1');
    await press(tree, 'person-face-press-f2');
    await press(tree, 'ticked-reject');
    expect(isTicked(tree, 'f2')).toBe(true);
    expect(allText(tree)).toContain(splitText(1));
  });
});

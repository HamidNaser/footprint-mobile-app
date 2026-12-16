/**
 * 059 T016 (part 1): the "Faces in your photos" screens follow the look.
 *
 * PeopleScreen, FacePersonScreen, FaceTile, FindPeopleSheet, PeopleList, PeoplePicker and
 * PersonCorrections are drawn inside `<LookProvider initialLook="white">` and `"dark"`. On Dark the
 * whole tree is scanned (`../testing/lookKit`): nothing is drawn below 3:1 against what is behind it
 * (a Text with no colour is black, so an unmoved one fails), no White-only surface is left behind and
 * no fill is lost against its panel. On White the same nodes still resolve to White palette values;
 * `whiteUnchanged.test.js` separately checks every colour of every file. A face tile shows the
 * person's photograph; the tile's frame follows the look, the photograph does not.
 */
jest.setTimeout(30000);

jest.mock('@expo/vector-icons', () => {
  const { IconStub } = require('../testing/lookKit');
  return { Ionicons: IconStub, MaterialIcons: IconStub, FontAwesome: IconStub };
});
jest.mock('react-native-safe-area-context', () => {
  const R = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => R.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined), removeItem: jest.fn(async () => undefined) },
}));
jest.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, accessToken: 't' }) }));
jest.mock('../../services/mediaStatusPoller', () => {
  const poller = { watch: jest.fn(), unwatch: jest.fn() };
  return { mediaStatusPoller: poller, default: poller };
});
jest.mock('../../components/media/DerivativeImage', () => {
  const R = require('react');
  return { __esModule: true, default: (props) => R.createElement('DerivativeImage', props) };
});
jest.mock('../../components/journal/FullScreenMediaViewer', () => {
  const R = require('react');
  const { View } = require('react-native');
  const Viewer = (props) => R.createElement(View, { testID: 'viewer', ...props });
  return { FullScreenMediaViewer: Viewer, default: Viewer };
});
jest.mock('@react-navigation/native', () => {
  const R = require('react');
  return { useFocusEffect: (effect) => R.useEffect(() => effect(), [effect]) };
});
jest.mock('../../api/PeopleApi', () => {
  const person = (id, name, extra = {}) => ({
    id, name, status: name ? 'named' : 'unnamed', isMe: false, linkedUserId: null,
    cover: { faceId: `f-${id}`, mediaId: `m-${id}`, boundingBox: { x: 0.2, y: 0.3, w: 0.1, h: 0.15 } },
    faceCount: 9, photoCount: 7, ...extra,
  });
  const face = (id, personId) => ({ id, personId, assignment: 'auto', boundingBox: { x: 0.1, y: 0.2, w: 0.3, h: 0.3 } });
  return {
    getPeopleSettings: jest.fn(async () => ({ enabled: true, available: true, answered: true })),
    setPeopleEnabled: jest.fn(),
    getProcessingSummary: jest.fn(async () => ({ notScheduled: 3, pending: 7, done: 12, failed: 1 })),
    getPeople: jest.fn(async () => ({ people: [person('p1', 'Grandma'), person('p2', null), person('p3', 'Omar', { isMe: true })] })),
    forgetAllPeople: jest.fn(),
    updatePerson: jest.fn(),
    getPerson: jest.fn(async () => person('p1', 'Sara')),
    getPersonPhotos: jest.fn(async () => ({ photos: [{ mediaId: 'm1', takenAtLocal: '2021-08-02T15:02:11', assignment: 'auto' }], nextCursor: 'c1' })),
    getMediaFaces: jest.fn(async () => ({ processing: 'done', faces: [face('f1', 'p1')] })),
    updateFace: jest.fn(),
    splitPerson: jest.fn(),
    mergePerson: jest.fn(),
    forgetPerson: jest.fn(),
  };
});

import React from 'react';
import { act } from 'react-test-renderer';
import { renderLook, unmountAll, faintFills, scan, unreadable, whiteLeft, norm, faintPlaceholders } from '../testing/lookKit';
import { palettes } from '../palettes';

import PeopleScreen from '../../screens/PeopleScreen';
import FacePersonScreen from '../../screens/FacePersonScreen';
import FaceTile from '../../components/people/FaceTile';
import FindPeopleSheet from '../../components/people/FindPeopleSheet';
import PeopleList from '../../components/people/PeopleList';
import PeoplePicker from '../../components/people/PeoplePicker';
import { FaceActionsSheet, TickedFacesBar } from '../../components/people/PersonCorrections';

global.IS_REACT_ACT_ENVIRONMENT = true;

const noop = () => {};
const nav = { goBack: noop, navigate: noop, replace: noop, canGoBack: () => true, setOptions: noop };
const people = [
  { id: 'p1', name: 'Grandma', status: 'named', isMe: false, faceCount: 9, photoCount: 7, cover: { faceId: 'f', mediaId: 'm1', boundingBox: { x: 0.2, y: 0.3, w: 0.1, h: 0.15 } } },
  { id: 'p2', name: null, status: 'unnamed', isMe: false, faceCount: 2, photoCount: 1, cover: null },
  { id: 'p3', name: 'Omar', status: 'named', isMe: true, faceCount: 5, photoCount: 5, cover: null },
];

const CASES = {
  PeopleScreen: { el: () => <PeopleScreen navigation={nav} />, settle: 6 },
  FacePersonScreen: { el: () => <FacePersonScreen navigation={nav} route={{ params: { personId: 'p1' } }} />, settle: 8 },
  FaceTile: { el: () => (<><FaceTile mediaId="m1" box={{ x: 0.1, y: 0.1, w: 0.2, h: 0.2 }} /><FaceTile /></>) },
  FindPeopleSheet: { el: () => <FindPeopleSheet visible fromSettings onYes={noop} onNotNow={noop} onClose={noop} /> },
  'FindPeopleSheet (busy)': { el: () => <FindPeopleSheet visible busy onYes={noop} onNotNow={noop} onClose={noop} /> },
  PeopleList: {
    el: () => (
      <PeopleList people={people} showIgnored ignoredPeople={[people[1]]} busy={false} onToggleIgnored={noop}
        onRetryIgnored={noop} onOpen={noop} onRename={noop} onSetIgnored={noop} onWritingChange={noop} />
    ),
  },
  'PeopleList (ignored list failed)': {
    el: () => (
      <PeopleList people={people} showIgnored ignoredPeople={null} busy={false} onToggleIgnored={noop}
        onRetryIgnored={noop} onOpen={noop} onRename={noop} onSetIgnored={noop} onWritingChange={noop} />
    ),
  },
  PeoplePicker: { el: () => <PeoplePicker visible excludeId="p9" onPick={noop} onClose={noop} />, settle: 4 },
  FaceActionsSheet: { el: () => <FaceActionsSheet visible displayName="Sara" busy={false} onConfirm={noop} onReject={noop} onMove={noop} onClose={noop} /> },
  'FaceActionsSheet (busy)': { el: () => <FaceActionsSheet visible displayName="" busy onConfirm={noop} onReject={noop} onMove={noop} onClose={noop} /> },
  TickedFacesBar: { el: () => <TickedFacesBar count={2} busy={false} onSplit={noop} onReject={noop} /> },
};

async function draw(name, look) {
  const tree = await renderLook(CASES[name].el(), look);
  for (let i = 0; i < (CASES[name].settle || 2); i += 1) await act(async () => { await Promise.resolve(); });
  return tree;
}

afterEach(unmountAll);

describe.each(Object.keys(CASES))('%s', (name) => {
  const allowed = CASES[name].allowed || [];
  it('on Dark: no fill is lost against the panel it sits on (under 1.15:1)', async () => {
    expect(faintFills(scan(await draw(name, 'dark'), 'dark'), 1.15, ['#000000', ...allowed])).toEqual([]);
  });

  it('on Dark: everything is readable and no White-only surface is left', async () => {
    const found = scan(await draw(name, 'dark'), 'dark');
    expect(unreadable(found)).toEqual([]);
    expect(faintPlaceholders(found)).toEqual([]);
    expect(whiteLeft(found, ['#000000', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.35)', ...allowed])).toEqual([]);
  });

  it('on White: only White palette values, and it draws as much as Dark', async () => {
    const white = scan(await draw(name, 'white'), 'white');
    const dark = scan(await draw(name, 'dark'), 'dark');
    expect(white.texts.length).toBe(dark.texts.length);
    expect(white.icons.length).toBe(dark.icons.length);
    const values = new Set(Object.values(palettes.white).map(norm));
    // A role plus an alpha (`${p.primary}15`, `palette.primary + '80'`) is a role.
    values.add('#4361ee15'); values.add('#4361ee80');
    const strays = [...white.backgrounds, ...white.texts.map((t) => t.colour), ...white.icons.map((i) => i.colour)]
      .filter(Boolean)
      .filter((c) => !values.has(norm(c)) && !/^hsl\(/.test(c));
    expect(strays).toEqual([]);
  });
});

describe('what the tests above cannot see', () => {
  it('draws something on every case (a case that rendered nothing would pass the checks above)', async () => {
    const quiet = [];
    for (const name of Object.keys(CASES)) {
      const found = scan(await draw(name, 'dark'), 'dark');
      if (found.texts.length + found.icons.length + found.backgrounds.length === 0) quiet.push(name);
      await unmountAll();
    }
    expect(quiet).toEqual([]);
  });

  it('the people page: White is #f5f5f7, Dark is the Dark page, and the card on it is a panel', async () => {
    const white = scan(await draw('PeopleScreen', 'white'), 'white').backgrounds.map(norm);
    expect(white).toContain('#f5f5f7');
    expect(white).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('PeopleScreen', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.pageSoft));
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#f5f5f7');
  });

  it('a face tile keeps its own frame colour on White and follows the look on Dark', async () => {
    expect(scan(await draw('FaceTile', 'white'), 'white').backgrounds.map(norm)).toContain('#e0e0e0');
    await unmountAll();
    const dark = scan(await draw('FaceTile', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.lineGrey));
    expect(dark).not.toContain('#e0e0e0');
  });

  it('the Find people sheet: white sheet today, a Dark panel on Dark', async () => {
    expect(scan(await draw('FindPeopleSheet', 'white'), 'white').backgrounds.map(norm)).toContain('#ffffff');
    await unmountAll();
    const dark = scan(await draw('FindPeopleSheet', 'dark'), 'dark').backgrounds.map(norm);
    expect(dark).toContain(norm(palettes.dark.surface));
    expect(dark).not.toContain('#ffffff');
  });
});

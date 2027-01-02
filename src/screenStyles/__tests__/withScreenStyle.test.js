import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import { ScreenStylesService } from '../../services/ScreenStylesService';
import { registerNewScreenForTests, resetNewScreensForTests } from '../registry';
import { useScreenStyle } from '../useScreenStyle';
import { withScreenStyle } from '../withScreenStyle';

let mockUser = { id: 'u-1' };
// 088 T024: the six screen stubs stay empty here, so a screen feature filling one never edits this test.
jest.mock('../screens/home', () => ({ __esModule: true, default: null }));
jest.mock('../screens/journal', () => ({ __esModule: true, default: null }));
jest.mock('../screens/family', () => ({ __esModule: true, default: null }));
jest.mock('../screens/friends', () => ({ __esModule: true, default: null }));
jest.mock('../screens/timeline', () => ({ __esModule: true, default: null }));
jest.mock('../screens/events', () => ({ __esModule: true, default: null }));

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));
jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

// A tiny stateful stand-in for the service's cache.
let store;
let loaded;
let listeners;
let loadResolvers;
const notify = () => act(async () => { [...listeners].forEach((l) => l('classic')); });

const Classic = ({ navigation, route }) => (
  <Text style={{ color: 'black' }} testID="classic">{`classic:${route?.params?.x}:${navigation?.tag}`}</Text>
);
const NewScreen = ({ navigation, route }) => (
  <Text style={{ color: 'black' }} testID="new">{`new:${route?.params?.x}:${navigation?.tag}`}</Text>
);
const newEntry = { Screen: NewScreen, Preview: () => null };

const mounted = [];
const mount = async (element) => {
  let tree;
  await act(async () => { tree = renderer.create(element); });
  mounted.push(tree);
  return tree;
};
const has = (tree, id) => tree.root.findAll((n) => n.props.testID === id).length > 0;

const Probe = ({ id, sink }) => {
  sink.value = useScreenStyle(id);
  return null;
};

let undo;
// Every screen starts with no New version, whatever the real stubs hold (SC-003).
let undoReset;
beforeEach(() => {
  undoReset = resetNewScreensForTests();
  mockUser = { id: 'u-1' };
  store = { owner: 'u-1', screens: { home: 'new' } };
  loaded = true;
  listeners = new Set();
  loadResolvers = [];
  Object.values(ScreenStylesService).forEach((fn) => fn.mockClear?.());
  ScreenStylesService.isLoaded.mockImplementation(() => loaded);
  ScreenStylesService.getCachedScreenStyle.mockImplementation((owner, screen) => (
    owner && owner === store.owner ? (store.screens[screen] ?? 'classic') : 'classic'));
  ScreenStylesService.loadCached.mockImplementation(() => new Promise((resolve) => {
    loadResolvers.push(() => { loaded = true; resolve(); });
    if (loaded) loadResolvers.pop()();
  }));
  ScreenStylesService.addListener.mockImplementation((cb) => { listeners.add(cb); return () => listeners.delete(cb); });
  ScreenStylesService.fetchPlacesStyle.mockImplementation(async () => 'classic');
});
afterEach(() => {
  act(() => { mounted.splice(0).forEach((t) => t.unmount()); });
  if (undo) undo();
  undo = null;
  undoReset();
});

describe('useScreenStyle (084 T004)', () => {
  it('reads classic with no service call when nothing is registered', async () => {
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    await flush();
    expect(sink.value).toBe('classic');
    Object.values(ScreenStylesService).forEach((fn) => fn.mock && expect(fn).not.toHaveBeenCalled());
  });

  it('reads classic for a null id', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const sink = {};
    await mount(<Probe id={null} sink={sink} />);
    await flush();
    expect(sink.value).toBe('classic');
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
    expect(ScreenStylesService.loadCached).not.toHaveBeenCalled();
  });

  it('is null until the local cache is read, then the cached value (no Classic flash)', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    loaded = false;
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBeNull();
    await act(async () => { loadResolvers.forEach((r) => r()); });
    expect(sink.value).toBe('new');
  });

  it('reads the cached value at once when the cache is already loaded', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBe('new');
  });

  it('fetches the choice on focus, and a failed fetch keeps the cache', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    ScreenStylesService.fetchPlacesStyle.mockRejectedValue(new Error('offline'));
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    await flush();
    expect(ScreenStylesService.fetchPlacesStyle).toHaveBeenCalledWith('u-1');
    expect(sink.value).toBe('new');
  });

  it('shows a saved change without a restart', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBe('new');
    store.screens.home = 'classic';
    await notify();
    expect(sink.value).toBe('classic');
    store.screens.home = 'new';
    await notify();
    expect(sink.value).toBe('new');
  });

  it('reads classic for another owner, and for a saved new with no registration', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    store.owner = 'someone-else';
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBe('classic');
    undo();
    undo = null;
    store.owner = 'u-1';
    const sink2 = {};
    await mount(<Probe id="home" sink={sink2} />);
    expect(sink2.value).toBe('classic');
  });

  it('reads classic when nobody is signed in', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    mockUser = null;
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBe('classic');
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
  });

  it('stops listening when unmounted', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const tree = await mount(<Probe id="home" sink={{}} />);
    expect(listeners.size).toBe(1);
    act(() => tree.unmount());
    expect(listeners.size).toBe(0);
  });
});

describe('useScreenStyle with { fetch: false } (084 review fix)', () => {
  const NoFetchProbe = ({ id, sink }) => {
    sink.value = useScreenStyle(id, { fetch: false });
    return null;
  };

  it('reads the cached choice and follows a change, but never asks the server', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const sink = {};
    await mount(<NoFetchProbe id="home" sink={sink} />);
    await flush();
    expect(sink.value).toBe('new');
    expect(ScreenStylesService.loadCached).toHaveBeenCalled();
    store.screens.home = 'classic';
    await notify();
    expect(sink.value).toBe('classic');
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
  });
});

describe('withScreenStyle (084 T004)', () => {
  const nav = { tag: 'nav-1' };
  const route = { params: { x: 7 } };

  it('draws Classic with the same navigation and route, and calls no service, when nothing is registered', async () => {
    const Wrapped = withScreenStyle('home', Classic);
    const tree = await mount(<Wrapped navigation={nav} route={route} />);
    expect(has(tree, 'classic')).toBe(true);
    expect(tree.root.findByProps({ testID: 'classic' }).props.children).toBe('classic:7:nav-1');
    expect(ScreenStylesService.getCachedScreenStyle).not.toHaveBeenCalled();
    expect(ScreenStylesService.fetchPlacesStyle).not.toHaveBeenCalled();
  });

  it('draws nothing until the cache is read, then the New screen with the same navigation and route', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    loaded = false;
    const Wrapped = withScreenStyle('home', Classic);
    const tree = await mount(<Wrapped navigation={nav} route={route} />);
    expect(tree.toJSON()).toBeNull();
    await act(async () => { loadResolvers.forEach((r) => r()); });
    expect(has(tree, 'classic')).toBe(false);
    expect(tree.root.findByProps({ testID: 'new' }).props.children).toBe('new:7:nav-1');
  });

  it('draws Classic when the cached choice is classic, and switches when a save lands', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    store.screens.home = 'classic';
    const Wrapped = withScreenStyle('home', Classic);
    const tree = await mount(<Wrapped navigation={nav} route={route} />);
    expect(has(tree, 'classic')).toBe(true);
    store.screens.home = 'new';
    await notify();
    expect(has(tree, 'new')).toBe(true);
    expect(has(tree, 'classic')).toBe(false);
  });

  it('keeps the Classic displayName', () => {
    const Named = () => null;
    Named.displayName = 'withCaptureFab(Inner)';
    expect(withScreenStyle('home', Named).displayName).toBe('withCaptureFab(Inner)');
    function JournalScreen() { return null; }
    expect(withScreenStyle('journal', JournalScreen).displayName).toBe('JournalScreen');
  });
});

describe('useScreenStyle waits only on the screen-style cache (103 T004, FR-005)', () => {
  it('is null until the screen-style cache is read, then the style', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    loaded = false;
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    expect(sink.value).toBeNull();
    await act(async () => { loadResolvers.forEach((r) => r()); });
    expect(sink.value).toBe('new');
  });

  it('shows the style the moment the choice is loaded, with no cover to wait for', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    const sink = {};
    await mount(<Probe id="home" sink={sink} />);
    await flush();
    expect(sink.value).toBe('new');
  });

  it('draws nothing in the wrapper until the choice is read, then the New screen', async () => {
    undo = registerNewScreenForTests('home', newEntry);
    loaded = false;
    const Wrapped = withScreenStyle('home', Classic);
    const tree = await mount(<Wrapped navigation={{ tag: 'n' }} route={{ params: { x: 1 } }} />);
    expect(tree.toJSON()).toBeNull();
    await act(async () => { loadResolvers.forEach((r) => r()); });
    expect(has(tree, 'new')).toBe(true);
    expect(has(tree, 'classic')).toBe(false);
  });
});

// 111 T003: Family always shows the New screen, whatever the account's saved choice (FR-021).
describe('useScreenStyle for Family (111 T003)', () => {
  it("Family with the cache 'classic' -> 'new'", async () => {
    undo = registerNewScreenForTests('family', newEntry);
    store.screens.family = 'classic';
    const sink = {};
    await mount(<Probe id="family" sink={sink} />);
    expect(sink.value).toBe('new');
  });

  it("Family with no cache -> 'new' (no flash of Classic, no waiting)", async () => {
    undo = registerNewScreenForTests('family', newEntry);
    loaded = false;
    store.owner = null;
    const sink = {};
    await mount(<Probe id="family" sink={sink} />);
    expect(sink.value).toBe('new');
  });

  it('Home and the other ids still follow the cache', async () => {
    const undos = ['home', 'journal', 'friends', 'places'].map((id) => registerNewScreenForTests(id, newEntry));
    store.screens = { family: 'classic', home: 'new', journal: 'classic', friends: 'new', places: 'classic' };
    const sinks = {};
    const Many = () => ['home', 'journal', 'friends', 'places'].map((id) => {
      sinks[id] = {};
      return <Probe key={id} id={id} sink={sinks[id]} />;
    });
    await mount(<Many />);
    expect(Object.fromEntries(Object.entries(sinks).map(([k, v]) => [k, v.value])))
      .toEqual({ home: 'new', journal: 'classic', friends: 'new', places: 'classic' });
    undos.forEach((u) => u());
  });

  it('a screen with no New registered stays classic for Family too', async () => {
    const sink = {};
    await mount(<Probe id="family" sink={sink} />);
    expect(sink.value).toBe('classic');
  });

  it('sends no save request', async () => {
    undo = registerNewScreenForTests('family', newEntry);
    store.screens.family = 'classic';
    await mount(<Probe id="family" sink={{}} />);
    await flush();
    expect(ScreenStylesService.saveScreenStyle).not.toHaveBeenCalled();
  });
});

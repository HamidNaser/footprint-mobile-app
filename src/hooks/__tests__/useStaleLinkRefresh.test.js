/**
 * 049 T015 (FR-007, US2-AS3, owner decision Q7 A): after more than 20 hours in the background,
 * the phone app's screens remount on the same route when it is active again, so each screen
 * fetches fresh picture links. Never while the person is writing or uploading: a compose,
 * capture, interview or import screen open, an upload or recording running, or a text input
 * holding typed, unsaved words -- in those cases it is tried again at the next return.
 *
 * Mounted against a real `NavigationContainer` and native stack, so "the same route" is the
 * navigator's own answer, not a mock's. Time and AppState are injected.
 */
import React, { useEffect } from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  useStaleLinkRefresh,
  STALE_AFTER_MS,
  WRITING_ROUTES,
} from '../useStaleLinkRefresh';
import { hold, isBusy, resetForTests, useBusyWhile } from '../../services/busyRegistry';

global.IS_REACT_ACT_ENVIRONMENT = true;

const HOUR = 60 * 60 * 1000;

function fakeAppState(initial = 'active') {
  const listeners = new Set();
  return {
    currentState: initial,
    addEventListener: jest.fn((event, fn) => {
      listeners.add(fn);
      return { remove: () => listeners.delete(fn) };
    }),
    emit(next) {
      this.currentState = next;
      listeners.forEach((fn) => fn(next));
    },
    listenerCount: () => listeners.size,
  };
}

function fakeClock(start = 1_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms) => { t += ms; },
  };
}

// How many times each screen has mounted -- a remount is a second mount of the same screen.
let mounts;

function makeScreen(name) {
  function Screen({ route }) {
    useEffect(() => { mounts[name] = (mounts[name] || 0) + 1; }, []);
    return <Text testID={`screen-${name}`}>{`${name}:${route.params?.id ?? ''}`}</Text>;
  }
  Screen.displayName = name;
  return Screen;
}

const ROUTES = ['Home', 'Detail', ...WRITING_ROUTES];
const SCREENS = Object.fromEntries(ROUTES.map((n) => [n, makeScreen(n)]));
const Stack = createNativeStackNavigator();

let nav;

function Harness({ appState, clock, enabled = true, isTyping = () => false }) {
  const navigationRef = useNavigationContainerRef();
  nav = navigationRef;
  const { navigationKey, initialState, onReady } = useStaleLinkRefresh({
    navigationRef,
    enabled,
    appState,
    now: clock.now,
    isTyping,
  });
  return (
    <NavigationContainer key={navigationKey} ref={navigationRef} initialState={initialState} onReady={onReady}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {ROUTES.map((n) => <Stack.Screen key={n} name={n} component={SCREENS[n]} />)}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

let tree;
async function mount(props) {
  await act(async () => { tree = renderer.create(<Harness {...props} />); });
}
async function go(name, params) {
  await act(async () => { nav.navigate(name, params); });
}
async function away(appState, clock, ms, via = ['background']) {
  await act(async () => { via.forEach((s) => appState.emit(s)); });
  clock.advance(ms);
  await act(async () => { appState.emit('active'); });
}
// The stack keeps the screens beneath mounted, so read the Detail screen itself.
const shown = () => tree.root.findByProps({ testID: 'screen-Detail' }).props.children;

beforeEach(() => {
  mounts = {};
  resetForTests();
});
afterEach(async () => {
  if (tree) { await act(async () => { tree.unmount(); }); tree = null; }
  jest.restoreAllMocks();
});

describe('useStaleLinkRefresh', () => {
  it('waits more than 20 hours: the threshold is 72,000,000 ms', () => {
    expect(STALE_AFTER_MS).toBe(72_000_000);
  });

  it('a fresh return (20 hours exactly) remounts nothing', async () => {
    const appState = fakeAppState(); const clock = fakeClock();
    await mount({ appState, clock });
    await go('Detail', { id: 'e1' });
    await away(appState, clock, STALE_AFTER_MS);
    expect(mounts.Detail).toBe(1);
    expect(shown()).toBe('Detail:e1');
  });

  it('a stale return while idle remounts the screens on the same route, params kept', async () => {
    const appState = fakeAppState(); const clock = fakeClock();
    await mount({ appState, clock });
    await go('Detail', { id: 'e1' });
    await away(appState, clock, STALE_AFTER_MS + 1);
    expect(mounts.Detail).toBe(2);
    expect(mounts.Home).toBe(2); // the screen beneath remounts too, so it fetches fresh links
    expect(nav.getCurrentRoute().name).toBe('Detail');
    expect(shown()).toBe('Detail:e1');
    // and Back still leads where it did
    await act(async () => { nav.goBack(); });
    expect(nav.getCurrentRoute().name).toBe('Home');
  });

  it('measures from the first change away from active (iOS: inactive, then background)', async () => {
    const appState = fakeAppState(); const clock = fakeClock();
    await mount({ appState, clock });
    await act(async () => { appState.emit('inactive'); });
    clock.advance(STALE_AFTER_MS);
    await act(async () => { appState.emit('background'); });
    clock.advance(1);
    await act(async () => { appState.emit('active'); });
    expect(mounts.Home).toBe(2);
  });

  it('does nothing when signed out (not enabled)', async () => {
    const appState = fakeAppState(); const clock = fakeClock();
    await mount({ appState, clock, enabled: false });
    await away(appState, clock, 21 * HOUR);
    expect(mounts.Home).toBe(1);
  });

  describe('skipped while writing or uploading', () => {
    it.each(WRITING_ROUTES)('skips while %s is open', async (route) => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      await go(route);
      await away(appState, clock, 21 * HOUR);
      expect(mounts[route]).toBe(1);
      expect(mounts.Home).toBe(1);
    });

    it('covers exactly compose/capture/interview/import screens and the other writing screens', () => {
      expect([...WRITING_ROUTES].sort()).toEqual(
        ['Capture', 'EventForm', 'Import', 'InterviewMode', 'UndatedPhotos'].sort(),
      );
    });

    it('skips while a writing screen is anywhere in the stack, not only on top', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      await go('Capture');
      await act(async () => { nav.dispatch({ type: 'PUSH', payload: { name: 'Detail', params: { id: 'x' } } }); });
      expect(nav.getCurrentRoute().name).toBe('Detail');
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Capture).toBe(1);
    });

    it.each(['upload', 'recording', 'compose', 'typing'])('skips while the busy registry is held (%s)', async (reason) => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      const release = hold(reason);
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Home).toBe(1);
      release();
    });

    it('skips while a text input has focus (default check: TextInput.State)', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      // No isTyping override: the hook's own default reads the focused input.
      const focused = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({});
      await act(async () => {
        tree = renderer.create(<DefaultTypingHarness appState={appState} clock={clock} />);
      });
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Home).toBe(1);
      focused.mockReturnValue(null);
      await away(appState, clock, 1000);
      expect(mounts.Home).toBe(2);
    });

    it('skips while injected isTyping says words are being typed', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock, isTyping: () => true });
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Home).toBe(1);
    });
  });

  describe('tried again at the next return', () => {
    it('after an upload finishes, a short trip away is enough', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      await go('Detail', { id: 'e2' });
      const release = hold('upload');
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Detail).toBe(1);
      release();
      // nothing happens merely because the upload finished: it waits for the next return
      expect(mounts.Detail).toBe(1);
      await away(appState, clock, 5 * 60 * 1000);
      expect(mounts.Detail).toBe(2);
      expect(shown()).toBe('Detail:e2');
    });

    it('after leaving a writing screen', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      await go('Capture');
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Capture).toBe(1);
      await act(async () => { nav.goBack(); });
      await away(appState, clock, 1000);
      expect(mounts.Home).toBe(2);
    });

    it('refreshes once: the return after a refresh is fresh again', async () => {
      const appState = fakeAppState(); const clock = fakeClock();
      await mount({ appState, clock });
      await away(appState, clock, 21 * HOUR);
      expect(mounts.Home).toBe(2);
      await away(appState, clock, 1000);
      expect(mounts.Home).toBe(2);
    });
  });
});

function DefaultTypingHarness({ appState, clock }) {
  const navigationRef = useNavigationContainerRef();
  nav = navigationRef;
  const { navigationKey, initialState, onReady } = useStaleLinkRefresh({
    navigationRef, appState, now: clock.now,
  });
  return (
    <NavigationContainer key={navigationKey} ref={navigationRef} initialState={initialState} onReady={onReady}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {ROUTES.map((n) => <Stack.Screen key={n} name={n} component={SCREENS[n]} />)}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

describe('busyRegistry', () => {
  it('hold returns an idempotent release that frees only its own hold', () => {
    const a = hold('upload');
    const b = hold('recording');
    expect(isBusy()).toBe(true);
    a(); a();
    expect(isBusy()).toBe(true);
    b();
    expect(isBusy()).toBe(false);
  });

  it('useBusyWhile holds while true, releases when false and on unmount', async () => {
    function Probe({ on }) { useBusyWhile(on, 'typing'); return null; }
    let t;
    await act(async () => { t = renderer.create(<Probe on={false} />); });
    expect(isBusy()).toBe(false);
    await act(async () => { t.update(<Probe on />); });
    expect(isBusy()).toBe(true);
    await act(async () => { t.update(<Probe on={false} />); });
    expect(isBusy()).toBe(false);
    await act(async () => { t.update(<Probe on />); });
    await act(async () => { t.unmount(); });
    expect(isBusy()).toBe(false);
  });
});

/**
 * 069 T061 follow-up -- a saved event link never outlives the sign-in it was kept for: if the
 * navigator is not ready when the person signs in, the link is dropped (never kept for a later,
 * possibly different, sign-in); a launch URL that is read after sign-in already happened is ignored.
 */
import React from 'react';
import { Linking } from 'react-native';
import { create, act } from 'react-test-renderer';
import { useSavedEventLink, eventIdFromUrl } from '../eventLink';

global.IS_REACT_ACT_ENVIRONMENT = true;

function Harness({ navigationRef, isAuthenticated, isLoading = false }) {
  useSavedEventLink({ navigationRef, isAuthenticated, isLoading });
  return null;
}

describe('useSavedEventLink', () => {
  let tree; let urlListeners; let resolveInitial; let ready; let navigationRef;

  beforeEach(() => {
    urlListeners = [];
    ready = true;
    navigationRef = { isReady: () => ready, navigate: jest.fn() };
    jest.spyOn(Linking, 'getInitialURL').mockImplementation(() => new Promise((r) => { resolveInitial = r; }));
    jest.spyOn(Linking, 'addEventListener').mockImplementation((event, fn) => {
      urlListeners.push(fn);
      return { remove: () => { urlListeners = urlListeners.filter((l) => l !== fn); } };
    });
  });
  afterEach(() => { act(() => tree.unmount()); jest.restoreAllMocks(); });

  const render = async (props) => { await act(async () => { tree = create(<Harness navigationRef={navigationRef} {...props} />); }); };
  const rerender = async (props) => { await act(async () => { tree.update(<Harness navigationRef={navigationRef} {...props} />); }); };
  const open = async (url) => { await act(async () => { urlListeners.forEach((fn) => fn({ url })); }); };

  it('opens a saved link once when the person signs in and the navigator is ready', async () => {
    await render({ isAuthenticated: false });
    await open('footprint://events/ev1');
    await rerender({ isAuthenticated: true });
    expect(navigationRef.navigate).toHaveBeenCalledTimes(1);
    expect(navigationRef.navigate).toHaveBeenCalledWith('EventDetail', { eventId: 'ev1' });
  });

  it('drops the saved link when the navigator is not ready at sign-in, and never opens it for a later sign-in', async () => {
    await render({ isAuthenticated: false });
    await open('footprint://events/ev1');
    ready = false;
    await rerender({ isAuthenticated: true });
    expect(navigationRef.navigate).not.toHaveBeenCalled();

    // Later: signed out, then a (different) person signs in with the navigator ready.
    await rerender({ isAuthenticated: false });
    ready = true;
    await rerender({ isAuthenticated: true });
    expect(navigationRef.navigate).not.toHaveBeenCalled();
  });

  it('ignores a launch URL that is read after sign-in already happened', async () => {
    await render({ isAuthenticated: false });
    await rerender({ isAuthenticated: true });
    await act(async () => { resolveInitial('footprint://events/late'); });
    expect(navigationRef.navigate).not.toHaveBeenCalled();
    // And it is not kept for a later sign-in either.
    await rerender({ isAuthenticated: false });
    await rerender({ isAuthenticated: true });
    expect(navigationRef.navigate).not.toHaveBeenCalled();
  });

  it('still keeps a launch URL that is read while signed out', async () => {
    await render({ isAuthenticated: false });
    await act(async () => { resolveInitial('footprint://events/early'); });
    await rerender({ isAuthenticated: true });
    expect(navigationRef.navigate).toHaveBeenCalledWith('EventDetail', { eventId: 'early' });
  });
});

describe('eventIdFromUrl', () => {
  it('reads the id and nothing else', () => {
    expect(eventIdFromUrl('footprint://events/ev1')).toBe('ev1');
    expect(eventIdFromUrl('footprint://events/ev1/')).toBe('ev1');
    expect(eventIdFromUrl('footprint://events')).toBeNull();
    expect(eventIdFromUrl('https://x/events/ev1')).toBeNull();
  });
});

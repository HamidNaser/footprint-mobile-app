// 092 T012 (FR-017): one open actions list at a time, keyed `<place>:<friendId>`; the same dots
// closes it; a tab change closes it; Android Back closes it only while the screen is focused.
let mockFocus;
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect) => {
    const ReactLib = require('react');
    ReactLib.useEffect(() => {
      let cleanup;
      const sub = {
        focus: () => { if (typeof cleanup === 'function') cleanup(); cleanup = effect(); },
        blur: () => { if (typeof cleanup === 'function') cleanup(); cleanup = undefined; },
      };
      mockFocus.subs.add(sub);
      if (mockFocus.focused) sub.focus();
      return () => { mockFocus.subs.delete(sub); sub.blur(); };
    }, [effect]);
  },
}));

import React from 'react';
import { BackHandler } from 'react-native';
import renderer, { act } from 'react-test-renderer';

import { useOpenActions, openKeyOf } from '../useOpenActions';

let hook;
let back;
function Probe({ tab }) {
  hook = useOpenActions(tab);
  return null;
}
const mount = (tab = 'list') => {
  let t;
  act(() => { t = renderer.create(<Probe tab={tab} />); });
  return t;
};
const pressBack = () => {
  let handled = false;
  act(() => { for (const h of [...back].reverse()) { if (h()) { handled = true; break; } } });
  return handled;
};

beforeEach(() => {
  mockFocus = { focused: true, subs: new Set() };
  back = new Set();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, handler) => {
    back.add(handler);
    return { remove: () => back.delete(handler) };
  });
});
afterEach(() => jest.restoreAllMocks());

describe('useOpenActions', () => {
  it('builds the three kinds of key', () => {
    expect(openKeyOf('card', 'f1')).toBe('card:f1');
    expect(openKeyOf('g7', 'f1')).toBe('g7:f1');
    expect(openKeyOf('ungrouped', 'f1')).toBe('ungrouped:f1');
  });

  it('starts with nothing open', () => {
    mount();
    expect(hook.openKey).toBeNull();
    expect(hook.isOpen('card', 'f1')).toBe(false);
  });

  it('opens one list; opening another closes the first', () => {
    mount();
    act(() => hook.toggle('card', 'f1'));
    expect(hook.openKey).toBe('card:f1');
    expect(hook.isOpen('card', 'f1')).toBe(true);
    act(() => hook.toggle('g7', 'f2'));
    expect(hook.openKey).toBe('g7:f2');
    expect(hook.isOpen('card', 'f1')).toBe(false);
  });

  it('the same person in two places is two keys', () => {
    mount();
    act(() => hook.toggle('g7', 'f1'));
    expect(hook.isOpen('ungrouped', 'f1')).toBe(false);
    act(() => hook.toggle('ungrouped', 'f1'));
    expect(hook.openKey).toBe('ungrouped:f1');
  });

  it('pressing the same dots closes it', () => {
    mount();
    act(() => hook.toggle('card', 'f1'));
    act(() => hook.toggle('card', 'f1'));
    expect(hook.openKey).toBeNull();
  });

  it('a tab change closes it', () => {
    const t = mount('list');
    act(() => hook.toggle('card', 'f1'));
    act(() => t.update(<Probe tab="tree" />));
    expect(hook.openKey).toBeNull();
  });

  it('Back closes it while focused and handles the press', () => {
    mount();
    act(() => hook.toggle('card', 'f1'));
    expect(pressBack()).toBe(true);
    expect(hook.openKey).toBeNull();
  });

  it('Back passes through when nothing is open', () => {
    mount();
    expect(pressBack()).toBe(false);
  });

  it('Back is not registered while the screen is blurred, and does not close', () => {
    mount();
    act(() => hook.toggle('card', 'f1'));
    act(() => { mockFocus.focused = false; mockFocus.subs.forEach((s) => s.blur()); });
    expect(back.size).toBe(0);
    expect(pressBack()).toBe(false);
    expect(hook.openKey).toBe('card:f1');
    act(() => { mockFocus.focused = true; mockFocus.subs.forEach((s) => s.focus()); });
    expect(pressBack()).toBe(true);
    expect(hook.openKey).toBeNull();
  });

  it('close() closes and removes the listener on unmount', () => {
    const t = mount();
    act(() => hook.toggle('card', 'f1'));
    act(() => hook.close());
    expect(hook.openKey).toBeNull();
    act(() => t.unmount());
    expect(back.size).toBe(0);
  });
});

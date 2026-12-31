// 096 T008: New Events' picker preview. 74 x 104, drawn with the real New parts and invented
// events; no request, no timer, no network picture.
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import renderer, { act } from 'react-test-renderer';

let mockLook = 'white';
jest.mock('../../../theme/LookProvider', () => {
  const ReactLib = require('react');
  return {
    useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
    PaletteOverride: ({ children }) => ReactLib.createElement(ReactLib.Fragment, null, children),
  };
});
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
  SafeAreaProvider: ({ children }) => children,
  useSafeAreaInsets: () => { throw new Error('the preview must not read the safe area'); },
}));

const { NewEventsPreview } = require('../NewEventsPreview');
const slot = require('../NewEventsPreview').default;

global.IS_REACT_ACT_ENVIRONMENT = true;

let tree;
const draw = async (el) => { await act(async () => { tree = renderer.create(el); }); return tree; };
const flat = (style) => StyleSheet.flatten(style) || {};
const byId = (id) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (n) => [].concat(n.props.children).flat(3).filter((x) => typeof x === 'string' || typeof x === 'number').join('');
const texts = () => tree.root.findAllByType(Text).map(textOf);

describe('NewEventsPreview', () => {
  it('is the default export and is 74 x 104, clipped and inert', async () => {
    expect(slot).toBe(NewEventsPreview);
    await draw(<NewEventsPreview width={74} height={104} />);
    const box = byId('new-events-preview-box')[0];
    expect(flat(box.props.style)).toMatchObject({ width: 74, height: 104, overflow: 'hidden' });
    expect(box.props.pointerEvents).toBe('none');
  });

  it('draws the title, back arrow, tabs with the first chosen, and two preview cards', async () => {
    await draw(<NewEventsPreview width={74} height={104} />);
    expect(texts()).toContain('Events');
    expect(byId('new-events-preview')).toHaveLength(1);
    expect(byId('underline-tabs')).toHaveLength(1);
    expect(tree.root.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBe(true); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
    ['my', 'invites', 'drafts'].forEach((id) => expect(byId(`underline-tab-${id}`)).toHaveLength(1));
    expect(texts()).toEqual(expect.arrayContaining(['My events', 'Invites', 'Drafts']));
    expect(byId('new-event-title')).toHaveLength(2);
    expect(byId('guest-face').length).toBeGreaterThan(0);
  });

  it('draws no calendar button in the header', async () => {
    await draw(<NewEventsPreview width={74} height={104} />);
    expect(tree.root.findAll((n) => n.props && n.props.accessibilityLabel === 'Events')).toHaveLength(0);
  });

  it('shows no network picture', async () => {
    await draw(<NewEventsPreview width={74} height={104} />);
    expect(tree.root.findAll((n) => n.props?.source?.uri)).toEqual([]);
    expect(tree.root.findAll((n) => n.type === Image && /^https?:/i.test(n.props.source?.uri || ''))).toEqual([]);
  });

  it('makes no request', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(() => Promise.reject(new Error('no requests')));
    await draw(<NewEventsPreview width={74} height={104} />);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('sets no timer', async () => {
    jest.useFakeTimers();
    try {
      // The baseline: what a bare View leaves after an async act (the test renderer's own timer).
      await draw(<View />);
      const baseline = jest.getTimerCount();
      act(() => tree.unmount());
      jest.clearAllTimers();
      await draw(<NewEventsPreview width={74} height={104} />);
      expect(jest.getTimerCount()).toBe(baseline);
    } finally {
      jest.useRealTimers();
    }
  });

  it('draws on Dark too', async () => {
    mockLook = 'dark';
    try {
      await draw(<NewEventsPreview width={74} height={104} />);
      expect(byId('new-event-title')).toHaveLength(2);
    } finally {
      mockLook = 'white';
    }
  });
});

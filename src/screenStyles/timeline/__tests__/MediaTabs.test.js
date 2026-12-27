// 094 T018 (FR-017): New Timeline's Photos / Map switch -- the frame's UnderlineTabs, `tab` roles,
// the chosen tab selected, a tap reporting the tab's id, today's words.
let mockLook = 'white';
const mockCover = '#0066ad';

jest.mock('../../../theme/LookProvider', () => ({
  useLook: () => ({ look: mockLook, palette: require('../../../theme/palettes').palettes[mockLook] }),
}));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => mockCover }));

import React from 'react';
import renderer, { act } from 'react-test-renderer';

import { MediaTabs } from '../MediaTabs';
import { UnderlineTabs } from '../../frame/UnderlineTabs';

const mount = (el) => { let t; act(() => { t = renderer.create(el); }); return t; };
const hosts = (t, id) => t.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const TABS = [{ id: 'photos', label: 'Photos' }, { id: 'map', label: 'Map' }];

describe('MediaTabs', () => {
  it('draws the frame UnderlineTabs with the given tabs, active id and handler', () => {
    const onChange = jest.fn();
    const t = mount(<MediaTabs tabs={TABS} activeId="map" onChange={onChange} />);
    const u = t.root.findByType(UnderlineTabs);
    expect(u.props.tabs).toBe(TABS);
    expect(u.props.activeId).toBe('map');
    expect(u.props.onChange).toBe(onChange);
    expect(u.props.paleLine).toBe(true); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
  });

  it('gives each tab the tab role, with the chosen one selected', () => {
    const t = mount(<MediaTabs tabs={TABS} activeId="photos" onChange={jest.fn()} />);
    const photos = hosts(t, 'underline-tab-photos')[0];
    const map = hosts(t, 'underline-tab-map')[0];
    expect(photos.props.accessibilityRole).toBe('tab');
    expect(map.props.accessibilityRole).toBe('tab');
    expect(photos.props.accessibilityState).toEqual({ selected: true });
    expect(map.props.accessibilityState).toEqual({ selected: false });
  });

  it('reports the tapped tab id', () => {
    const onChange = jest.fn();
    const t = mount(<MediaTabs tabs={TABS} activeId="photos" onChange={onChange} />);
    const tab = t.root.findAll((n) => n.props.testID === 'underline-tab-map' && typeof n.props.onPress === 'function')[0];
    act(() => { tab.props.onPress(); });
    expect(onChange).toHaveBeenCalledWith('map');
  });

  it('puts an optional testID on a wrapper so today\'s switch id stays findable', () => {
    const t = mount(<MediaTabs tabs={TABS} activeId="photos" onChange={jest.fn()} testID="year-media-mode-toggle" />);
    expect(hosts(t, 'year-media-mode-toggle')).toHaveLength(1);
  });

  it.each([['white'], ['dark']])('renders in %s', (look) => {
    mockLook = look;
    const t = mount(<MediaTabs tabs={TABS} activeId="photos" onChange={jest.fn()} />);
    expect(hosts(t, 'underline-tab-label-photos')).toHaveLength(1);
    mockLook = 'white';
  });
});

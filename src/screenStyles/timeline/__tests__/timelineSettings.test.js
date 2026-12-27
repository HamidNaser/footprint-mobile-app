/**
 * 094 T013 (review follow-up from T012; FR-002): Settings -> "Screen styles" with the real timeline
 * stub registered. The page shows a "TIMELINE SCREEN" section with the Classic and New options, the
 * New option draws `NewTimelinePreview`, and Classic is chosen and in use by default.
 *
 * Modelled on 084's `screens/__tests__/ScreenStylesScreen.screens.test.js`, except that the timeline
 * stub is left real (the other five stay empty). `TimelineScreen` itself is stubbed: Settings never
 * draws the screen, only the preview, and the stub module imports it.
 */
jest.unmock('../../../services/ScreenStylesService');

jest.mock('../../screens/home', () => ({ __esModule: true, default: null }));
jest.mock('../../screens/journal', () => ({ __esModule: true, default: null }));
jest.mock('../../screens/family', () => ({ __esModule: true, default: null }));
jest.mock('../../screens/friends', () => ({ __esModule: true, default: null }));
jest.mock('../../screens/events', () => ({ __esModule: true, default: null }));

jest.mock('../../../screens/TimelineScreen', () => ({ __esModule: true, default: () => null }));
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children),
    SafeAreaProvider: ({ children }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactLib = require('react');
  const { Text } = require('react-native');
  const Icon = ({ name }) => ReactLib.createElement(Text, null, name ?? '');
  return { Ionicons: Icon, MaterialIcons: Icon, FontAwesome: Icon };
});

jest.mock('../../../components/media/DerivativeImage', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { __esModule: true, default: (props) => ReactLib.createElement(View, { style: props.style }) };
});

jest.mock('@react-navigation/native', () => {
  const ReactForMock = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
    useFocusEffect: (effect) => {
      ReactForMock.useEffect(() => effect(), [effect]);
    },
  };
});

jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-owner', firstName: 'Layla' } }),
}));

const mockStore = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
    setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
    removeItem: jest.fn(async (k) => { delete mockStore[k]; }),
  },
}));

const mockGetAppearance = jest.fn();
jest.mock('../../../api/SettingsApi', () => ({
  SettingsApi: {
    getAppearance: (...a) => mockGetAppearance(...a),
    updateScreenStyles: jest.fn(),
    updateScreenStyle: jest.fn(),
  },
}));

jest.mock('../../../services/SettingsService', () => {
  const service = {
    getUserId: async () => 'u-owner',
    getTheme: async () => null,
    setTheme: async () => {},
    addListener: () => () => {},
  };
  return { __esModule: true, SettingsService: service, default: service };
});

import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

import ScreenStylesScreen from '../../../screens/ScreenStylesScreen';
import { ScreenStylesService } from '../../../services/ScreenStylesService';
import { LookProvider } from '../../../theme/LookProvider';
import { getNewScreen } from '../../registry';
import { NewTimelinePreview } from '../NewTimelinePreview';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (node) =>
  [].concat(node.children).map((c) => (typeof c === 'string' ? c : textOf(c))).join('');
const any = (tree, id) => tree.root.findAll((n) => n.props.testID === id);
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

let tree;
beforeEach(async () => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockGetAppearance.mockReset();
  mockGetAppearance.mockResolvedValue({ placesStyle: null });
  await ScreenStylesService.clear();
});
afterEach(() => { if (tree) act(() => { tree.unmount(); }); tree = null; });

it.each(['white', 'dark'])('%s: shows a Timeline section with Classic and New, the New preview, Classic the default', async (look) => {
  expect(getNewScreen('timeline')?.Preview).toBe(NewTimelinePreview);
  await act(async () => {
    tree = renderer.create(
      <LookProvider initialLook={look}>
        <ScreenStylesScreen navigation={{ goBack: jest.fn(), navigate: jest.fn() }} />
      </LookProvider>,
    );
  });
  await flush();

  const headings = tree.root.findAllByType(Text).map(textOf).filter((t) => /^[A-Z]+ SCREEN$/.test(t));
  expect(headings).toEqual(['PLACES SCREEN', 'TIMELINE SCREEN']);

  const classic = any(tree, 'screen-styles-timeline-option-classic');
  const fresh = any(tree, 'screen-styles-timeline-option-new');
  expect(classic.length).toBeGreaterThan(0);
  expect(fresh.length).toBeGreaterThan(0);
  const selected = (nodes) => nodes.find((n) => n.props.accessibilityState)?.props.accessibilityState.selected;
  expect(selected(classic)).toBe(true);
  expect(selected(fresh)).toBe(false);
  expect(any(tree, 'screen-styles-timeline-in-use-classic').length).toBeGreaterThan(0);
  expect(any(tree, 'screen-styles-timeline-in-use-new')).toHaveLength(0);

  const preview = any(tree, 'screen-styles-timeline-preview-new')[0];
  expect(preview).toBeDefined();
  expect(preview.findAllByType(NewTimelinePreview)).toHaveLength(1);
  expect(preview.findByType(require('../../frame/UnderlineTabs').UnderlineTabs).props.paleLine).toBe(true); // 096-Q1 (answer B): only New Events and New Timeline draw the paler tab line.
  expect(preview.findAllByType(Text).map(textOf)).toContain('Timeline');
});

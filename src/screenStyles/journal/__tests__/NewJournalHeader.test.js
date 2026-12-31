// 090 T003: the New Journal header wraps the frame's NewHeader (FR-002, FR-005, FR-022).
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

const mockNavigate = jest.fn();
let mockWidth = 430;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: (props) => <View {...props} testID={props.testID || 'safe-area'} /> };
});
jest.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u-1', name: 'Reem Naser', avatarUrl: 'https://img.example/me.png' } }),
}));
jest.mock('../../../theme/LookProvider', () => ({ useLook: () => ({ look: 'white' }) }));
jest.mock('../../../hooks/useCoverColour', () => ({ useCoverColour: () => '#0066ad' }));
jest.mock('@expo/vector-icons', () => {
  const { Text: T } = require('react-native');
  return { Ionicons: ({ name }) => <T style={{ color: '#000' }}>{name}</T> };
});
jest.mock('../../../theme/scriptFont', () => ({ useScriptFont: () => 'DancingScript' }));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: 1 }),
}));

const { default: NewJournalHeader } = require('../NewJournalHeader');
const { Pressable } = require('react-native');

const sync = <Text testID="sync-node" style={{ color: '#000' }}>Synced</Text>;
const cloud = (
  <Pressable testID="journal-header-photos" accessibilityLabel="Photos">
    <Text style={{ color: '#000' }}>cloud</Text>
  </Pressable>
);

const mount = (props) => {
  let tree;
  act(() => {
    tree = renderer.create(
      <NewJournalHeader syncStatus={sync} cloudButton={cloud} bellDot={false} {...props} />,
    );
  });
  return tree;
};
const ids = (tree, id) => tree.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
const labelIndex = (tree, label) => tree.root
  .findAll((n) => typeof n.type === 'string' && n.props.accessibilityLabel === label);

beforeEach(() => { mockWidth = 430; mockNavigate.mockClear(); });

describe('NewJournalHeader', () => {
  it('titles the screen Journal', () => {
    const tree = mount();
    expect(ids(tree, 'new-header-title')[0].props.children).toBe('Journal');
  });

  it('draws sync status, cloud button, then calendar, bell, picture, in that order', () => {
    const tree = mount();
    const order = tree.root.findAll(
      (n) => typeof n.type === 'string'
        && (n.props.testID === 'sync-node' || n.props.testID === 'journal-header-photos'
          || ['new-header-events', 'new-header-bell', 'new-header-profile'].includes(n.props.testID)),
    ).map((n) => n.props.testID || n.props.accessibilityLabel);
    const dedup = order.filter((x, i) => order.indexOf(x) === i);
    expect(dedup).toEqual(['sync-node', 'journal-header-photos', 'new-header-events', 'new-header-bell', 'new-header-profile']);
  });

  it('keeps the frame actions: Events and Profile open their screens', () => {
    const tree = mount();
    const comp = (l) => tree.root.findAll(
      (n) => n.props.accessibilityLabel === l && typeof n.type !== 'string' && n.props.onPress,
    )[0];
    act(() => { comp('Events').props.onPress(); });
    act(() => { comp('My Profile').props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('Events');
    expect(mockNavigate).toHaveBeenCalledWith('Profile');
  });

  it('passes bellDot to the frame', () => {
    expect(JSON.stringify(mount({ bellDot: true }).toJSON())).not.toBe(
      JSON.stringify(mount({ bellDot: false }).toJSON()),
    );
  });

  it('has no back arrow and no date control', () => {
    const tree = mount();
    expect(ids(tree, 'new-header-back')).toHaveLength(0);
    expect(labelIndex(tree, 'Previous day')).toHaveLength(0);
    expect(labelIndex(tree, 'Next day')).toHaveLength(0);
  });

  it('under 390 wide moves the sync status under the title; nothing is missing', () => {
    mockWidth = 360;
    const tree = mount();
    expect(ids(tree, 'sync-node')).toHaveLength(1);
    expect(ids(tree, 'journal-header-photos')).toHaveLength(1);
    ['Events', 'Notifications', 'My Profile'].forEach((l) => expect(labelIndex(tree, l).length).toBeGreaterThan(0));
    const below = ids(tree, 'new-journal-header-below');
    expect(below).toHaveLength(1);
    expect(below[0].findAll((n) => n.props.testID === 'sync-node')).not.toHaveLength(0);
  });

  it('at 390 or wider the sync status stays in the row, with no below area', () => {
    mockWidth = 390;
    const tree = mount();
    expect(ids(tree, 'new-journal-header-below')).toHaveLength(0);
    expect(ids(tree, 'sync-node')).toHaveLength(1);
  });
});

describe('102 T008: the quiet header', () => {
  const { screenStyleColours } = require('../../../theme/screenStyleColours');
  const { StyleSheet } = require('react-native');

  it('with no sync status, draws the photo button then Events, bell and picture, and no sync node', () => {
    const tree = mount({ syncStatus: undefined });
    expect(ids(tree, 'sync-node')).toHaveLength(0);
    expect(ids(tree, 'new-journal-header-below')).toHaveLength(0);
    const order = tree.root.findAll(
      (n) => typeof n.type === 'string'
        && ['journal-header-photos', 'new-header-events', 'new-header-bell', 'new-header-profile'].includes(n.props.testID),
    ).map((n) => n.props.testID);
    expect(order.filter((x, i) => order.indexOf(x) === i)).toEqual(
      ['journal-header-photos', 'new-header-events', 'new-header-bell', 'new-header-profile'],
    );
    mockWidth = 360;
    expect(ids(mount({ syncStatus: undefined }), 'new-journal-header-below')).toHaveLength(0);
  });

  it('draws the title in the text colour (103 T002: the header title is now the text colour too)', () => {
    const tree = mount();
    const style = StyleSheet.flatten(ids(tree, 'new-header-title')[0].props.style);
    const colours = screenStyleColours('white', '#0066ad');
    expect(style.color).toBe(colours.panel.text);
    expect(style.color).toBe(colours.header.title);
  });
});

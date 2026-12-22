/** 075 T018 -- the full-screen group picture chooser (FR-004, 005, 014, 016; screen 12). */
import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return { SafeAreaView: ({ children, ...rest }) => ReactLib.createElement(View, rest, children) };
});
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));

import GroupPictureScreen, { GROUP_PICTURE_LINES } from '../GroupPictureScreen';
import { EMOJI_PICTURES, ICON_PICTURES } from '../../components/groups/groupPictures';

global.IS_REACT_ACT_ENVIRONMENT = true;

const textOf = (n) => (Array.isArray(n.props.children) ? n.props.children.flat(3) : [n.props.children])
  .filter((c) => typeof c === 'string').join('');
const texts = (root) => root.findAllByType(Text).map(textOf);
const byId = (root, id) => root.findByProps({ testID: id });

let tree;
let navigation;
const mount = (params) => {
  navigation = { goBack: jest.fn(), navigate: jest.fn(), popTo: jest.fn() };
  act(() => { tree = renderer.create(<GroupPictureScreen navigation={navigation} route={{ params }} />); });
  return tree.root;
};
afterEach(() => { act(() => tree.unmount()); });

describe('GroupPictureScreen', () => {
  it('shows all 30 pictures, all 16 icons, Use initials, the only-you line, Cancel and Save', () => {
    const root = mount({ name: 'Close family', picture: '' });
    EMOJI_PICTURES.forEach((e) => expect(byId(root, `picture-${e.key}`)).toBeTruthy());
    ICON_PICTURES.forEach((i) => expect(byId(root, `picture-${i.key}`)).toBeTruthy());
    expect(EMOJI_PICTURES).toHaveLength(30);
    expect(ICON_PICTURES).toHaveLength(16);
    const all = texts(root);
    expect(all).toContain('Use initials');
    expect(all).toContain("Only you see a group's picture.");
    expect(all).toContain('Cancel');
    expect(all).toContain('Save');
    expect(GROUP_PICTURE_LINES.onlyYou).toBe("Only you see a group's picture.");
  });

  it('starts on the current picture (initials when none or unknown)', () => {
    let root = mount({ name: 'Close family', picture: 'emoji:house' });
    expect(byId(root, 'picture-emoji:house').props.accessibilityState.selected).toBe(true);
    expect(byId(root, 'picture-use-initials').props.accessibilityState.selected).toBe(false);
    act(() => tree.unmount());
    root = mount({ name: 'Close family', picture: 'emoji:retired' });
    expect(byId(root, 'picture-use-initials').props.accessibilityState.selected).toBe(true);
  });

  it('Save hands the chosen key back to the Edit screen without calling anything else', () => {
    const root = mount({ name: 'Close family', picture: '' });
    act(() => { byId(root, 'picture-icon:paw').props.onPress(); });
    expect(byId(root, 'picture-icon:paw').props.accessibilityState.selected).toBe(true);
    act(() => { byId(root, 'picture-save').props.onPress(); });
    expect(navigation.popTo).toHaveBeenCalledWith('GroupEdit', { chosenPicture: 'icon:paw' }, { merge: true });
  });

  it('Use initials then Save hands back an empty key', () => {
    const root = mount({ name: 'Close family', picture: 'emoji:house' });
    act(() => { byId(root, 'picture-use-initials').props.onPress(); });
    act(() => { byId(root, 'picture-save').props.onPress(); });
    expect(navigation.popTo).toHaveBeenCalledWith('GroupEdit', { chosenPicture: '' }, { merge: true });
  });

  it('Cancel and back leave without handing anything back', () => {
    const root = mount({ name: 'Close family', picture: '' });
    act(() => { byId(root, 'picture-emoji:cat').props.onPress(); });
    act(() => { byId(root, 'picture-cancel').props.onPress(); });
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    act(() => { byId(root, 'picture-back').props.onPress(); });
    expect(navigation.goBack).toHaveBeenCalledTimes(2);
    expect(navigation.popTo).not.toHaveBeenCalled();
  });

  it('gives each choice a human label', () => {
    const root = mount({ name: 'X', picture: '' });
    expect(byId(root, 'picture-emoji:gamepad').props.accessibilityLabel).toBe('Game controller');
    expect(byId(root, 'picture-emoji:search').props.accessibilityLabel).toBe('Magnifying glass');
    expect(byId(root, 'picture-icon:music').props.accessibilityLabel).toBe('Music note');
  });
});

/* 075 fix: the hand-back must return to the EXISTING Edit screen, never push a second one. */
describe('GroupPictureScreen on a real stack', () => {
  const {
    NavigationContainer, createNavigatorFactory, useNavigationBuilder, StackRouter,
  } = require('@react-navigation/native');

  function Nav({ children, ...rest }) {
    const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, { children, ...rest });
    const route = state.routes[state.index];
    return <NavigationContent>{descriptors[route.key].render()}</NavigationContent>;
  }
  const Stack = createNavigatorFactory(Nav)();

  it('Save pops back to the existing GroupEdit with the picture and pushes nothing', () => {
    const seen = {};
    const Edit = ({ route, navigation }) => { seen.edit = { route, navigation }; return null; };
    const Pick = (props) => { seen.pick = props; return <GroupPictureScreen {...props} />; };
    const Groups = () => null;
    let container;
    const ref = React.createRef();
    act(() => {
      container = renderer.create(
        <NavigationContainer ref={ref}>
          <Stack.Navigator initialRouteName="Groups">
            <Stack.Screen name="Groups" component={Groups} />
            <Stack.Screen name="GroupEdit" component={Edit} />
            <Stack.Screen name="GroupPicture" component={Pick} />
          </Stack.Navigator>
        </NavigationContainer>,
      );
    });
    act(() => { ref.current.navigate('GroupEdit', { group: { id: 'g1', name: 'Close family' } }); });
    act(() => { ref.current.navigate('GroupPicture', { name: 'Close family', picture: '' }); });
    tree = container; // for afterEach
    act(() => { container.root.findByProps({ testID: 'picture-emoji:cat' }).props.onPress(); });
    act(() => { container.root.findByProps({ testID: 'picture-save' }).props.onPress(); });
    const { routes } = ref.current.getRootState();
    expect(routes.map((r) => r.name)).toEqual(['Groups', 'GroupEdit']);
    expect(routes[1].params).toEqual({ group: { id: 'g1', name: 'Close family' }, chosenPicture: 'emoji:cat' });
    expect(seen.edit.route.params.chosenPicture).toBe('emoji:cat');
  });
});

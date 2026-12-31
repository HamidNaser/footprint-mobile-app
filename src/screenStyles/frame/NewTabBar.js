/**
 * 102 T021 (US5 scenarios 1 and 3, FR-020; research R11): the bottom bar on a New-style screen.
 *
 * `AppNavigator`'s `tabBar` renderer draws this, with React Navigation's tab bar props
 * (`state`, `descriptors`, `navigation`, `insets`), when the focused tab's screen is New; Classic
 * screens keep the default `BottomTabBar`.
 *
 * - The navigator's tabs in its own order (Home · Journal · Family · Friends · Places · Timeline),
 *   each an outlined icon over a compact label. The chosen tab is drawn in the look's accent
 *   (`tabBar.activeIcon` / `activeLabel`) on a soft tint (`tabBar.activeTint`); the others are quiet.
 * - A solid background (`tabBar.background`) with a hairline (`tabBar.line`) on top, in flow below
 *   the screen, so the screen and its + button end above it. It pads itself by the safe areas.
 * - Presses work as the default bar's do: `tabPress` (which a listener may prevent), then a navigate
 *   to that tab unless it is already chosen; a long press sends `tabLongPress`. Roles, labels and
 *   selected states are the default bar's, and `tabBarButtonTestID` / `tabBarAccessibilityLabel`
 *   are honoured.
 * - Every button is at least 48 high (NEW_TAB_BAR_HEIGHT), and the six share the width equally.
 * - The navigator is told the bar's height on layout, as the default bar does
 *   (`useBottomTabBarHeight`).
 *
 * Like everything under `frame/`, it imports no registry, stub or `withScreenStyle`.
 */
import React, { useContext } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CommonActions } from '@react-navigation/native';
import { BottomTabBarHeightCallbackContext } from '@react-navigation/bottom-tabs';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { useFrameColours } from './useFrameColours';
import { NEW_TAB_BAR_HEIGHT } from './newTabBarSize';

/** The bar's height above the bottom safe area. */
export { NEW_TAB_BAR_HEIGHT };

// Today's outlined icons, used on every tab (the chosen one too).
const ICONS = {
  Home: 'home-outline',
  Journal: 'book-outline',
  Family: 'people-outline',
  Friends: 'person-add-outline',
  Places: 'map-outline',
  Timeline: 'git-branch-outline',
};

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

const layout = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'stretch', minHeight: NEW_TAB_BAR_HEIGHT },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 2 },
  tint: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 3, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, marginTop: 2 },
});

function labelFor(options, route) {
  if (typeof options.tabBarLabel === 'string') return options.tabBarLabel;
  if (typeof options.title === 'string') return options.title;
  return route.name;
}

function NewTabItem({ route, focused, label, accessibilityLabel, testID, colours, onPress, onLongPress }) {
  const ink = focused ? colours.activeLabel : colours.label;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole={Platform.select({ ios: 'button', default: 'tab' })}
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel}
      aria-selected={focused}
      style={layout.tab}
    >
      <View
        testID={`new-tab-bar-tint-${route.name}`}
        style={[layout.tint, focused ? { backgroundColor: colours.activeTint } : null]}
      >
        <View testID={`new-tab-bar-icon-${route.name}`}>
          <Ionicons
            name={ICONS[route.name] || 'ellipse-outline'}
            size={22}
            color={focused ? colours.activeIcon : colours.icon}
          />
        </View>
      </View>
      <Text
        testID={`new-tab-bar-label-${route.name}`}
        numberOfLines={1}
        style={[layout.label, { color: ink, fontWeight: focused ? '700' : '500' }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function NewTabBar({ state, descriptors, navigation, insets }) {
  const { tabBar } = useFrameColours();
  const contextInsets = useContext(SafeAreaInsetsContext);
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);
  const safe = insets ?? contextInsets ?? NO_INSETS;
  const { routes } = state;

  return (
    <View
      testID="new-tab-bar"
      onLayout={(e) => onHeightChange?.(e.nativeEvent.layout.height)}
      style={[
        layout.bar,
        {
          backgroundColor: tabBar.background,
          borderTopColor: tabBar.line,
          paddingBottom: safe.bottom,
          paddingLeft: safe.left,
          paddingRight: safe.right,
        },
      ]}
    >
      <View testID="new-tab-bar-row" role="tablist" style={layout.row}>
        {routes.map((route, index) => {
          const focused = index === state.index;
          const options = descriptors[route.key]?.options ?? {};
          const label = labelFor(options, route);

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              navigation.dispatch({ ...CommonActions.navigate(route.name, route.params), target: state.key });
            }
          };
          const onLongPress = () => {
            navigation.emit({ type: 'tabLongPress', target: route.key });
          };
          const accessibilityLabel = options.tabBarAccessibilityLabel !== undefined
            ? options.tabBarAccessibilityLabel
            : Platform.OS === 'ios' ? `${label}, tab, ${index + 1} of ${routes.length}` : undefined;

          return (
            <NewTabItem
              key={route.key}
              route={route}
              focused={focused}
              label={label}
              accessibilityLabel={accessibilityLabel}
              testID={options.tabBarButtonTestID ?? `new-tab-bar-${route.name}`}
              colours={tabBar}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </View>
  );
}

export default NewTabBar;

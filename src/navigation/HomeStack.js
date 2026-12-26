/**
 * HomeStack (084 T014) -- the Home tab's own small stack.
 *
 * `HomeMain` is the Home screen, drawn Classic or New (`withScreenStyle`). After it come the pages
 * a New Home screen registers in its stub (`getStackRoutes('home')`), so they open inside the tab
 * and the bottom tab bar stays (FR-009). Headers are hidden: each screen draws its own. Re-tapping
 * the Home tab returns to `HomeMain` (the native stack does that itself). `navigate()` to a root
 * route (`Events`, `Capture`, ...) or another tab still bubbles up from here.
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import HomeScreen from '../screens/HomeScreen';
import { withScreenStyle } from '../screenStyles/withScreenStyle';
import { getStackRoutes } from '../screenStyles/registry';

const Stack = createNativeStackNavigator();

const HomeMainScreen = withScreenStyle('home', HomeScreen);

export default function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HomeMain" component={HomeMainScreen} />
      {getStackRoutes('home').map(({ name, component }) => (
        <Stack.Screen key={name} name={name} component={component} />
      ))}
    </Stack.Navigator>
  );
}

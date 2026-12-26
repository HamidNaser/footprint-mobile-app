/**
 * FriendsStack (084 T014) -- the Friends tab's own small stack.
 *
 * `FriendsHome` is the Friends screen, drawn Classic or New (`withScreenStyle`). After it come the pages
 * a New Friends screen registers in its stub (`getStackRoutes('friends')`), so they open inside the tab
 * and the bottom tab bar stays (FR-009). Headers are hidden: each screen draws its own. Re-tapping
 * the Friends tab returns to `FriendsHome` (the native stack does that itself). `navigate()` to a root
 * route (`Events`, `Capture`, ...) or another tab still bubbles up from here.
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import FriendsScreen from '../screens/FriendsScreen';
import { withScreenStyle } from '../screenStyles/withScreenStyle';
import { getStackRoutes } from '../screenStyles/registry';

const Stack = createNativeStackNavigator();

const FriendsHomeScreen = withScreenStyle('friends', FriendsScreen);

export default function FriendsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="FriendsHome" component={FriendsHomeScreen} />
      {getStackRoutes('friends').map(({ name, component }) => (
        <Stack.Screen key={name} name={name} component={component} />
      ))}
    </Stack.Navigator>
  );
}

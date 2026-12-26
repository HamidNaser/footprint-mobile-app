/**
 * FamilyStack (038 T008, research R1) -- the Family tab's own small stack.
 *
 * Two routes, both the same screen:
 *
 * - `FamilyHome` -- the viewer's own family, exactly today's Family screen;
 * - `FamilyOf` (`{ userId, firstName }`) -- somebody else's family, pushed by "Show *X*'s
 *   family" and pushed again for each further step.
 *
 * Why a stack rather than a centre kept in the screen's own state: a real stack gives the Android
 * hardware Back button and the iOS back swipe exactly "one family back" for nothing (FR-010), it
 * keeps its history when the person switches tab and comes back (FR-015), and because it sits
 * *inside* the Family tab the bottom tab bar stays visible -- which pushing `FamilyOf` onto the
 * root stack would not. At `FamilyHome` the stack has nothing to pop, so the phone's Back behaves
 * exactly as it does today.
 *
 * Headers are hidden: the screen draws its own header, and `FamilyOf` draws the viewing bar
 * (T010) in place of a title.
 *
 * The chosen tab is provided above the navigator, not inside it, so it is not re-created by a
 * push or a pop (see `FamilyViewContext`).
 *
 * 084 T014: `FamilyHome` and `FamilyOf` use one module-level wrapped `FamilyScreen`, drawn Classic
 * or New (`withScreenStyle`), and the pages a New Family screen registers in its stub
 * (`getStackRoutes('family')`) are appended, so they open inside the tab.
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import FamilyScreen from '../screens/FamilyScreen';
import AddRelativeScreen from '../screens/AddRelativeScreen';
import SuggestCorrectionScreen from '../screens/SuggestCorrectionScreen';
import JoinedIntoOneScreen from '../screens/JoinedIntoOneScreen';
import { FamilyViewProvider } from '../context/FamilyViewContext';
import { withScreenStyle } from '../screenStyles/withScreenStyle';
import { getStackRoutes } from '../screenStyles/registry';

const Stack = createNativeStackNavigator();

const FamilyStyledScreen = withScreenStyle('family', FamilyScreen);

export default function FamilyStack() {
  return (
    <FamilyViewProvider>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="FamilyHome" component={FamilyStyledScreen} />
        <Stack.Screen name="FamilyOf" component={FamilyStyledScreen} />
        {/* 072 T015: add (or edit) a relative by hand -- a full page, not a popup. */}
        <Stack.Screen name="AddRelative" component={AddRelativeScreen} />
        {/* 072 T024: two boxes joined into one person: Undo the join / Keep it (screen 17). */}
        <Stack.Screen name="JoinedIntoOne" component={JoinedIntoOneScreen} />
        {/* 072 T027: suggest a correction to a box someone else added (screen 19). */}
        <Stack.Screen name="SuggestCorrection" component={SuggestCorrectionScreen} />
        {/* 084 T014: the New Family screen's own pages. */}
        {getStackRoutes('family').map(({ name, component }) => (
          <Stack.Screen key={name} name={name} component={component} />
        ))}
      </Stack.Navigator>
    </FamilyViewProvider>
  );
}

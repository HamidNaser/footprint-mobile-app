/**
 * 088 T013: New Family plugs in here (084 contract `phone-plug-in.md`, 088 `family-screens.md`).
 *
 * `Screen` is today's `FamilyScreen` with the New-only `newLook` prop, so the loading, taps and
 * menu rules stay in one place. `routes` are the pages New Family opens inside the Family tab;
 * `NewAddRelative` is the Add a relative page (T019). `Preview` is the scaled Branch with invented people (T017).
 */
import React from 'react';

import FamilyScreen from '../../screens/FamilyScreen';
import NewRequestsScreen from '../../screens/NewRequestsScreen';
import NewInviteScreen from '../../screens/NewInviteScreen';
import NewAddRelativeScreen from '../family/NewAddRelativeScreen';
import NewFamilyView from '../family/NewFamilyView';
import NewFamilyPreview from '../family/NewFamilyPreview';

function Screen(props) {
  return <FamilyScreen {...props} newLook={NewFamilyView} />;
}

export default {
  Screen,
  Preview: NewFamilyPreview,
  routes: [
    { name: 'NewRequests', component: NewRequestsScreen },
    { name: 'NewInvite', component: NewInviteScreen },
    { name: 'NewAddRelative', component: NewAddRelativeScreen },
  ],
};

/**
 * 092 T009: New Friends plugs in here (084 contract `phone-plug-in.md`, 092 `friends-phone.md`).
 *
 * `Screen` is today's `FriendsScreen` with the New-only `newLook` prop, so the loading, taps and
 * stars stay in one place. `routes` are 088's Requests and Invite pages, opened inside the Friends
 * tab under the same names as Family's (the registry lets the two share a name for the same
 * component); Friends does not register `NewAddRelative`. `Preview` is the scaled List with
 * invented friends.
 */
import React from 'react';

import FriendsScreen from '../../screens/FriendsScreen';
import NewRequestsScreen from '../../screens/NewRequestsScreen';
import NewInviteScreen from '../../screens/NewInviteScreen';
import NewFriendsView from '../friends/NewFriendsView';
import NewFriendsPreview from '../friends/NewFriendsPreview';

function Screen(props) {
  return <FriendsScreen {...props} newLook={NewFriendsView} />;
}

export default {
  Screen,
  Preview: NewFriendsPreview,
  routes: [
    { name: 'NewRequests', component: NewRequestsScreen },
    { name: 'NewInvite', component: NewInviteScreen },
  ],
};

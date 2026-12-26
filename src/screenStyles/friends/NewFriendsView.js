/**
 * 092 T008: the New Friends screen, drawn from `FriendsScreen`'s `model` on the 084 frame
 * (FR-002 to FR-005, FR-018, FR-019, FR-025): `NewPage`, `NewHeader` ("Friends", calendar, bell,
 * picture), `UnderlineTabs` (List, the default, then Tree), then the heading row "YOUR FRIENDS"
 * with two round icons, "Invite a friend" and "Requests" (today's waiting count from
 * `useWaitingCount`, no badge for `null` or 0). No full-width Invite, no location or capture
 * button, no sheet or `Modal`.
 *
 * The body sits in one `ScrollView` with a `RefreshControl` on both tabs, so the lists and the
 * empty and failed states can all be pulled to refresh. The states are Classic's, with its exact
 * texts: the spinner while nothing is loaded yet; "Couldn’t load your friends" only when the read
 * failed with nothing loaded (a failed refresh keeps the list); "No friends yet"; and on Tree only
 * "Nothing to group by yet" when friends exist but none has a school or workplace.
 *
 * After the first load the friends are read again, silently, whenever the screen takes focus (a
 * friend confirmed on Requests appears on return). `FriendsScreen` itself only loads on mount.
 *
 * `rowActions` (below) is the seam for the inline actions under an entry: `onDots(friend,
 * placeKey)` and `renderUnder(friend, placeKey)`, provided to both bodies. Empty for now (T013).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';

import { NewPage } from '../frame/NewPage';
import { NewHeader } from '../frame/NewHeader';
import { UnderlineTabs } from '../frame/UnderlineTabs';
import { HeadingRow } from '../frame/HeadingRow';
import { useFrameColours } from '../frame/useFrameColours';
import { useWaitingCount } from '../../hooks/useWaitingCount';
import { NewFamilyState as NewState } from '../family/NewFamilyState';
import { FriendCardList } from './FriendCardList';
import { FriendTree } from './FriendTree';
import { InviteIcon, RequestsIcon } from './icons';

const TABS = [{ id: 'list', label: 'List' }, { id: 'tree', label: 'Tree' }];

// Classic FriendsScreen's texts, exactly.
const TEXTS = {
  failed: 'Couldn’t load your friends',
  failedHint: 'Check your connection and pull down to try again.',
  empty: 'No friends yet',
  emptyHint: 'People you connect with will appear here.',
  noGroups: 'Nothing to group by yet',
  noGroupsHint: 'Groups come from where your friends studied and work. None of them has recorded either yet.',
};

const layout = {
  content: { paddingHorizontal: 10 },
  tabsGap: { marginBottom: 9 },
  headingGap: { marginBottom: 8 },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 10, paddingBottom: 16, flexGrow: 1 },
  spinner: { paddingVertical: 32 },
};

function requestsLabel(count) {
  return count > 0 ? `Requests, ${count} waiting` : 'Requests';
}

/** List: the cards, or the state Classic's `ListView` shows. */
function ListBody({ model, rowActions }) {
  const { friends } = model;
  if (friends.length === 0) {
    return model.failed
      ? <NewState text={TEXTS.failed} hint={TEXTS.failedHint} />
      : <NewState text={TEXTS.empty} hint={TEXTS.emptyHint} />;
  }
  return (
    <FriendCardList
      friends={friends}
      selectedFriend={model.selectedFriend}
      onFriendPress={model.onFriendPress}
      starFor={model.starFor}
      onDots={rowActions.onDots}
      renderUnder={rowActions.renderUnder}
    />
  );
}

/** Tree: the tree, or the state Classic's `TreeView` shows (with friends loaded, a failed refresh keeps them). */
function TreeBody({ model, rowActions }) {
  const { friends } = model;
  if (friends.length === 0) {
    return model.failed
      ? <NewState text={TEXTS.failed} hint={TEXTS.failedHint} />
      : <NewState text={TEXTS.empty} hint={TEXTS.emptyHint} />;
  }
  const categories = model.treeData?.categories ?? [];
  if (categories.length === 0) return <NewState text={TEXTS.noGroups} hint={TEXTS.noGroupsHint} />;
  return (
    <FriendTree
      treeData={model.treeData}
      ungrouped={model.ungrouped}
      user={model.user}
      selectedFriend={model.selectedFriend}
      onFriendPress={model.onFriendPress}
      onOrgPress={model.onOrgPress}
      starFor={model.starFor}
      onDots={rowActions.onDots}
      renderUnder={rowActions.renderUnder}
    />
  );
}

/** The seam: which body each tab draws. */
const BODIES = { list: ListBody, tree: TreeBody };

/** Read the friends again, silently, each time the screen takes focus after the first load. */
function useReloadOnFocus(navigation, loading, loadFriends) {
  const loadedOnce = useRef(false);
  const reload = useRef(loadFriends);
  useEffect(() => { reload.current = loadFriends; }, [loadFriends]);
  useEffect(() => { if (!loading) loadedOnce.current = true; }, [loading]);

  useEffect(() => {
    if (!navigation?.addListener) return undefined;
    return navigation.addListener('focus', () => {
      if (loadedOnce.current) reload.current?.();
    });
  }, [navigation]);
}

export default function NewFriendsView({ model }) {
  const { navigation, accessToken, loading, refreshing, handleRefresh } = model;
  const friends = model.friends || [];
  const colours = useFrameColours();
  const [tab, setTab] = useState('list');
  const waitingCount = useWaitingCount(accessToken, navigation);
  const waiting = waitingCount > 0 ? waitingCount : null;
  useReloadOnFocus(navigation, loading, model.loadFriends);

  const openInvite = useCallback(() => navigation.navigate('NewInvite', { kind: 'friend' }), [navigation]);
  const openRequests = useCallback(() => navigation.navigate('NewRequests', { returnTab: 'Friends' }), [navigation]);

  const actions = [
    { label: 'Invite a friend', renderIcon: (p) => <InviteIcon {...p} />, onPress: openInvite },
    { label: requestsLabel(waiting), renderIcon: (p) => <RequestsIcon {...p} />, onPress: openRequests, badge: waiting },
  ];

  // T013: the inline actions under an entry plug in here, for both tabs.
  const rowActions = { onDots: undefined, renderUnder: undefined };

  const Body = BODIES[tab];
  const strong = colours.panel.strong;

  return (
    <NewPage testID="new-friends">
      <NewHeader title="Friends" />
      <View style={layout.content}>
        <View style={layout.tabsGap}>
          <UnderlineTabs tabs={TABS} activeId={tab} onChange={setTab} />
        </View>
        <View style={layout.headingGap}>
          <HeadingRow title="YOUR FRIENDS" actions={actions} />
        </View>
      </View>
      {loading && friends.length === 0 ? (
        <View style={layout.spinner}>
          <ActivityIndicator size="large" color={strong} />
        </View>
      ) : (
        <ScrollView
          style={layout.body}
          contentContainerStyle={layout.bodyContent}
          showsVerticalScrollIndicator={false}
          refreshControl={(
            <RefreshControl refreshing={!!refreshing} onRefresh={handleRefresh} tintColor={strong} colors={[strong]} />
          )}
        >
          <Body model={{ ...model, friends }} rowActions={rowActions} />
        </ScrollView>
      )}
    </NewPage>
  );
}

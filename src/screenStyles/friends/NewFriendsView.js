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
 * T013 (FR-017, SC-002): the three dots open today's "View profile", "Remove" and "Block"
 * (Classic's `FRIEND_MENU_ROWS`, all enabled) inline under the friend tapped, through `rowActions`
 * (`onDots(friend, placeKey)` and `renderUnder(friend, placeKey)`, both bodies): 088's
 * `NewPersonActions kind="friend"`, which draws `NewInlineRemove` and `NewInlineBlock` in place. One
 * at a time (`useOpenActions`: the same dots again, Android Back or a tab change close it); no
 * sheet, `Modal` or dim. View profile is the screen's `viewProfile(friend)`; Remove is its
 * `removeFriendNow(friend, reason)` (tree cache cleared, list reloaded); Block blocks the friend's
 * account (`userId` = `friend.id`, as Classic's block target), clears the tree cache only on success
 * and reloads the list (`loadFriends`, Classic's `onBlocked`).
 *
 * Remove reloads the list at once, which would take the removed friend's row, and the result line
 * under it, away before it is read. So from the moment Remove is sent until the actions close, the
 * bodies draw the friends as they were (`held`), as Family holds its follow-up until the result has
 * been read. Closing for any reason lets the reloaded list through.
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
import { NewPersonActions } from '../../components/newLook/NewPersonActions';
import { FRIEND_MENU_ROWS } from '../../screens/FriendsScreen';
import { FriendCardList } from './FriendCardList';
import { FriendTree } from './FriendTree';
import { InviteIcon, RequestsIcon } from './icons';
import { openKeyOf, useOpenActions } from './useOpenActions';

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
  // 110 final review fix round 2: above the list after it, so a heading-row icon's long-press name
  // is not drawn under the list on native (zIndex orders siblings only; the header's is 10).
  content: { paddingHorizontal: 10, zIndex: 5 },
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

/** The open area; when it stops being drawn while still the open one (its row gone), it closes. */
function OpenArea({ openKey, onGone, children }) {
  useEffect(() => () => onGone(openKey), [openKey, onGone]);
  return children;
}

/**
 * The inline person actions: which friend's are open (`useOpenActions`), which step they show
 * (`list`, `remove`, `block`), and the friends held while a removal's result is shown.
 */
function useFriendActions(model, tab) {
  const { viewProfile, removeFriendNow, loadFriends } = model;
  const { openKey, isOpen, toggle, close } = useOpenActions(tab);
  const [view, setView] = useState('list');
  const [held, setHeld] = useState(null);
  const openRef = useRef(openKey);
  openRef.current = openKey;
  const shownRef = useRef(null);
  shownRef.current = { friends: model.friends, treeData: model.treeData, ungrouped: model.ungrouped };

  // A new open friend starts on the list; closing (or moving) lets a held list go.
  useEffect(() => { setView('list'); setHeld(null); }, [openKey]);

  const onGone = useCallback((key) => { if (openRef.current === key) close(); }, [close]);

  const onDots = useCallback((friend, placeKey = 'card') => toggle(placeKey, friend.id), [toggle]);

  const renderUnder = (friend, placeKey = 'card') => {
    if (!isOpen(placeKey, friend.id)) return null;
    const key = openKeyOf(placeKey, friend.id);
    const handlers = {
      onViewProfile: () => { close(); viewProfile?.(friend); },
      onRemove: async (reason) => {
        setHeld((current) => current || shownRef.current);
        try {
          return await removeFriendNow(friend, reason);
        } catch (err) {
          setHeld(null);
          throw err;
        }
      },
      onBlocked: () => { loadFriends?.(); },
    };
    return (
      <OpenArea openKey={key} onGone={onGone}>
        <NewPersonActions
          person={{ ...friend, userId: friend.id }}
          kind="friend"
          rows={FRIEND_MENU_ROWS}
          view={view}
          onView={setView}
          handlers={handlers}
          onClose={close}
        />
      </OpenArea>
    );
  };

  return { held, rowActions: { onDots, renderUnder } };
}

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

  // T013: the inline actions under an entry, for both tabs.
  const { held, rowActions } = useFriendActions({ ...model, friends }, tab);
  const shown = held ? { ...model, ...held } : { ...model, friends };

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
          <Body model={shown} rowActions={rowActions} />
        </ScrollView>
      )}
    </NewPage>
  );
}

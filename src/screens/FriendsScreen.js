/**
 * FriendsScreen - Friends Network View
 * 
 * Displays friends in two views:
 * - List: Detailed friend cards with personal info
 * - Tree: Hierarchical view by organization (Education, Work)
 * 
 * Matches web app (footprint-web-app) functionality.
 */

import React, { useState, memo, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { toTreeData, ungroupedFriends } from '../utils/friendGroups';
import Avatar from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { getFriends } from '../services/SocialService';
import { useConnectionStars } from '../hooks/useConnectionStars';
import PersonSheet from '../components/family/PersonSheet';
import BlockPersonSheet from '../components/requests/BlockPersonSheet';
import RemoveSheet from '../components/requests/RemoveSheet';
import { findFriendLinkId } from '../services/RequestsService';
import { removeFriend } from '../services/ProfileService';
import { clearFamilyTreeCache } from '../hooks/useFamilyTree';
import AddSomeoneSheet, { InviteButton } from '../components/requests/AddSomeoneSheet';
import InviteLinkSheet from '../components/requests/InviteLinkSheet';
import { senderNameOf } from '../components/requests/invitationShare';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

/** "Salma Haddad" -> "Salma"; matches the fallback `PersonSheet`/`personMenuRules`/
 * `FamilyScreen` use for the same purpose (038 T033, the PersonProfile failure notice). */
function firstNameOf(name) {
  return (name || '').split(' ')[0] || 'this person';
}

// Theme colors

// The ⋮ sheet (038 T022, FR-005): friends are always connected (research R9), so unlike
// Family's `menuFor` there is no access check and no "Show family" row -- a friend is not a
// family-tree person, so there is no family of theirs to show. The row is a fixed constant
// rather than something computed per-friend.
export const FRIEND_MENU_ROWS = [
  { kind: 'viewProfile', enabled: true, reason: null },
  // 039 T056 (FR-032): Remove friend -- the list holds confirmed friends only.
  { kind: 'removeFriend', enabled: true, reason: null },
  // 039 T034 (FR-022): a friend always has an account, so Block is always offered.
  { kind: 'block', enabled: true, reason: null },
];

/**
 * View Toggle Component
 */
const ViewToggle = memo(({ activeView, onViewChange }) => {
  const styles = useStyles();
  return (
    <View style={styles.toggleContainer}>
      <TouchableOpacity
        style={[styles.toggleButton, activeView === 'list' && styles.toggleButtonActive]}
        onPress={() => onViewChange('list')}
      >
        <Text style={[styles.toggleText, activeView === 'list' && styles.toggleTextActive]}>
          List
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.toggleButton, activeView === 'tree' && styles.toggleButtonActive]}
        onPress={() => onViewChange('tree')}
      >
        <Text style={[styles.toggleText, activeView === 'tree' && styles.toggleTextActive]}>
          Tree
        </Text>
      </TouchableOpacity>
    </View>
  );
});

/**
 * Friend Detail Row - Shows icon + label + value
 */
const FriendDetailRow = memo(({ iconName, label, value, isLink }) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (!value) return null;

  return (
    <View style={styles.detailRow}>
      <Ionicons name={iconName} size={14} color={palette.textGrey} style={styles.detailIcon} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, isLink && styles.detailValueLink]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
});

/**
 * The ⋮ beside a friend (038 T022, FR-005): opens `PersonSheet` with View profile only, but
 * only for a friend with an account -- a friend with none gets no ⋮ at all (spec Edge Cases).
 *
 * `friend.id` is already, elsewhere on this screen, treated as the friend's real account id
 * (see `handleFriendPress`/`handleOrgPress` below) -- `getFriends` hydrates every entry it
 * returns from a live account, so in practice this is never false today. The check exists for
 * the edge case's own hedge ("if one appears on Friends") rather than a case this screen can
 * currently produce.
 */
const FriendMenuButton = memo(({ friend, onPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (!friend?.id) return null;
  return (
    <TouchableOpacity
      testID="friend-menu-button"
      accessibilityRole="button"
      accessibilityLabel={`More options for ${friend.name}`}
      style={styles.friendMenuButton}
      onPress={() => onPress?.(friend)}
    >
      <Ionicons name="ellipsis-vertical" size={16} color={palette.textGrey} />
    </TouchableOpacity>
  );
});

/**
 * Friend List Card - Detailed card for list view
 */
const FriendListCard = memo(({ friend, isSelected, onPress, onMenuPress, starFor }) => {
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={[styles.friendListCard, isSelected && styles.friendListCardSelected]}
      onPress={() => onPress?.(friend)}
      activeOpacity={0.7}
    >
      {/* Header with avatar and name */}
      <View style={styles.friendListCardHeader}>
        <Avatar src={friend.avatar} name={friend.name} size={48} style={styles.friendListAvatar} />
        <Text style={styles.friendListName} numberOfLines={1}>{friend.name}</Text>
        {/* The friend's star (028), its own touch target; the card's tap still opens the journal */}
        {starFor?.(friend.id, friend.name)}
        <FriendMenuButton friend={friend} onPress={onMenuPress} />
      </View>

      {/* Details */}
      <View style={styles.friendListDetails}>
        <FriendDetailRow
          iconName="location-outline"
          label="Lives in"
          value={friend.location}
          isLink
        />
        <FriendDetailRow
          iconName="gift-outline"
          label="Born"
          value={friend.birthday}
        />
        <FriendDetailRow
          iconName="school-outline"
          label="Went to"
          value={friend.education}
          isLink
        />
        {friend.work && (
          <FriendDetailRow
            iconName="briefcase-outline"
            label="Works at"
            value={friend.work}
            isLink
          />
        )}
      </View>
    </TouchableOpacity>
  );
});

/**
 * List View - Detailed friend cards
 */
const ListView = memo(({
  data, selectedFriend, onFriendPress, onMenuPress, loading, failed, refreshing, onRefresh, starFor,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (loading && (!data || data.length === 0)) {
    return (
      <View style={styles.centerFill}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  // An empty list could not previously happen: it was replaced with a bundled set of
  // invented friends. Failed and empty are kept apart because they read the same in the
  // data and want opposite things -- one is an invitation, the other a retry.
  if (!data || data.length === 0) {
    return (
      <View style={styles.centerFill}>
        <Ionicons
          name={failed ? 'cloud-offline-outline' : 'people-outline'}
          size={34}
          color={palette.textCoolMuted}
        />
        <Text style={styles.emptyTitle}>
          {failed ? 'Couldn’t load your friends' : 'No friends yet'}
        </Text>
        <Text style={styles.emptyHint}>
          {failed
            ? 'Check your connection and pull down to try again.'
            : 'People you connect with will appear here.'}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.listScrollView}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.primary} />
      }
    >
      <View style={styles.listContainer}>
        {data.map((friend) => (
          <FriendListCard
            key={friend.id}
            friend={friend}
            isSelected={selectedFriend?.id === friend.id}
            onPress={onFriendPress}
            onMenuPress={onMenuPress}
            starFor={starFor}
          />
        ))}
      </View>
    </ScrollView>
  );
});

/**
 * Friend Card - Small card for tree view
 */
const FriendCard = memo(({ friend, onPress, onMenuPress, starFor }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={styles.friendCard}
      onPress={() => onPress?.(friend)}
      activeOpacity={0.7}
    >
      <Avatar src={friend.avatar} name={friend.name} size={36} style={styles.friendCardAvatar} />
      <View style={styles.friendCardInfo}>
        <Text style={styles.friendCardName} numberOfLines={1}>{friend.name}</Text>
        {friend.location ? (
          <Text style={styles.friendCardLocation} numberOfLines={1}>{friend.location}</Text>
        ) : null}
      </View>
      {/* The friend's star (028); never on an organisation header, which is a group */}
      {starFor?.(friend.id, friend.name)}
      <FriendMenuButton friend={friend} onPress={onMenuPress} />
      <TouchableOpacity style={styles.friendCardAction}>
        <Ionicons name="person-circle-outline" size={20} color={palette.primaryText} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
});

/**
 * Organization Panel - Shows org logo/name and friend list
 * - Tap org header = view all friends from this org (group)
 * - Tap individual friend = view that friend's journal
 */
const OrganizationPanel = memo(({ org, onOrgPress, onFriendPress, onMenuPress, starFor }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={styles.orgPanel}>
      {/* Org Header - Tap for group journal */}
      <TouchableOpacity
        style={styles.orgHeader}
        onPress={() => onOrgPress?.(org)}
        activeOpacity={0.7}
      >
        <Avatar src={org.logo} name={org.name} size={32} style={styles.orgLogo} />
        <Text style={styles.orgName}>{org.name}</Text>
        <Text style={styles.orgCount}>
          {org.friends.length} {org.friends.length === 1 ? 'friend' : 'friends'}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={palette.textGrey} />
      </TouchableOpacity>

      {/* Friends */}
      <View style={styles.orgFriends}>
        {org.friends.map((friend) => (
          <FriendCard
            key={friend.id}
            friend={friend}
            onPress={onFriendPress}
            onMenuPress={onMenuPress}
            starFor={starFor}
          />
        ))}
      </View>
    </View>
  );
});

/**
 * Category Icon Card - Left side showing category icon (like FamilyHeadCard)
 */
const CategoryIconCard = memo(({ category, isLast }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={styles.categoryIconWrapper}>
      {/* Category Icon Circle */}
      <View style={styles.categoryIconCircle}>
        <Ionicons name={category.icon} size={18} color={palette.onPrimary} />
      </View>

      {/* Vertical connector to next category (dashed line) */}
      {!isLast && <View style={styles.categoryVerticalConnector} />}
    </View>
  );
});

/**
 * Category Organizations - Right side showing organizations (like FamilyBranchMembers)
 */
const CategoryOrganizations = memo(({ organizations, onOrgPress, onFriendPress, onMenuPress, starFor }) => {
  const styles = useStyles();
  return (
    <View style={styles.categoryOrgsContainer}>
      {/* Horizontal connector line */}
      <View style={styles.categoryHorizontalConnector} />

      <View style={styles.categoryOrgsList}>
        {organizations.map((org) => (
          <OrganizationPanel
            key={org.id}
            org={org}
            onOrgPress={onOrgPress}
            onFriendPress={onFriendPress}
            onMenuPress={onMenuPress}
            starFor={starFor}
          />
        ))}
      </View>
    </View>
  );
});

/**
 * Category Section - Complete category unit (icon + organizations)
 * Mirrors FamilyHeadGroup structure
 */
const CategorySection = memo(({ category, isLast, onOrgPress, onFriendPress, onMenuPress, starFor }) => {
  const styles = useStyles();
  return (
    <View style={styles.categoryGroup}>
      <CategoryIconCard category={category} isLast={isLast} />
      <CategoryOrganizations
        organizations={category.organizations}
        onOrgPress={onOrgPress}
        onFriendPress={onFriendPress}
        onMenuPress={onMenuPress}
        starFor={starFor}
      />
    </View>
  );
});

/**
 * Tree View - Hierarchical view by organization
 * Mirrors FamilyScreen BranchView structure
 */
const TreeView = memo(({
  data, ungrouped, onOrgPress, onFriendPress, onMenuPress, loading, failed, refreshing, onRefresh, starFor,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const categories = data?.categories ?? [];

  if (loading && categories.length === 0) {
    return (
      <View style={styles.centerFill}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  // Groups are derived, so this tab is empty in two different ways and they want
  // opposite things on screen: nobody could be loaded, or friends were loaded and none
  // of them has recorded a school or an employer. The second is not an error -- there is
  // simply nothing to group by yet -- and saying "couldn't load" would be a lie.
  if (categories.length === 0) {
    const nothingLoaded = !ungrouped || ungrouped.length === 0;
    return (
      <View style={styles.centerFill}>
        <Ionicons
          name={failed ? 'cloud-offline-outline' : 'git-network-outline'}
          size={34}
          color={palette.textCoolMuted}
        />
        <Text style={styles.emptyTitle}>
          {failed
            ? 'Couldn’t load your friends'
            : nothingLoaded
              ? 'No friends yet'
              : 'Nothing to group by yet'}
        </Text>
        <Text style={styles.emptyHint}>
          {failed
            ? 'Check your connection and pull down to try again.'
            : nothingLoaded
              ? 'People you connect with will appear here.'
              : 'Groups come from where your friends studied and work. None of them has recorded either yet.'}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.treeScrollView}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.primary} />
      }
    >
      <View style={styles.treeContainer}>
        {/* User Profile Card with vertical connector */}
        <View style={styles.userGroup}>
          <View style={styles.userCardWrapper}>
            {/* User Card */}
            <View style={styles.userProfileCard}>
              <View style={styles.userAvatarWrapper}>
                <Avatar src={data.user.avatar} name={data.user.name} size={56} style={styles.userAvatar} />
                <View style={styles.userBadge}>
                  <Ionicons name="people" size={12} color={palette.onPrimary} />
                </View>
              </View>
              <Text style={styles.userName}>{data.user.name}</Text>
              {data.user.birthYear ? (
                <Text style={styles.userBirth}>Born {data.user.birthYear}</Text>
              ) : null}
            </View>

            {/* Vertical connector from user to first category */}
            <View style={styles.userVerticalConnector} />
          </View>
        </View>

        {/* Categories */}
        <View style={styles.categoriesContainer}>
          {categories.map((category, idx) => (
            <CategorySection
              key={category.id}
              category={category}
              isLast={idx === categories.length - 1}
              onOrgPress={onOrgPress}
              onFriendPress={onFriendPress}
              onMenuPress={onMenuPress}
              starFor={starFor}
            />
          ))}
        </View>

        {/* Friends who fit no group. Named rather than dropped -- they are still friends,
            and silently missing from a tab is how somebody concludes the app lost them. */}
        {ungrouped && ungrouped.length > 0 ? (
          <View style={styles.ungroupedSection}>
            <Text style={styles.ungroupedTitle}>
              Not in a group ({ungrouped.length})
            </Text>
            <Text style={styles.ungroupedHint}>
              No school or workplace recorded yet.
            </Text>
            <View style={styles.orgFriends}>
              {ungrouped.map((friend) => (
                <FriendCard
                  key={friend.id}
                  friend={friend}
                  onPress={onFriendPress}
                  onMenuPress={onMenuPress}
                  starFor={starFor}
                />
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
});

/**
 * Location FAB
 */
const LocationFAB = memo(({ onPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <TouchableOpacity style={styles.fab} onPress={onPress}>
      <Ionicons name="location" size={24} color={palette.onPrimary} />
    </TouchableOpacity>
  );
});

/**
 * Main FriendsScreen Component
 */
export default function FriendsScreen({ navigation, route, newLook: NewLook }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { user, accessToken } = useAuth();
  const [inviteOpen, setInviteOpen] = useState(false); // 039 T048
  const [linkOpen, setLinkOpen] = useState(false); // 039 T053: Send invitation's link mode
  const [activeView, setActiveView] = useState('list');
  const [selectedFriend, setSelectedFriend] = useState(null);

  // Live friends only. This used to fall back to FRIENDS_LIST_DATA in three separate
  // cases -- no token, no friends yet, and a failed request -- so somebody who had added
  // nobody, and anybody whose request failed, were both shown a list of invented people
  // with real-sounding names, indistinguishable from friends they had actually added.
  const [friends, setFriends] = useState([]);
  // "We could not load them", as distinct from "there are none". Identical in the data,
  // opposite on screen.
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Stars (028 US5, research R8): a friend is keyed by `friend.id`, their account. Who may be
  // starred, never yourself, and no stars at all when connections cannot be read -- all in
  // useConnectionStars, shared with the Family screen.
  const starFor = useConnectionStars();

  const loadFriends = useCallback(async () => {
    if (!accessToken) {
      setFriends([]);
      setFailed(false);
      setLoading(false);
      return;
    }
    try {
      const live = await getFriends(accessToken);
      setFriends(live);
      setFailed(false);
    } catch (err) {
      console.warn('[FriendsScreen] Failed to load friends:', err.message);
      // The previously loaded list is kept rather than blanked -- a refresh that fails
      // should not empty a list that was correct a moment ago.
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  // The grouped view, derived from the friends actually loaded above. Groups are not
  // records anywhere -- "MIT" exists because friends put it down -- so this re-derives on
  // every fetch rather than being stored.
  const treeData = useMemo(() => toTreeData(friends, user), [friends, user]);

  // Friends with neither a school nor an employer cannot appear in any group. They are
  // still friends, so the tab says so rather than letting them vanish; the List view is
  // their way in.
  const ungrouped = useMemo(() => ungroupedFriends(friends), [friends]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadFriends();
    setRefreshing(false);
  }, [loadFriends]);

  // Handle tapping organization - opens group journal of all friends from that org
  const handleOrgPress = useCallback((org) => {
    console.log('Selected org:', org.name);
    
    // The friend's real account id, unprefixed. The bundled sample used small integers,
    // so a `friend_` prefix was harmless there; with live friends the id is what
    // PersonJournal fetches entries by, and a prefix would return nobody's journal.
    const orgFriends = org.friends.map(friend => ({
      id: friend.id,
      name: friend.name,
      avatar: friend.avatar,
    }));
    
    // Navigate to PersonJournalScreen in group mode
    navigation.navigate('PersonJournal', {
      persons: orgFriends,
      isGroup: true,
      groupName: `${org.name} Friends`,
      sourceType: 'friend',
    });
  }, [navigation]);

  // Handle tapping individual friend - opens their personal journal
  const handleFriendPress = useCallback((friend) => {
    setSelectedFriend(friend);
    console.log('Selected friend:', friend.name);
    // Navigate to PersonJournalScreen to view their individual journal. `id` is
    // the friend's real user account so PersonJournal can fetch live entries.
    navigation.navigate('PersonJournal', {
      person: {
        id: friend.id,
        name: friend.name,
        avatar: friend.avatar,
      },
      isGroup: false,
      sourceType: 'friend',
    });
  }, [navigation]);

  const handleLocationPress = useCallback(() => {
    console.log('Location FAB pressed');
    // TODO: Show friends on map
  }, []);

  // The ⋮ sheet (038 T022, FR-005): who it is open for. Unlike Family's `handleMenuPress`,
  // there is no `getFamilyAccess` call to kick off -- friends are always connected (research
  // R9), so `FRIEND_MENU_ROWS` is the whole menu, decided with no fetch at all.
  const [menuFriend, setMenuFriend] = useState(null);

  const handleMenuPress = useCallback((friend) => {
    setMenuFriend(friend);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuFriend(null);
  }, []);

  // Block (039 T034, FR-022): the sheet closes and the confirmation opens; confirming blocks the
  // account and reads the list again (blocking ends the friendship).
  const [blockTarget, setBlockTarget] = useState(null);
  const handleBlock = useCallback(() => {
    const friend = menuFriend;
    if (!friend?.id) return;
    handleMenuClose();
    setBlockTarget({ userId: friend.id, name: friend.name, avatar: friend.avatar });
  }, [menuFriend, handleMenuClose]);
  const handleBlockClose = useCallback(() => setBlockTarget(null), []);

  // Remove friend (039 T056, 048 T025): the why sheet asks first; the other person is never told. The link is
  // found when confirmed; a link that cannot be found or read removes nothing (the sheet shows the usual error).
  const [removeTarget, setRemoveTarget] = useState(null);
  const handleRemove = useCallback(() => {
    const friend = menuFriend;
    if (!friend?.id) return;
    handleMenuClose();
    setRemoveTarget({ id: friend.id, name: friend.name, avatar: friend.avatar });
  }, [menuFriend, handleMenuClose]);
  // 092 T002: the removal itself takes the friend as an argument, so New (which has no sheet) and
  // Classic's why sheet share it. Classic passes the sheet's friend, exactly as before.
  const removeFriendNow = useCallback(async (friend, reason) => {
    const linkId = await findFriendLinkId(friend.id, accessToken);
    if (!linkId) throw new Error('link not found');
    const result = await removeFriend(accessToken, linkId, reason);
    // FR-017: a tree box linked to a separated person shows the typed name only -- drop the saved copy.
    await clearFamilyTreeCache();
    loadFriends();
    return result;
  }, [accessToken, loadFriends]);
  const handleRemoveWhy = useCallback(
    (reason) => removeFriendNow(removeTarget, reason),
    [removeTarget, removeFriendNow],
  );
  const handleRemoveClose = useCallback(() => setRemoveTarget(null), []);

  // "View profile" (038 T022, FR-005): opens the same read-only PersonProfile screen Family's
  // View profile does (T020), with `from: 'Friends'` so the back pill and the pushed screen's
  // own goBack both return here. The sheet closes the moment the choice is made, same as
  // Family's handleViewProfile. Nothing about this screen's own state (`activeView`,
  // `selectedFriend`) is touched, so a goBack pop lands back on whichever tab was showing.
  // 092 T002: the navigation takes the friend as an argument (New has no sheet); Classic's sheet
  // row closes the sheet and passes its friend, exactly as before.
  const viewProfile = useCallback((friend) => {
    if (!friend?.id) return;
    navigation.navigate('PersonProfile', {
      userId: friend.id,
      // First name only -- PersonProfileScreen's pre-load failure Notice renders this as
      // "Can't show ${name}'s profile right now" (FR-025 / phone-screens.md's wording
      // contract), and every sibling failure notice in this feature uses the first name.
      // `friend.name` is the full name.
      name: firstNameOf(friend.name),
      from: 'Friends',
    });
  }, [navigation]);
  const handleViewProfile = useCallback(() => {
    const friend = menuFriend;
    if (!friend?.id) return;
    handleMenuClose();
    viewProfile(friend);
  }, [menuFriend, handleMenuClose, viewProfile]);

  // 092 T002 (FR-001, FR-005): the New look, after every hook. It gets what this screen already
  // holds and draws everything itself: no sheet, no location button, no switch. Without the prop,
  // today's output below, unchanged.
  if (NewLook) {
    const model = {
      navigation,
      route,
      user,
      accessToken,
      friends,
      treeData,
      ungrouped,
      loading,
      failed,
      refreshing,
      loadFriends,
      handleRefresh,
      starFor,
      selectedFriend,
      onFriendPress: handleFriendPress,
      onOrgPress: handleOrgPress,
      viewProfile,
      removeFriendNow,
    };
    return <NewLook model={model} />;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header with Avatar */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Friends</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="notifications-outline" size={24} color={palette.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <Image
              source={{ uri: user?.avatarUrl }}
              style={styles.headerAvatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 039 T048 (FR-026c): the solid primary Invite a friend. */}
      <View style={styles.inviteWrap}>
        <InviteButton kind="friend" onPress={() => setInviteOpen(true)} />
      </View>

      {/* View Toggle */}
      <ViewToggle activeView={activeView} onViewChange={setActiveView} />

      {/* Content */}
      {activeView === 'list' ? (
        <ListView
          data={friends}
          selectedFriend={selectedFriend}
          onFriendPress={handleFriendPress}
          onMenuPress={handleMenuPress}
          loading={loading}
          failed={failed}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          starFor={starFor}
        />
      ) : (
        <TreeView
          data={treeData}
          ungrouped={ungrouped}
          onOrgPress={handleOrgPress}
          onFriendPress={handleFriendPress}
          onMenuPress={handleMenuPress}
          loading={loading}
          failed={failed}
          refreshing={refreshing}
          onRefresh={handleRefresh}
          starFor={starFor}
        />
      )}

      {/* Location FAB */}
      <LocationFAB onPress={handleLocationPress} />

      {/* The ⋮ sheet (038 T022, FR-005): View profile only, no onShowFamily and no `details`
          prop at all -- friends aren't family-tree people, so there is no "Show family" row and
          no no-account "View details" content to carry (menuFor's sibling concepts on Family). */}
      <PersonSheet
        visible={!!menuFriend}
        person={menuFriend}
        rows={FRIEND_MENU_ROWS}
        onViewProfile={handleViewProfile}
        onBlock={handleBlock}
        onRemove={handleRemove}
        onClose={handleMenuClose}
      />
      <AddSomeoneSheet
        visible={inviteOpen}
        kind="friend"
        accessToken={accessToken}
        senderName={senderNameOf(user)}
        onClose={() => setInviteOpen(false)}
        onSendInvitation={() => { setInviteOpen(false); setLinkOpen(true); }}
      />
      <InviteLinkSheet
        visible={linkOpen}
        kind="friend"
        accessToken={accessToken}
        senderName={senderNameOf(user)}
        onClose={() => setLinkOpen(false)}
      />
      <RemoveSheet
        visible={!!removeTarget}
        name={removeTarget?.name}
        avatar={removeTarget?.avatar}
        onRemove={handleRemoveWhy}
        onClose={handleRemoveClose}
      />
      <BlockPersonSheet
        target={blockTarget}
        accessToken={accessToken}
        onBlocked={loadFriends}
        onClose={handleBlockClose}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.fillLightPage,
  },
  emptyTitle: { marginTop: 10, fontSize: 16, fontWeight: '600', color: p.textMutedDeep },
  emptyHint: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    color: p.textFriendMuted,
    textAlign: 'center',
    paddingHorizontal: 40,
  },

  // Header
  inviteWrap: { paddingHorizontal: 16, paddingBottom: 8 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: p.text,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerIcon: {
    padding: 4,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: p.primary,
  },

  // View Toggle
  toggleContainer: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: p.fillOnPanel,
    borderRadius: 25,
    padding: 4,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 20,
  },
  toggleButtonActive: {
    backgroundColor: p.surface,
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: p.textGrey,
  },
  toggleTextActive: {
    color: p.primaryText,
  },

  // The ⋮ (038 T022): a fixed touch target beside a friend's name/action, same size as
  // Family's own `menuButton`.
  friendMenuButton: {
    width: 24,
    height: 24,
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // List View
  listScrollView: {
    flex: 1,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContainer: {
    padding: 16,
    gap: 12,
  },

  // Friend List Card
  friendListCard: {
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.lineGrey,
    padding: 12,
    marginBottom: 12,
  },
  friendListCardSelected: {
    borderColor: p.primary,
  },
  friendListCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  friendListAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: p.lineGrey,
  },
  friendListName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: p.text,
    marginLeft: 12,
  },
  addButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Friend Details
  friendListDetails: {
    marginLeft: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailIcon: {
    width: 18,
  },
  detailLabel: {
    fontSize: 12,
    color: p.textGrey,
    width: 60,
  },
  detailValue: {
    flex: 1,
    fontSize: 12,
    color: p.text,
  },
  detailValueLink: {
    color: p.link,
  },

  // Tree View - mirrors Family screen structure
  treeScrollView: {
    flex: 1,
  },
  treeContainer: {
    padding: 16,
  },

  // User Group (at top)
  userGroup: {
    alignItems: 'flex-start',
    marginBottom: 0, // No gap - connector bridges to categories
  },

  // User Card Wrapper (like headCardWrapper in Family)
  userCardWrapper: {
    alignItems: 'center',
  },

  // User Profile Card
  userProfileCard: {
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.primary,
    padding: 12,
    alignItems: 'center',
    width: 100,
  },
  userAvatarWrapper: {
    position: 'relative',
    marginBottom: 8,
  },
  userAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: p.lineGrey,
  },
  userBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: p.surface,
  },
  userName: {
    fontSize: 14,
    fontWeight: '600',
    color: p.text,
    textAlign: 'center',
  },
  userBirth: {
    fontSize: 12,
    color: p.textGrey,
    marginTop: 2,
  },

  // Vertical connector from user card to first category
  userVerticalConnector: {
    width: 2,
    height: 24,
    borderLeftWidth: 2,
    borderLeftColor: p.lineGrey,
    borderStyle: 'dashed',
  },

  // Categories Container
  categoriesContainer: {
    paddingLeft: 32, // Align category icons with center of user card
  },

  // Category Group (like headGroup in Family) - row layout
  categoryGroup: {
    flexDirection: 'row',
    alignItems: 'stretch', // Make children stretch to fill height
  },

  // Category Icon Wrapper (like headCardWrapper in Family)
  categoryIconWrapper: {
    alignItems: 'center',
    alignSelf: 'stretch', // Stretch to full height of row
  },

  // Category icon circle
  categoryIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Vertical connector below category icon - fills available height
  categoryVerticalConnector: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: p.lineGrey,
  },

  // Category Organizations Container (like branchMembersContainer in Family)
  categoryOrgsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  // Horizontal connector from icon to organizations
  categoryHorizontalConnector: {
    width: 16,
    height: 2,
    backgroundColor: p.lineGrey,
    marginTop: 17, // Center with icon (36/2 - 1)
  },

  // Organizations list
  categoryOrgsList: {
    flex: 1,
    gap: 12,
  },

  // Organization Panel
  orgPanel: {
    flex: 1,
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.lineGrey,
    padding: 12,
  },
  orgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: p.lineGrey,
  },
  orgLogo: {
    marginRight: 8,
  },
  orgName: {
    fontSize: 14,
    fontWeight: '600',
    color: p.text,
    flex: 1,
  },
  orgCount: {
    fontSize: 12,
    color: p.textGrey,
    marginRight: 6,
  },
  orgFriends: {
    gap: 8,
  },

  // Friends who belong to no group
  ungroupedSection: {
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: p.lineGrey,
    gap: 8,
  },
  ungroupedTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: p.text,
  },
  ungroupedHint: {
    fontSize: 12,
    color: p.textGrey,
    marginBottom: 4,
  },

  // Friend Card (for tree view)
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  friendCardAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: p.lineGrey,
  },
  friendCardInfo: {
    flex: 1,
    marginLeft: 10,
  },
  friendCardName: {
    fontSize: 13,
    fontWeight: '500',
    color: p.text,
  },
  friendCardLocation: {
    fontSize: 11,
    color: p.textGrey,
  },
  friendCardAction: {
    padding: 4,
  },

  // FAB
  // bottom: 92 = 20 (this FAB's original clearance) + 56 (CaptureFab's height) + 16 (gap)
  // -- CaptureFab now sits at every tab's fixed bottom-right spot (FR-001), so this one
  // moves up to stay clear of it rather than being covered (013 fix round 1).
  fab: {
    position: 'absolute',
    bottom: 92,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: p.orangeFill,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
}));

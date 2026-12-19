/**
 * EventGuestsScreen (069 T065, FR-001 to FR-005) -- the full "Invite guests" page the host opens
 * from an event. A search box, the tabs All, Favorites, Family, Friends and Groups, a tick box on
 * every person and group, and one button that counts each person once.
 *
 * A full stack screen, not a modal and not the face-moving PeoplePicker. Route params:
 * `eventId` and `guests` (the current guests, as ids or `{ id }`), which start ticked. Saving
 * replaces the guest list with person ids only: a ticked group is expanded at the tap through
 * `AudienceService.groupPeople`, so people who join it later are not invited (FR-004). People
 * the host blocked are never offered or sent (FR-005). Fails closed: if family, friends, groups
 * or blocks cannot all be read, nobody is offered and the page says so.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getFamilyLinks, getFriends } from '../services/ProfileService';
import { listGroups, groupPeople } from '../services/AudienceService';
import { getBlocks } from '../services/RequestsService';
import { useFavourites } from '../hooks/useFavourites';
import { EventsApi } from '../api';
import { eventErrorMessage } from '../data/eventsData';
import {
  GUESTS_TITLE,
  GUESTS_SEARCH_PLACEHOLDER,
  GUESTS_TAB_LABELS,
  GUEST_KIND_FAMILY,
  GUEST_KIND_FRIEND,
  GUESTS_OFFLINE_TEXT,
  GUESTS_LOAD_FAILED_TEXT,
  GUESTS_GROUP_EMPTY_TEXT,
  GUESTS_NOBODY_TEXT,
  GUESTS_GROUP_READ_FAILED_TEXT,
  GUESTS_RETRY_TEXT,
  groupRowLabel,
  inviteButtonText,
  GUESTS_TAKE_ALL_OFF_TEXT,
  GUESTS_SAVE_CHANGES_TEXT,
  chosenLineText,
} from '../components/events/eventWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';
import { isOffline } from '../utils/isOffline';

const TABS = ['all', 'favorites', 'family', 'friends', 'groups'];

const nameOf = (p) => [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || p.visibleId || 'Unknown';

/** Family and friends as one list, each person once; `kinds` says which of the two they are. */
function mergePeople(familyData, friendsData) {
  if (!Array.isArray(familyData?.links) || !Array.isArray(friendsData?.links)) throw new Error('malformed');
  const people = new Map();
  const add = (person, kind) => {
    if (!person || typeof person.id !== 'string' || !person.id) throw new Error('malformed');
    const entry = people.get(person.id) || { userId: person.id, name: nameOf(person), kinds: new Set() };
    entry.kinds.add(kind);
    people.set(person.id, entry);
  };
  familyData.links.forEach((l) => add(l?.relatedUser, 'family'));
  friendsData.links.forEach((l) => add(l?.friend, 'friend'));
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const idOfGuest = (g) => (typeof g === 'string' ? g : g?.id ?? g?.userId);

export default function EventGuestsScreen({ navigation, route }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { accessToken } = useAuth();
  const { isStarred } = useFavourites();
  const eventId = route?.params?.eventId;
  const startGuests = route?.params?.guests;

  const [data, setData] = useState(null); // { people, groups } once everything is read
  const [loadFailed, setLoadFailed] = useState(false);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [pickedPeople, setPickedPeople] = useState(() => new Set((startGuests || []).map(idOfGuest).filter(Boolean)));
  const startIds = useRef((startGuests || []).map(idOfGuest).filter(Boolean)).current;
  const [pickedGroups, setPickedGroups] = useState(() => new Set());
  const [expanded, setExpanded] = useState({}); // groupId -> person ids it means right now
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const mounted = useRef(true);
  const savingRef = useRef(false);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      const [family, friends, groups, blocks] = await Promise.all([
        getFamilyLinks(accessToken, 'Accepted'),
        getFriends(accessToken, { status: 'Accepted' }),
        listGroups(accessToken),
        getBlocks(accessToken),
      ]);
      const blocked = new Set((blocks || []).map((b) => b.userId));
      const people = mergePeople(family, friends).filter((p) => !blocked.has(p.userId));
      if (mounted.current) setData({ people, groups, blocked });
    } catch {
      if (mounted.current) { setData(null); setLoadFailed(true); }
    }
  }, [accessToken]);
  useEffect(() => { load(); }, [load]);

  // Only people the host can offer start ticked (a removed connection or a blocked person is dropped).
  const visibleIds = useMemo(() => new Set((data?.people || []).map((p) => p.userId)), [data]);

  // Current guests the page does not offer (no longer a connection) stay guests on every save:
  // only people the host actually unticks are taken off (FR-012). A guest the host has since blocked
  // is hidden too and stays: the page never offers or adds blocked people (FR-005), nothing more.
  const keptHidden = useMemo(
    () => (data ? startIds.filter((id) => !visibleIds.has(id)) : []),
    [data, startIds, visibleIds],
  );
  // An event whose offered guests were all unticked may be saved: that takes them off.
  const hadGuests = useMemo(() => startIds.some((id) => visibleIds.has(id)), [startIds, visibleIds]);
  const notReady = !data || loadFailed;

  const toggle = useCallback((setter, id) => {
    setMessage('');
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const toggleGroup = useCallback((group) => {
    const ticking = !pickedGroups.has(group.id);
    toggle(setPickedGroups, group.id);
    if (!ticking) return;
    // Read who the group means now so the count can count each person once; the save reads it again.
    groupPeople(group.id, accessToken)
      .then((ids) => { if (mounted.current) setExpanded((e) => ({ ...e, [group.id]: ids })); })
      .catch((err) => {
        if (!mounted.current) return;
        setPickedGroups((prev) => { const next = new Set(prev); next.delete(group.id); return next; });
        if (err?.code === 'nobody_in_group') setMessage(GUESTS_GROUP_EMPTY_TEXT);
        else if (isOffline(err)) setMessage(GUESTS_OFFLINE_TEXT);
        else setMessage(GUESTS_GROUP_READ_FAILED_TEXT);
      });
  }, [accessToken, pickedGroups, toggle]);

  const tickedPeople = useMemo(() => [...pickedPeople].filter((id) => visibleIds.has(id)), [pickedPeople, visibleIds]);
  const tickedGroups = useMemo(() => (data?.groups || []).filter((g) => pickedGroups.has(g.id)), [data, pickedGroups]);

  // Each person once: ticked people plus the people of each ticked group. A group still being
  // read counts its published size until its people arrive.
  const count = useMemo(() => {
    const ids = new Set(tickedPeople);
    let pending = 0;
    tickedGroups.forEach((g) => {
      const members = expanded[g.id];
      if (members) members.forEach((id) => { if (!data.blocked.has(id)) ids.add(id); });
      else pending += g.memberCount;
    });
    return ids.size + pending;
  }, [tickedPeople, tickedGroups, expanded, data]);

  const takesAllOff = hadGuests && count === 0;

  const chosenNames = useMemo(() => {
    const byId = new Map((data?.people || []).map((p) => [p.userId, p.name]));
    return [...tickedGroups.map((g) => g.name), ...tickedPeople.map((id) => byId.get(id))];
  }, [data, tickedGroups, tickedPeople]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    const match = (name) => !needle || name.toLowerCase().includes(needle);
    const groups = tab === 'all' || tab === 'groups'
      ? data.groups.filter((g) => match(g.name)).map((g) => ({ type: 'group', key: `g-${g.id}`, group: g }))
      : [];
    const people = tab === 'groups' ? [] : data.people
      .filter((p) => match(p.name))
      .filter((p) => {
        if (tab === 'favorites') return isStarred(p.userId);
        if (tab === 'family') return p.kinds.has('family');
        if (tab === 'friends') return p.kinds.has('friend');
        return true;
      })
      .map((p) => ({ type: 'person', key: `p-${p.userId}`, person: p }));
    return [...groups, ...people];
  }, [data, tab, query, isStarred]);

  const save = useCallback(async () => {
    if (savingRef.current || notReady || (count === 0 && !takesAllOff)) return;
    savingRef.current = true;
    setSaving(true);
    setMessage('');
    try {
      const ids = new Set([...keptHidden, ...tickedPeople]);
      // A ticked group means the people in it at this moment (FR-004).
      const lists = await Promise.all(tickedGroups.map((g) => groupPeople(g.id, accessToken)));
      lists.forEach((list) => list.forEach((id) => { if (!data.blocked.has(id)) ids.add(id); }));
      if (ids.size === 0 && !takesAllOff) { if (mounted.current) setMessage(GUESTS_NOBODY_TEXT); return; }
      await EventsApi.setGuests(eventId, [...ids]);
      if (mounted.current) navigation.goBack();
    } catch (err) {
      if (!mounted.current) return;
      if (isOffline(err)) setMessage(GUESTS_OFFLINE_TEXT);
      else if (err?.code === 'nobody_in_group') setMessage(GUESTS_GROUP_EMPTY_TEXT);
      else setMessage(eventErrorMessage(err));
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [accessToken, count, data, eventId, keptHidden, navigation, notReady, takesAllOff, tickedGroups, tickedPeople]);

  const renderRow = ({ item }) => {
    const isGroup = item.type === 'group';
    const id = isGroup ? item.group.id : item.person.userId;
    const checked = isGroup ? pickedGroups.has(id) : pickedPeople.has(id);
    const name = isGroup ? item.group.name : item.person.name;
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => (isGroup ? toggleGroup(item.group) : toggle(setPickedPeople, id))}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={name}
        testID={isGroup ? `group-row-${id}` : `guest-row-${id}`}
      >
        <View style={[styles.box, checked && styles.boxChecked]}>
          {checked ? <Ionicons name="checkmark" size={16} color={palette.onPrimary} /> : null}
        </View>
        <View style={styles.nameWrap}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          {!isGroup && isStarred(id) ? <Text style={styles.star}>★</Text> : null}
        </View>
        <Text style={styles.kind}>
          {isGroup
            ? groupRowLabel(item.group.memberCount)
            : (item.person.kinds.has('family') ? GUEST_KIND_FAMILY : GUEST_KIND_FRIEND)}
        </Text>
      </TouchableOpacity>
    );
  };

  const chosenLine = chosenLineText(chosenNames);

  return (
    <SafeAreaView style={styles.container} testID="event-guests-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back" testID="guests-back">
          <Ionicons name="arrow-back" size={24} color={palette.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title}>{GUESTS_TITLE}</Text>
        <View style={styles.headerSpacer} />
      </View>
      <TextInput
        style={styles.search}
        value={query}
        onChangeText={setQuery}
        placeholder={GUESTS_SEARCH_PLACEHOLDER}
        placeholderTextColor={palette.textSlateMuted}
        autoCorrect={false}
        testID="guests-search"
      />
      <View style={styles.tabs}>
        {TABS.map((t, i) => (
          <TouchableOpacity
            key={t}
            style={[styles.tab, tab === t && styles.tabOn]}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            testID={`guests-tab-${t}`}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{GUESTS_TAB_LABELS[i]}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loadFailed ? (
        <View style={styles.center}>
          <Text style={styles.muted}>{GUESTS_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="guests-retry">
            <Text style={styles.link}>{GUESTS_RETRY_TEXT}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={renderRow}
          ListEmptyComponent={data ? <Text style={styles.muted}>{GUESTS_NOBODY_TEXT}</Text> : null}
        />
      )}
      <View style={styles.footer}>
        {message ? <Text style={styles.error} testID="guests-message">{message}</Text> : null}
        {chosenLine ? <Text style={styles.chosen} testID="guests-chosen">{chosenLine}</Text> : null}
        <TouchableOpacity
          style={[styles.button, (notReady || (count === 0 && !takesAllOff) || saving) && styles.buttonOff]}
          onPress={save}
          disabled={notReady || (count === 0 && !takesAllOff) || saving}
          accessibilityRole="button"
          testID="guests-invite"
        >
          <Text style={styles.buttonText}>{takesAllOff ? (keptHidden.length === 0 ? GUESTS_TAKE_ALL_OFF_TEXT : GUESTS_SAVE_CHANGES_TEXT) : inviteButtonText(count)}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.pageSoft },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  headerSpacer: { width: 24 },
  title: { fontSize: 18, fontWeight: '700', color: p.textInk },
  search: {
    marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12,
    borderWidth: 1, borderColor: p.surfaceEdge, backgroundColor: p.surface, fontSize: 15, color: p.textInk,
  },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, marginBottom: 4 },
  tab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: p.chipFill, marginRight: 8, marginBottom: 8 },
  tabOn: { backgroundColor: p.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: p.textInk },
  tabTextOn: { color: p.onPrimary },
  list: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: p.surfaceEdge },
  box: { width: 22, height: 22, borderRadius: 5, borderWidth: 2, borderColor: p.surfaceEdge, alignItems: 'center', justifyContent: 'center' },
  boxChecked: { backgroundColor: p.primary, borderColor: p.primary },
  nameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 14 },
  name: { fontSize: 16, color: p.textInk, flexShrink: 1 },
  star: { fontSize: 15, color: p.star, marginLeft: 6 },
  kind: { fontSize: 13, fontWeight: '600', color: p.textSlateMuted, marginLeft: 8 },
  center: { alignItems: 'center', marginVertical: 24 },
  muted: { fontSize: 14, color: p.textSlateMuted, textAlign: 'center', marginVertical: 16 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8 },
  footer: { paddingHorizontal: 16, paddingVertical: 12 },
  error: { fontSize: 13, color: p.dangerStrong, marginBottom: 6 },
  chosen: { fontSize: 13, fontWeight: '600', color: p.textSlateMuted, marginBottom: 8 },
  button: { alignItems: 'center', paddingVertical: 14, borderRadius: 24, backgroundColor: p.primary },
  buttonOff: { opacity: 0.5 },
  buttonText: { fontSize: 16, fontWeight: '700', color: p.onPrimary },
}));

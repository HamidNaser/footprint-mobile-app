/**
 * GroupsScreen (071 T009, FR-009, FR-012, FR-013) -- Settings -> Sharing -> Groups.
 *
 * Lists the person's own groups (whatever `GET users/me/groups` returns) with each group's round picture (075: never changed from here), the number of people, a pencil
 * (edit) and a bin (delete), and a New group button. Deleting asks first and changes no memory: memories
 * already shared with the group stay shared. Fails closed: a list that cannot be read says so and is never
 * shown as "no groups". Reloads whenever the screen comes back into focus (after editing).
 */

import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { listGroups, deleteGroup, connections } from '../services/AudienceService';
import GroupPicture from '../components/groups/GroupPicture';
import { BACK_LABEL, RETRY_BUTTON } from '../components/requests/requestsWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const TITLE = 'Groups';
const INTRO = 'Make groups of your family and friends, then choose a group in one tap when you save a memory.';
const NEW_GROUP = 'New group';
const NO_GROUPS = "You haven't made any groups yet.";
const LOAD_FAILED = "We couldn't load your groups.";
const OFFLINE_LOAD = "You're offline. Connect to the internet to see your groups.";
const DELETE_FAILED = "We couldn't delete that group. Try again.";
const OFFLINE_DELETE = "You're offline. Connect to the internet and try again.";

const peopleLine = (n) => (n === 1 ? '1 person' : `${n} people`);
// A request that never reached the server carries no HTTP status and no code of ours. An answer
// the phone could not understand (`malformed_response`) or any other coded failure is not offline.
const isOffline = (err) => !err?.code && !err?.status;

export default function GroupsScreen({ navigation }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { accessToken } = useAuth();
  const [groups, setGroups] = useState(null); // null = loading or unreadable
  const [loadError, setLoadError] = useState(null); // null | 'offline' | 'failed'
  const [deleteError, setDeleteError] = useState(null);
  const [nameById, setNameById] = useState(null); // null = names unavailable: the names line is omitted
  const latest = useRef(0);
  // A delete on its way: a second confirm (a double tap, or another group's) waits for it.
  const deleting = useRef(false);

  const load = useCallback(async () => {
    const run = ++latest.current;
    setDeleteError(null);
    connections(accessToken).then(
      (people) => { if (run === latest.current) setNameById(new Map(people.map((p) => [p.userId, p.name]))); },
      () => { if (run === latest.current) setNameById(null); },
    );
    try {
      const list = await listGroups(accessToken);
      if (run === latest.current) { setGroups(list); setLoadError(null); }
    } catch (err) {
      if (run === latest.current) { setGroups(null); setLoadError(isOffline(err) ? 'offline' : 'failed'); }
    }
  }, [accessToken]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = useCallback(async (group) => {
    if (deleting.current) return;
    deleting.current = true;
    setDeleteError(null);
    try {
      try {
        await deleteGroup(group.id, accessToken);
      } catch (err) {
        setDeleteError(isOffline(err) ? OFFLINE_DELETE : DELETE_FAILED);
        return;
      }
      await load();
    } finally {
      deleting.current = false;
    }
  }, [accessToken, load]);

  // Names of the members we can name; ids that are not among the connections are left out, never shown raw.
  const namesLine = (group) => {
    if (!nameById) return null;
    const names = group.memberIds.map((id) => nameById.get(id)).filter(Boolean);
    return names.length ? names.join(', ') : null;
  };

  const confirmDelete = (group) => {
    Alert.alert(
      `Delete ${group.name}?`,
      `Memories already shared with ${group.name} will stay shared with those people. Deleting the group does not take that back.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => remove(group) },
      ],
    );
  };

  const renderBody = () => {
    if (loadError) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{loadError === 'offline' ? OFFLINE_LOAD : LOAD_FAILED}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="groups-retry">
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (groups === null) {
      return (
        <View style={styles.center} testID="groups-loading">
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      );
    }
    return (
      <>
        {groups.length === 0 && <Text style={styles.empty}>{NO_GROUPS}</Text>}
        {groups.map((group) => (
          <View key={group.id} style={styles.row} testID={`group-row-${group.id}`}>
            <GroupPicture picture={group.picture} name={group.name} size={44} style={styles.picture} />
            <View style={styles.rowText}>
              <Text style={styles.name}>{group.name}</Text>
              <Text style={styles.line}>{peopleLine(group.memberCount)}</Text>
              {namesLine(group) && <Text style={styles.line} testID={`group-names-${group.id}`}>{namesLine(group)}</Text>}
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('GroupEdit', { group })}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${group.name}`}
              style={styles.icon}
              testID={`group-edit-${group.id}`}
            >
              <Ionicons name="create-outline" size={22} color={palette.textSlateMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => confirmDelete(group)}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${group.name}`}
              style={styles.icon}
              testID={`group-delete-${group.id}`}
            >
              <Ionicons name="trash-outline" size={22} color={palette.dangerStrong} />
            </TouchableOpacity>
          </View>
        ))}
        {deleteError && <Text style={styles.failed} testID="group-delete-failed">{deleteError}</Text>}
        <TouchableOpacity
          style={styles.newButton}
          onPress={() => navigation.navigate('GroupEdit', {})}
          accessibilityRole="button"
          testID="group-new"
        >
          <Ionicons name="add" size={22} color={palette.onPrimary} />
          <Text style={styles.newText}>{NEW_GROUP}</Text>
        </TouchableOpacity>
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} testID="groups-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={BACK_LABEL} testID="groups-back">
          <Ionicons name="chevron-back" size={26} color={palette.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title}>{TITLE}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>{INTRO}</Text>
        {renderBody()}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.pageSoft },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: '700', color: p.textInk, marginLeft: 4 },
  body: { padding: 16 },
  muted: { fontSize: 13, color: p.textSlateMuted, marginBottom: 12 },
  empty: { fontSize: 15, color: p.textSlateMuted, textAlign: 'center', marginVertical: 24 },
  center: { alignItems: 'center', marginVertical: 24 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.surface },
  picture: { marginRight: 12 },
  rowText: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600', color: p.textInk },
  line: { fontSize: 14, color: p.textSlateMuted, marginTop: 2 },
  icon: { padding: 8, marginLeft: 4 },
  failed: { fontSize: 13, color: p.dangerStrong, marginBottom: 12 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8 },
  newButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, borderRadius: 16, backgroundColor: p.primary },
  newText: { fontSize: 16, fontWeight: '600', color: p.onPrimary, marginLeft: 6 },
}));
